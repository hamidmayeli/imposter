import type { DataConnection, Peer } from 'peerjs';
import { randomId } from './random';

/** `service`: the matchmaker can't be reached; `not-found`: nobody hosts this room; `unsupported`: no WebRTC. */
export type NetError = 'service' | 'not-found' | 'unsupported';

export interface HostTransport {
  send(connId: string, message: unknown): void;
  close(connId: string): void;
  /** Closes shortly after, so that final messages get out. */
  destroy(): void;
}

export interface HostHandlers {
  onReady(roomId: string): void;
  onMessage(connId: string, data: unknown): void;
  onClose(connId: string): void;
  /** The room could not be opened. Nothing else is called after this. */
  onError(error: NetError): void;
}

/** With a `roomId`, opens that room again after a reload. */
export type OpenHost = (handlers: HostHandlers, roomId?: string) => HostTransport;

export interface GuestTransport {
  send(message: unknown): void;
  close(): void;
}

export interface GuestHandlers {
  onOpen(): void;
  onMessage(data: unknown): void;
  onClose(): void;
  /** The connection was never made. Nothing else is called after this. */
  onError(error: NetError): void;
}

export type OpenGuest = (roomId: string, handlers: GuestHandlers) => GuestTransport;

const PING_EVERY = 5_000;
const SILENCE_LIMIT = 15_000;
const SLEEP_LIMIT = 10_000;
const OPEN_TIMEOUT = 15_000;
const REOPEN_EVERY = 1_000;
const RECONNECT_EVERY = 2_000;
const FLUSH_TIME = 500;

const PING = { type: 'ping' };
const isPing = (data: unknown) =>
  typeof data === 'object' && data !== null && (data as { type?: unknown }).type === 'ping';

/** A check that comes late means this phone was asleep, so the silence says nothing about the other one. */
const wasAsleep = (previousCheck: number, now: number) => now - previousCheck > SLEEP_LIMIT;

export function isStale(lastSeen: number, previousCheck: number, now: number) {
  return !wasAsleep(previousCheck, now) && now - lastSeen > SILENCE_LIMIT;
}

/** A query on the home page works on any static hosting. */
export function joinUrl(roomId: string) {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set('join', roomId);
  return url.href;
}

function toNetError(type: string): NetError {
  if (type === 'peer-unavailable') return 'not-found';
  if (type === 'browser-incompatible') return 'unsupported';
  return 'service';
}

/** Browsers don't reliably notice that the other phone is gone, so both sides ping and watch for silence. */
function watch(connection: DataConnection, onSilent: () => void) {
  let lastSeen = Date.now();
  let previousCheck = lastSeen;
  const id = setInterval(() => {
    const now = Date.now();
    if (wasAsleep(previousCheck, now)) lastSeen = now;
    const stale = isStale(lastSeen, previousCheck, now);
    previousCheck = now;
    if (stale) onSilent();
    else if (connection.open) void connection.send(PING);
  }, PING_EVERY);
  return {
    seen: () => { lastSeen = Date.now(); },
    stop: () => clearInterval(id),
  };
}

export const openHost: OpenHost = (handlers, reopen) => {
  const connections = new Map<string, { connection: DataConnection; stop: () => void }>();
  let peer: Peer | undefined;
  let over = false;
  let ready = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const fail = (error: NetError) => {
    if (over) return;
    over = true;
    clearTimeout(openTimer);
    clearTimeout(reconnectTimer);
    peer?.destroy();
    handlers.onError(error);
  };
  const openTimer = setTimeout(() => fail('service'), OPEN_TIMEOUT);

  const drop = (connId: string) => {
    const entry = connections.get(connId);
    if (!entry) return;
    connections.delete(connId);
    entry.stop();
    entry.connection.close();
    if (!over) handlers.onClose(connId);
  };

  const accept = (connection: DataConnection) => {
    const connId = connection.connectionId;
    connection.on('open', () => {
      if (over) return connection.close();
      const watcher = watch(connection, () => drop(connId));
      connections.set(connId, { connection, stop: watcher.stop });
      connection.on('data', data => {
        watcher.seen();
        if (!over && connections.has(connId) && !isPing(data)) handlers.onMessage(connId, data);
      });
    });
    connection.on('close', () => drop(connId));
    connection.on('error', () => drop(connId));
  };

  const start = (PeerClass: typeof Peer) => {
    const roomId = reopen ?? 'imposter-' + randomId();
    const current = new PeerClass(roomId);
    peer = current;

    current.on('open', () => {
      if (over || ready) return; // also fires after each reconnect
      ready = true;
      clearTimeout(openTimer);
      handlers.onReady(roomId);
    });
    current.on('connection', accept);
    current.on('error', error => {
      if (over || ready || peer !== current) return; // once open, players stay connected without the matchmaker
      if (error.type === 'unavailable-id') {
        current.destroy();
        // the matchmaker may not have noticed yet that the page before the reload is gone
        if (reopen) reconnectTimer = setTimeout(() => { if (!over) start(PeerClass); }, REOPEN_EVERY);
        else start(PeerClass);
      } else {
        fail(toNetError(error.type));
      }
    });
    current.on('disconnected', () => {
      if (over || !ready) return;
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        if (!over && current.disconnected && !current.destroyed) current.reconnect();
      }, RECONNECT_EVERY);
    });
  };

  import('peerjs').then(({ Peer: PeerClass }) => {
    if (!over) start(PeerClass);
  }).catch(() => fail('service'));

  return {
    send(connId, message) {
      const connection = connections.get(connId)?.connection;
      if (!over && connection?.open) void connection.send(message);
    },
    close(connId) {
      const entry = connections.get(connId);
      if (!entry) return;
      connections.delete(connId);
      entry.stop();
      setTimeout(() => entry.connection.close(), FLUSH_TIME);
    },
    destroy() {
      if (over) return;
      over = true;
      clearTimeout(openTimer);
      clearTimeout(reconnectTimer);
      connections.forEach(entry => entry.stop());
      setTimeout(() => peer?.destroy(), FLUSH_TIME);
    },
  };
};

export const openGuest: OpenGuest = (roomId, handlers) => {
  let peer: Peer | undefined;
  let connection: DataConnection | undefined;
  let watcher: ReturnType<typeof watch> | undefined;
  let opened = false;
  let over = false;

  /** Runs `notify` unless this connection is already over. */
  const finish = (notify?: () => void, delay = 0) => {
    if (over) return;
    over = true;
    clearTimeout(openTimer);
    watcher?.stop();
    if (delay) setTimeout(() => peer?.destroy(), delay);
    else peer?.destroy();
    notify?.();
  };
  const openTimer = setTimeout(() => finish(() => handlers.onError('service')), OPEN_TIMEOUT);

  import('peerjs').then(({ Peer: PeerClass }) => {
    if (over) return;
    const current = new PeerClass();
    peer = current;

    current.on('open', () => {
      if (over || connection) return;
      const conn = current.connect(roomId, { reliable: true, serialization: 'json' });
      connection = conn;
      conn.on('open', () => {
        if (over) return;
        opened = true;
        clearTimeout(openTimer);
        watcher = watch(conn, () => finish(handlers.onClose));
        handlers.onOpen();
      });
      conn.on('data', data => {
        watcher?.seen();
        if (!over && !isPing(data)) handlers.onMessage(data);
      });
      conn.on('close', () => finish(opened ? handlers.onClose : () => handlers.onError('service')));
    });
    current.on('error', error => {
      // once connected, the matchmaker is no longer needed
      if (!opened) finish(() => handlers.onError(toNetError(error.type)));
    });
  }).catch(() => finish(() => handlers.onError('service')));

  return {
    send(message) {
      if (!over && connection?.open) void connection.send(message);
    },
    close: () => finish(undefined, FLUSH_TIME),
  };
};
