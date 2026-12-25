import type { ConnectSettings, ConnectView } from './protocol';
import { publicPlayers, type Player } from './roster';
import { startTimer, timerView, togglePause, type Rules, type Timer } from './rules';

export type ConnectRound = {
  number: number;
  word: string;
  settings: ConnectSettings; // later changes wait for the next round
  phase: 'word' | 'turn' | 'gap';
  turn: number; // counts every turn, so that a late skip can't end the next one
  activeTeam: number;
  turnStartedAt: number;
  timer: Timer | null;
};

// A tap this soon was meant for the turn before
const SKIP_GUARD = 1_000;

const leads = (player: Player | undefined, round: ConnectRound) =>
  player?.team != null && player.team <= round.settings.teams;

const nextTeam = (round: ConnectRound) => (round.activeTeam % round.settings.teams) + 1;

const startTurn = (round: ConnectRound, team: number, now: number): ConnectRound => ({
  ...round,
  phase: 'turn',
  turn: round.turn + 1,
  activeTeam: team,
  turnStartedAt: now,
  timer: startTimer(round.settings.turnDuration * 1000, now, round.timer),
});

const endTurn = (round: ConnectRound, now: number): ConnectRound =>
  round.settings.turnGap > 0
    ? { ...round, phase: 'gap', timer: startTimer(round.settings.turnGap * 1000, now, round.timer) }
    : startTurn(round, nextTeam(round), now);

export const connectRules: Rules<ConnectSettings, ConnectRound, ConnectView> = {
  canStart: (players, { teams }) =>
    Array.from({ length: teams }, (_, i) => i + 1)
      .every(team => players.some(player => player.team === team && player.online)),

  start: (_players, settings, word, number) =>
    ({ number, word, settings, phase: 'word', turn: 0, activeTeam: 1, turnStartedAt: 0, timer: null }),

  act(round, action, players, now) {
    switch (action.type) {
      case 'begin': return round.phase === 'word' ? startTurn(round, 1, now) : round;
      case 'skip': {
        const player = players.find(p => p.id === action.playerId);
        const allowed = player?.isHost || player?.team === round.activeTeam;
        const tooSoon = round.turn > 1 && now - round.turnStartedAt < SKIP_GUARD;
        return allowed && !tooSoon && round.phase === 'turn' && action.turn === round.turn ? endTurn(round, now) : round;
      }
      case 'togglePause': {
        if (round.phase !== 'turn' || !round.timer) return round;
        const timer = togglePause(round.timer, now);
        return timer === round.timer ? round : { ...round, timer };
      }
      case 'expire':
        if (round.timer?.key !== action.key) return round;
        return round.phase === 'turn' ? endTurn(round, now) : startTurn(round, nextTeam(round), now);
      default: return round;
    }
  },

  timer: round => round?.timer ?? null,

  view({ round, players, settings, wordsUsed, wordsTotal }, playerId, now) {
    const player = players.find(p => p.id === playerId);
    return {
      game: 'connect',
      phase: round?.phase ?? 'lobby',
      you: playerId,
      players: publicPlayers(players),
      settings,
      round: round?.number ?? 0,
      card: round && leads(player, round) ? { kind: 'word', word: round.word } : null,
      timer: timerView(round?.timer ?? null, now),
      canStart: connectRules.canStart(players, settings),
      wordsUsed,
      wordsTotal,
      turn: round?.turn ?? 0,
      activeTeam: round?.activeTeam ?? 1,
      nextTeam: round ? nextTeam(round) : 1,
    };
  },
};
