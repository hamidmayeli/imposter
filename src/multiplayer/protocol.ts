/** Raise this when phones with different versions of the game could no longer understand each other. */
export const PROTOCOL = 1;

export type ImposterSettings = { duration: number }; // minutes
export type ConnectSettings = { teams: number; turnDuration: number; turnGap: number }; // seconds

export type PublicPlayer = { id: string; name: string; online: boolean; isHost: boolean; team: number | null };
/**
 * A new `key` means that the countdown starts afresh. `at` is when `remainingMs` was true, by this phone's own clock:
 * phones' clocks differ, so a guest replaces it on arrival.
 */
export type TimerView = { key: number; remainingMs: number; paused: boolean; at: number };
export type Card = { kind: 'word'; word: string } | { kind: 'spy' };

type ViewBase = {
  you: string;
  players: PublicPlayer[];
  round: number;     // 0 in the lobby
  card: Card | null; // null: nothing for this player to see
  timer: TimerView | null;
  canStart: boolean; // a new round could start now
  wordsUsed: number;
  wordsTotal: number;
};
export type ImposterView = ViewBase & {
  game: 'imposter';
  phase: 'lobby' | 'reveal' | 'discussion';
  settings: ImposterSettings;
  seen: number;
  dealt: number;
  spyName: string | null;
};
export type ConnectView = ViewBase & {
  game: 'connect';
  phase: 'lobby' | 'word' | 'turn' | 'gap';
  settings: ConnectSettings;
  turn: number;
  activeTeam: number;
  nextTeam: number;
};
/** Everything one player may know. This is all that is ever sent to their phone. */
export type View = ImposterView | ConnectView;

export type ClientMessage =
  | { type: 'hello'; v: number; token: string; name: string }
  | { type: 'seen'; round: number }
  | { type: 'pickTeam'; team: number }
  | { type: 'skip'; turn: number }
  | { type: 'leave' };

// replaced: the same player joined from another tab
const rejectReasons = ['version', 'full', 'removed', 'replaced'] as const;
export type RejectReason = (typeof rejectReasons)[number];

export type HostMessage =
  | { type: 'view'; v: number; view: View }
  | { type: 'rejected'; reason: RejectReason }
  | { type: 'ended' };

const isObject = (data: unknown): data is Record<string, unknown> => typeof data === 'object' && data !== null;
const isInteger = (value: unknown): value is number => Number.isInteger(value);

export function parseClientMessage(data: unknown): ClientMessage | null {
  if (!isObject(data)) return null;
  const { type, v, token, name, round, team, turn } = data;
  switch (type) {
    case 'hello':
      if (!isInteger(v) || typeof token !== 'string' || !token || token.length > 64 || typeof name !== 'string') return null;
      return { type, v, token, name };
    case 'seen': return isInteger(round) ? { type, round } : null;
    case 'pickTeam': return isInteger(team) ? { type, team } : null;
    case 'skip': return isInteger(turn) ? { type, turn } : null;
    case 'leave': return { type };
    default: return null;
  }
}

export function parseHostMessage(data: unknown): HostMessage | null {
  if (!isObject(data)) return null;
  const { type, v, view, reason } = data;
  switch (type) {
    // the host is trusted to send well-formed views of its version; the guest checks `v`
    case 'view': return isInteger(v) && isObject(view) ? { type, v, view: view as View } : null;
    case 'rejected': {
      const known = rejectReasons.find(r => r === reason);
      return known ? { type, reason: known } : null;
    }
    case 'ended': return { type };
    default: return null;
  }
}
