import type { Card, ImposterSettings, ImposterView } from './protocol';
import { publicPlayers, type Player } from './roster';
import { startTimer, stopAtZero, timerView, togglePause, type Rules, type Timer } from './rules';

const MIN_PLAYERS = 3;

export type ImposterRound = {
  number: number;
  word: string;
  dealt: string[]; // player ids
  spyId: string;
  spyName: string; // kept here, as the spy may leave the room
  spyRevealed: boolean;
  seen: string[];  // player ids
  durationMs: number;
  timer: Timer | null; // null until the discussion starts
};

const online = (players: Player[]) => players.filter(player => player.online);
const stillHere = (round: ImposterRound, players: Player[]) =>
  round.dealt.filter(id => players.some(player => player.id === id));

const startDiscussion = (round: ImposterRound, now: number): ImposterRound =>
  ({ ...round, timer: startTimer(round.durationMs, now, null) });

function startOnceAllHaveLooked(round: ImposterRound, players: Player[], now: number) {
  if (round.timer || !stillHere(round, players).every(id => round.seen.includes(id))) return round;
  return startDiscussion(round, now);
}

function cardFor(round: ImposterRound | null, playerId: string): Card | null {
  if (!round?.dealt.includes(playerId)) return null;
  return playerId === round.spyId ? { kind: 'spy' } : { kind: 'word', word: round.word };
}

export const imposterRules: Rules<ImposterSettings, ImposterRound, ImposterView> = {
  canStart: players => online(players).length >= MIN_PLAYERS,

  start(players, settings, word, number) {
    const dealt = online(players);
    const spy = dealt[Math.floor(Math.random() * dealt.length)];
    return {
      number, word, dealt: dealt.map(player => player.id), spyId: spy.id, spyName: spy.name,
      spyRevealed: false, seen: [], durationMs: settings.duration * 60_000, timer: null,
    };
  },

  act(round, action, players, now) {
    switch (action.type) {
      case 'seen': {
        const { playerId } = action;
        if (action.round !== round.number || !round.dealt.includes(playerId) || round.seen.includes(playerId)) return round;
        return startOnceAllHaveLooked({ ...round, seen: [...round.seen, playerId] }, players, now);
      }
      case 'playersChanged': return startOnceAllHaveLooked(round, players, now);
      case 'begin': return round.timer ? round : startDiscussion(round, now);
      case 'togglePause': {
        const timer = round.timer && togglePause(round.timer, now);
        return timer === round.timer ? round : { ...round, timer };
      }
      case 'revealSpy': return round.spyRevealed ? round : { ...round, spyRevealed: true };
      case 'expire': return round.timer?.key === action.key ? { ...round, timer: stopAtZero(round.timer) } : round;
      default: return round;
    }
  },

  timer: round => round?.timer ?? null,

  view({ round, players, settings, wordsUsed, wordsTotal }, playerId, now) {
    const dealt = round ? stillHere(round, players) : [];
    return {
      game: 'imposter',
      phase: !round ? 'lobby' : round.timer ? 'discussion' : 'reveal',
      you: playerId,
      players: publicPlayers(players),
      settings,
      round: round?.number ?? 0,
      card: cardFor(round, playerId),
      timer: timerView(round?.timer ?? null, now),
      canStart: imposterRules.canStart(players, settings),
      wordsUsed,
      wordsTotal,
      seen: dealt.filter(id => round?.seen.includes(id)).length,
      dealt: dealt.length,
      spyName: round?.spyRevealed ? round.spyName : null,
    };
  },
};
