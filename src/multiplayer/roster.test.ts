import { expect, test } from 'vitest';
import { disconnect, join, pickTeam, remove, type Player } from './roster';

function add(players: Player[], token: string, name = token, connId: string | null = `c-${token}`) {
  const result = join(players, { token, name, connId });
  if (result === 'full') throw new Error('full');
  return result;
}
const room = (...names: string[]) => names.reduce<Player[]>((all, name, i) => add(all, `t${i}`, name).players, []);

test('cleans names', () => {
  expect(room('  Sara  ')[0].name).toBe('Sara');
  expect(room('x'.repeat(50))[0].name).toBe('x'.repeat(20));
  expect(room('   ')[0].name).toBe('?');
  expect(room('a\n\nb')[0].name).toBe('a b');
});

test('keeps Farsi names whole but drops characters that reorder the text around them', () => {
  expect(room('علی\u200cرضا')[0].name).toBe('علی\u200cرضا');
  expect(room('\u202eevil')[0].name).toBe('evil');
});

test('numbers repeated names', () => {
  expect(room('Sara', 'Sara', 'sara').map(p => p.name)).toEqual(['Sara', 'Sara 2', 'sara 3']);
  const long = room('x'.repeat(20), 'x'.repeat(20));
  expect(long[1].name).toBe('x'.repeat(18) + ' 2');
});

test('the same token returns to the same place', () => {
  let players = room('Ali', 'Sara');
  players = pickTeam(players, players[1].id, 2, 2, true);
  const back = add(disconnect(players, 'c-t1'), 't1', 'Someone else', 'new');
  expect(back.players).toHaveLength(2);
  expect(back.player).toMatchObject({ id: players[1].id, name: 'Sara', team: 2, online: true, connId: 'new' });
});

test('a late close of the replaced connection changes nothing', () => {
  const back = add(room('Ali'), 't0', 'Ali', 'new');
  expect(back.replacedConnId).toBe('c-t0');
  expect(disconnect(back.players, 'c-t0')[0].online).toBe(true);
  expect(disconnect(back.players, 'new')[0]).toMatchObject({ online: false, connId: null });
});

test('the 21st person is refused, but a known one can still return', () => {
  const players = room(...Array.from({ length: 20 }, (_, i) => `P${i}`));
  expect(join(players, { token: 'late', name: 'Late', connId: 'x' })).toBe('full');
  expect(add(players, 't3').players).toHaveLength(20);
});

test('a team has one leader', () => {
  const players = room('Ali', 'Sara');
  const picked = pickTeam(players, players[0].id, 1, 2, true);
  expect(picked[0].team).toBe(1);
  for (const team of [1, 0, 3, -1]) expect(pickTeam(picked, players[1].id, team, 2, true)[1].team).toBeNull();
});

test('switching teams needs canSwitch', () => {
  const players = room('Ali');
  const picked = pickTeam(players, players[0].id, 1, 2, false);
  expect(picked[0].team).toBe(1);
  expect(pickTeam(picked, players[0].id, 2, 2, false)[0].team).toBe(1);
  expect(pickTeam(picked, players[0].id, 2, 2, true)[0].team).toBe(2);
});

test('picking your own team again gives it up', () => {
  const picked = pickTeam(room('Ali'), 'x', 1, 2, true);
  const mine = pickTeam(picked, picked[0].id, 1, 2, true);
  expect(pickTeam(mine, mine[0].id, 1, 2, false)[0].team).toBe(1);
  expect(pickTeam(mine, mine[0].id, 1, 2, true)[0].team).toBeNull();
});

test('removes a player', () => {
  const players = room('Ali', 'Sara');
  expect(remove(players, players[0].id).map(p => p.name)).toEqual(['Sara']);
});

test('ids say nothing about tokens', () => {
  expect(room('Ali')[0].id).not.toContain('t0');
});
