import { drawWord } from '../game/words';
import { connectRules } from './connect';
import { imposterRules } from './imposter';
import { parseClientMessage, PROTOCOL, type ConnectSettings, type HostMessage, type ImposterSettings, type RejectReason, type View } from './protocol';
import { randomId } from './random';
import { disconnect, join, limitTeams, pickTeam, remove, type Player } from './roster';
import type { GameAction, Rules } from './rules';
import type { NetError, OpenHost } from './transport';

export type HostStatus = 'opening' | 'open' | NetError;

/** The game itself. It runs on the host's phone, and tells every other phone only what its player may know. */
export interface HostSession {
  subscribe(listener: () => void): () => void;
  /** The same object until something changes. */
  getSnapshot(): { status: HostStatus; roomId: string | null; view: View };
  setSettings(settings: ImposterSettings | ConnectSettings): void;
  /** Also starts the first round. */
  nextRound(): void;
  begin(): void;
  togglePause(): void;
  revealSpy(): void;
  seen(): void;
  skip(): void;
  pickTeam(team: number): void;
  removePlayer(playerId: string): void;
  /** Tells the guests, then closes the room. */
  end(): void;
}

/** Everything needed to go on after the host's page was reloaded. Holds every secret, so it must stay on this phone. */
export type SavedRoom = {
  game: 'imposter' | 'connect';
  settings: ImposterSettings | ConnectSettings;
  pool: string[];
  roomId: string;
  players: Player[];
  round: unknown;
  roundNumber: number;
  usedWords: string[];
  removedTokens: string[];
};

type NewRoom = Pick<SavedRoom, 'game' | 'settings' | 'pool'> & { hostName: string; saved?: undefined };

// RoundTimer notices the end up to 200 ms late; without this it would vanish before its final beep
const EXPIRE_GRACE = 300;

type AnyRules = Rules<unknown, unknown, View>;

function newPlayers(hostName: string) {
  const result = join([], { token: randomId(), name: hostName, connId: null, isHost: true });
  if (result === 'full') throw new Error('unreachable');
  return result.players;
}

/** Guests come back by themselves. */
const waitForGuests = (players: Player[]) =>
  players.map(player => (player.isHost ? player : { ...player, online: false, connId: null }));

export function createHostSession(options: (NewRoom | { saved: SavedRoom }) & {
  open: OpenHost;
  /** Called after every change, and with null when the room is over. */
  save?: (room: SavedRoom | null) => void;
}): HostSession {
  const { open, save } = options;
  const saved = options.saved;
  const { game, pool } = options.saved ?? options;
  const rules = (game === 'imposter' ? imposterRules : connectRules) as AnyRules;

  let status: HostStatus = 'opening';
  let roomId: string | null = null;
  let settings = (options.saved ?? options).settings;
  let players = options.saved ? waitForGuests(options.saved.players) : newPlayers(options.hostName);
  let round: unknown = saved?.round ?? null;
  let roundNumber = saved?.roundNumber ?? 0;
  let usedWords = saved?.usedWords ?? [];
  let expireTimer: ReturnType<typeof setTimeout> | undefined;
  let ended = false;
  const removedTokens = new Set(saved?.removedTokens);
  const listeners = new Set<() => void>();

  const hostId = players.find(player => player.isHost)!.id;

  const viewFor = (playerId: string, now: number) =>
    rules.view({ round, players, settings, wordsUsed: usedWords.length, wordsTotal: pool.length }, playerId, now);
  const makeSnapshot = () => ({ status, roomId, view: viewFor(hostId, Date.now()) });
  let snapshot = makeSnapshot();

  const send = (connId: string, message: HostMessage) => transport.send(connId, message);

  const schedule = () => {
    clearTimeout(expireTimer);
    const timer = rules.timer(round);
    if (ended || timer?.endsAt == null) return;
    const { key } = timer;
    expireTimer = setTimeout(() => act({ type: 'expire', key }), timer.endsAt - Date.now() + EXPIRE_GRACE);
  };

  // A sleeping phone's timers stand still, so look at the clock again when it wakes
  document.addEventListener('visibilitychange', schedule);

  const changed = () => {
    if (ended) return;
    schedule();
    const now = Date.now();
    snapshot = makeSnapshot();
    if (roomId) save?.({ game, settings, pool, roomId, players, round, roundNumber, usedWords, removedTokens: [...removedTokens] });
    for (const player of players) {
      if (player.connId) send(player.connId, { type: 'view', v: PROTOCOL, view: viewFor(player.id, now) });
    }
    listeners.forEach(listener => listener());
  };

  function act(action: GameAction) {
    if (round === null) return;
    const next = rules.act(round, action, players, Date.now());
    if (next === round) return;
    round = next;
    changed();
  }

  const setPlayers = (next: Player[]) => {
    if (next === players) return;
    players = next;
    if (round !== null) round = rules.act(round, { type: 'playersChanged' }, players, Date.now());
    changed();
  };

  const reject = (connId: string, reason: RejectReason) => {
    send(connId, { type: 'rejected', reason });
    transport.close(connId);
  };

  const greet = (connId: string, { v, token, name }: { v: number; token: string; name: string }) => {
    if (v !== PROTOCOL) return reject(connId, 'version');
    if (removedTokens.has(token)) return reject(connId, 'removed');
    const result = join(players, { token, name, connId });
    if (result === 'full') return reject(connId, 'full');
    if (result.replacedConnId && result.replacedConnId !== connId) reject(result.replacedConnId, 'replaced');
    setPlayers(result.players);
  };

  const transport = open({
    onReady(id) {
      status = 'open';
      roomId = id;
      changed();
    },
    onError(error) {
      status = error;
      changed();
    },
    onClose: connId => setPlayers(disconnect(players, connId)),
    onMessage(connId, data) {
      const message = parseClientMessage(data);
      if (!message || ended) return;
      const player = players.find(p => p.connId === connId);
      if (message.type === 'hello') {
        if (!player) greet(connId, message);
        return;
      }
      if (!player) return;
      switch (message.type) {
        case 'seen': return act({ type: 'seen', playerId: player.id, round: message.round });
        case 'skip': return act({ type: 'skip', playerId: player.id, turn: message.turn });
        case 'pickTeam': return choose(player.id, message.team);
        case 'leave':
          transport.close(connId);
          return setPlayers(remove(players, player.id));
      }
    },
  }, saved?.roomId);

  const choose = (playerId: string, team: number) => {
    if ('teams' in settings) setPlayers(pickTeam(players, playerId, team, settings.teams, round === null || playerId === hostId));
  };

  const freeOldTeams = () => {
    if ('teams' in settings) players = limitTeams(players, settings.teams);
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    setSettings(next) {
      settings = next;
      if (round === null) freeOldTeams();
      changed();
    },
    nextRound() {
      if (!rules.canStart(players, settings)) return;
      freeOldTeams();
      const draw = drawWord(pool, usedWords);
      usedWords = draw.usedWords;
      round = rules.start(players, settings, draw.word, ++roundNumber, Date.now());
      changed();
    },
    begin: () => act({ type: 'begin' }),
    togglePause: () => act({ type: 'togglePause' }),
    revealSpy: () => act({ type: 'revealSpy' }),
    seen: () => act({ type: 'seen', playerId: hostId, round: roundNumber }),
    skip() {
      const { view } = snapshot;
      if (view.game === 'connect') act({ type: 'skip', playerId: hostId, turn: view.turn });
    },
    pickTeam: team => choose(hostId, team),
    removePlayer(playerId) {
      const player = players.find(p => p.id === playerId);
      if (!player || player.isHost) return;
      removedTokens.add(player.token);
      if (player.connId) reject(player.connId, 'removed');
      setPlayers(remove(players, playerId));
    },
    end() {
      if (ended) return;
      for (const player of players) if (player.connId) send(player.connId, { type: 'ended' });
      ended = true;
      clearTimeout(expireTimer);
      document.removeEventListener('visibilitychange', schedule);
      if (roomId) save?.(null);
      transport.destroy();
    },
  };
}
