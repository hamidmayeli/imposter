import { parseHostMessage, PROTOCOL, type ClientMessage, type RejectReason, type View } from './protocol';
import { randomId } from './random';
import type { GuestTransport, NetError, OpenGuest } from './transport';

/** `lost`: gave up reconnecting. */
export type GuestStatus = 'connecting' | 'joined' | 'reconnecting' | 'lost' | 'ended' | RejectReason | NetError;

export interface GuestSession {
  subscribe(listener: () => void): () => void;
  /** The same object until something changes. */
  getSnapshot(): { status: GuestStatus; view: View | null };
  /** Connects. Also works again after `close`. */
  start(): void;
  seen(): void;
  pickTeam(team: number): void;
  skip(): void;
  retry(): void;
  /** Gives up the place in the room. */
  leave(): void;
  /** Disconnects but keeps the place, for when the page goes away. */
  close(): void;
}

const PREFIX = 'imposter.room.';
const MAX_ROOMS = 5;
const DELAYS = [1_000, 2_000, 4_000, 8_000];
const GIVE_UP_AFTER = 60_000;
const LONG_LOCK = 10_000; // the host drops a silent phone after 15 s

type Identity = { token: string; name: string; at: number };

function read(key: string): Identity | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Identity> | null;
    return typeof saved?.token === 'string' && typeof saved.name === 'string'
      ? { token: saved.token, name: saved.name, at: Number(saved.at) || 0 }
      : null;
  } catch {
    return null; // blocked or damaged
  }
}

export const savedName = (roomId: string) => read(PREFIX + roomId)?.name ?? null;

function remember(roomId: string, identity: Identity) {
  try {
    localStorage.setItem(PREFIX + roomId, JSON.stringify(identity));
    Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)
      .filter(key => key.startsWith(PREFIX))
      .sort((a, b) => (read(b)?.at ?? 0) - (read(a)?.at ?? 0))
      .slice(MAX_ROOMS)
      .forEach(key => localStorage.removeItem(key));
  } catch {
    // the place is only kept until this page closes
  }
}

export function createGuestSession({ roomId, name, open }: { roomId: string; name: string; open: OpenGuest }): GuestSession {
  const saved = read(PREFIX + roomId);
  const token = saved?.token ?? randomId(32);
  let hasJoined = saved !== null; // now or before

  let snapshot: ReturnType<GuestSession['getSnapshot']> = { status: 'connecting', view: null };
  let transport: GuestTransport | null = null; // null between attempts
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let giveUpAt = 0;
  let seenRound = 0;
  let hiddenAt = Infinity;
  const listeners = new Set<() => void>();

  const set = (status: GuestStatus, view = snapshot.view) => {
    snapshot = { status, view };
    listeners.forEach(listener => listener());
  };
  const send = (message: ClientMessage) => transport?.send(message);

  const stop = () => {
    clearTimeout(retryTimer);
    const old = transport;
    transport = null;
    old?.close();
  };
  const finish = (status: GuestStatus) => {
    stop();
    set(status);
  };

  const connect = () => {
    clearTimeout(retryTimer);
    let current: GuestTransport | null = null;
    // a connection that was replaced or closed has nothing more to say
    const isCurrent = () => current !== null && transport === current;

    current = open(roomId, {
      onOpen() {
        if (!isCurrent()) return;
        send({ type: 'hello', v: PROTOCOL, token, name });
        if (seenRound) send({ type: 'seen', round: seenRound }); // may have been missed while offline
      },
      onMessage(data) {
        const message = isCurrent() ? parseHostMessage(data) : null;
        if (message?.type === 'view') {
          if (message.v !== PROTOCOL) return finish('version');
          if (!snapshot.view) remember(roomId, { token, name, at: Date.now() });
          hasJoined = true;
          const { view } = message;
          set('joined', { ...view, timer: view.timer && { ...view.timer, at: Date.now() } });
        } else if (message) {
          finish(message.type === 'ended' ? 'ended' : message.reason);
        }
      },
      onClose() {
        if (isCurrent()) reconnect();
      },
      onError(error) {
        if (!isCurrent()) return;
        // the room did exist, so the host may only be away for a moment
        if (hasJoined && error !== 'unsupported') reconnect();
        else finish(error);
      },
    });
    transport = current;
  };

  const reconnect = () => {
    transport = null;
    const now = Date.now();
    if (snapshot.status !== 'reconnecting') {
      attempt = 0;
      giveUpAt = now + GIVE_UP_AFTER;
      set('reconnecting');
    }
    const delay = DELAYS[Math.min(attempt++, DELAYS.length - 1)];
    if (now + delay > giveUpAt) set('lost');
    else retryTimer = setTimeout(connect, delay);
  };

  const start = () => {
    stop();
    attempt = 0;
    giveUpAt = Date.now() + GIVE_UP_AFTER;
    set(snapshot.view ? 'reconnecting' : 'connecting');
    connect();
  };

  // A locked phone's timers stand still and its connection dies unnoticed, so start afresh when it is unlocked
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    const longLock = Date.now() - hiddenAt > LONG_LOCK;
    hiddenAt = Infinity;
    const { status } = snapshot;
    const waiting = !transport && (status === 'reconnecting' || status === 'lost');
    if (waiting || (status === 'joined' && longLock)) start();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    start() {
      document.addEventListener('visibilitychange', onVisibilityChange);
      start();
    },
    seen() {
      if (!snapshot.view) return;
      seenRound = snapshot.view.round;
      send({ type: 'seen', round: seenRound });
    },
    pickTeam: team => send({ type: 'pickTeam', team }),
    skip() {
      if (snapshot.view?.game === 'connect') send({ type: 'skip', turn: snapshot.view.turn });
    },
    retry: start,
    leave() {
      send({ type: 'leave' });
      finish('ended');
    },
    close() {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stop();
    },
  };
}
