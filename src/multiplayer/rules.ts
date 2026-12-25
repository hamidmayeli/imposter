import type { TimerView, View } from './protocol';
import type { Player } from './roster';

export type GameAction =
  | { type: 'seen'; playerId: string; round: number }
  | { type: 'skip'; playerId: string; turn: number }
  | { type: 'begin' } // the discussion in Imposter, the turns in Connect
  | { type: 'togglePause' }
  | { type: 'revealSpy' }
  | { type: 'playersChanged' }
  | { type: 'expire'; key: number };

export type ViewContext<S, R> = {
  round: R | null; // null in the lobby
  players: Player[];
  settings: S;
  wordsUsed: number;
  wordsTotal: number;
};

/** What a game must provide to be played on several phones. Everything here is pure. */
export type Rules<S, R, V extends View> = {
  canStart(players: Player[], settings: S): boolean;
  start(players: Player[], settings: S, word: string, number: number, now: number): R;
  /** Returns the same object when nothing changes. */
  act(round: R, action: GameAction, players: Player[], now: number): R;
  timer(round: R | null): Timer | null;
  /** Everything this player may know, and nothing more. */
  view(context: ViewContext<S, R>, playerId: string, now: number): V;
};

/** `endsAt` is null while the timer stands still. */
export type Timer = { key: number; remainingMs: number; endsAt: number | null };

export const startTimer = (ms: number, now: number, previous: Timer | null): Timer =>
  ({ key: (previous?.key ?? 0) + 1, remainingMs: ms, endsAt: now + ms });

export const stopAtZero = (timer: Timer): Timer => ({ ...timer, remainingMs: 0, endsAt: null });

const msLeft = (timer: Timer, now: number) =>
  timer.endsAt === null ? timer.remainingMs : Math.max(0, timer.endsAt - now);

/** Returns the same object when there is no time left. */
export function togglePause(timer: Timer, now: number): Timer {
  const remainingMs = msLeft(timer, now);
  if (remainingMs === 0) return timer;
  return timer.endsAt === null
    ? startTimer(remainingMs, now, timer)
    : { key: timer.key + 1, remainingMs, endsAt: null };
}

export function timerView(timer: Timer | null, now: number): TimerView | null {
  if (!timer) return null;
  const remainingMs = msLeft(timer, now);
  return { key: timer.key, remainingMs, paused: timer.endsAt === null && remainingMs > 0, at: now };
}
