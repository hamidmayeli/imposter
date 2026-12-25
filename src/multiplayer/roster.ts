import type { PublicPlayer } from './protocol';
import { randomId } from './random';

/** `token` is the player's secret for getting their place back; it must never be sent to other phones. */
export type Player = PublicPlayer & { token: string; connId: string | null };

const MAX_PLAYERS = 20;
const MAX_NAME = 20;

function cleanName(name: string) {
  const clean = name
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '') // these can reorder the text around a name
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .trim();
  // a name needs something visible; Farsi names may contain zero-width characters
  return /[^\p{C}\p{Z}]/u.test(clean) ? Array.from(clean).slice(0, MAX_NAME).join('').trim() : '?';
}

function uniqueName(name: string, players: Player[]) {
  const base = cleanName(name);
  const taken = new Set(players.map(player => player.name.toLowerCase()));
  let unique = base;
  for (let n = 2; taken.has(unique.toLowerCase()); n++) {
    const suffix = ` ${n}`;
    unique = Array.from(base).slice(0, MAX_NAME - suffix.length).join('') + suffix;
  }
  return unique;
}

const update = (players: Player[], id: string, changes: Partial<Player>) =>
  players.map(player => (player.id === id ? { ...player, ...changes } : player));

/** Adds a player, or gives a returning one their place back. */
export function join(players: Player[], { token, name, connId, isHost = false }: {
  token: string; name: string; connId: string | null; isHost?: boolean;
}) {
  const known = players.find(player => player.token === token);
  if (known) {
    const updated = update(players, known.id, { online: true, connId });
    return { players: updated, player: updated.find(p => p.id === known.id)!, replacedConnId: known.connId };
  }
  if (players.length >= MAX_PLAYERS) return 'full';
  const player: Player = {
    id: randomId(8), token, connId, isHost, name: uniqueName(name, players), online: true, team: null,
  };
  return { players: [...players, player], player, replacedConnId: null };
}

export function disconnect(players: Player[], connId: string) {
  const player = players.find(p => p.connId === connId);
  return player ? update(players, player.id, { online: false, connId: null }) : players;
}

export function remove(players: Player[], playerId: string) {
  return players.filter(player => player.id !== playerId);
}

/** Picking your own team again gives it up. */
export function pickTeam(players: Player[], playerId: string, team: number, teams: number, canSwitch: boolean) {
  const player = players.find(p => p.id === playerId);
  if (player?.team === team) return canSwitch ? update(players, playerId, { team: null }) : players;
  const free = team >= 1 && team <= teams && !players.some(p => p.team === team);
  if (!player || !free || (player.team !== null && !canSwitch)) return players;
  return update(players, playerId, { team });
}

/** What other phones may know about the players. */
export function publicPlayers(players: Player[]): PublicPlayer[] {
  return players.map(({ id, name, online, isHost, team }) => ({ id, name, online, isHost, team }));
}

/** Frees the leaders of teams that no longer exist. */
export function limitTeams(players: Player[], teams: number) {
  if (!players.some(player => player.team !== null && player.team > teams)) return players;
  return players.map(player => (player.team !== null && player.team > teams ? { ...player, team: null } : player));
}
