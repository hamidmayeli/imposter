import { afterEach, expect, test, vi } from 'vitest';
import { imposterRules as rules, type ImposterRound } from './imposter';
import type { Player } from './roster';

const person = (id: string, online = true): Player => ({
  id, name: `Name ${id}`, online, isHost: id === 'a', team: null, token: `token-${id}`, connId: null,
});
const four = [person('a'), person('b'), person('c'), person('d', false)];
const settings = { duration: 10 };
const view = (round: ImposterRound | null, id: string, now = 0, players = four) =>
  rules.view({ round, players, settings, wordsUsed: 1, wordsTotal: 9 }, id, now);
const start = (now = 0) => rules.start(four, settings, 'Banana', 1, now);
const seen = (round: ImposterRound, playerId: string, number = 1, now = 0) =>
  rules.act(round, { type: 'seen', playerId, round: number }, four, now);

afterEach(() => { vi.restoreAllMocks(); });

test('needs three connected players', () => {
  expect(rules.canStart(four, settings)).toBe(true);
  expect(rules.canStart([person('a'), person('b'), person('c', false)], settings)).toBe(false);
});

test.each([[0, 'a'], [0.999, 'c']])('never deals an offline player (random %d)', (random, spy) => {
  vi.spyOn(Math, 'random').mockReturnValue(random);
  const round = start();
  expect(view(round, spy).card).toEqual({ kind: 'spy' });
  expect(view(round, 'b').card).toEqual({ kind: 'word', word: 'Banana' });
  expect(view(round, 'd').card).toBeNull();
  expect(view(round, 'b').dealt).toBe(3);
});

test("the spy's view and a waiting player's view never contain the word", () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  let round = start();
  for (const action of [{ type: 'begin' }, { type: 'revealSpy' }] as const) {
    for (const id of ['a', 'd']) expect(JSON.stringify(view(round, id))).not.toContain('Banana');
    round = rules.act(round, action, four, 0);
  }
  for (const id of ['a', 'd']) expect(JSON.stringify(view(round, id))).not.toContain('Banana');
});

test('views give away nothing else', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0); // the spy is a
  const first = view(start(), 'b');
  expect(JSON.stringify(first)).not.toContain('token');
  expect(first.spyName).toBeNull();
  vi.spyOn(Math, 'random').mockReturnValue(0.999); // the spy is c
  expect(view(start(), 'b')).toEqual(first);
});

test('discussion starts when every dealt player has looked', () => {
  let round = start();
  round = seen(seen(round, 'a'), 'a');
  round = seen(round, 'b', 7); // from another round
  round = seen(round, 'd');    // was not dealt in
  expect(view(round, 'a')).toMatchObject({ phase: 'reveal', seen: 1, timer: null });
  round = seen(seen(round, 'b'), 'c', 1, 5_000);
  expect(view(round, 'a', 6_000)).toMatchObject({
    phase: 'discussion', timer: { remainingMs: 10 * 60_000 - 1_000, paused: false },
  });
});

test('nobody waits for a dealt player who was removed', () => {
  const left = four.filter(player => player.id !== 'c');
  const round = rules.act(seen(seen(start(), 'a'), 'b'), { type: 'playersChanged' }, left, 0);
  expect(view(round, 'a', 0, left)).toMatchObject({ phase: 'discussion', dealt: 2, seen: 2 });
});

test('the host can begin sooner', () => {
  const round = rules.act(start(), { type: 'begin' }, four, 0);
  expect(view(round, 'a').phase).toBe('discussion');
  expect(rules.act(round, { type: 'begin' }, four, 9_000)).toBe(round);
});

test('pause keeps the remaining time', () => {
  let round = rules.act(start(), { type: 'begin' }, four, 0);
  const key = view(round, 'a').timer!.key;
  round = rules.act(round, { type: 'togglePause' }, four, 560_000);
  expect(view(round, 'a', 600_000).timer).toMatchObject({ remainingMs: 40_000, paused: true });
  round = rules.act(round, { type: 'togglePause' }, four, 620_000);
  const timer = view(round, 'a', 620_000).timer!;
  expect(timer).toMatchObject({ remainingMs: 40_000, paused: false });
  expect(timer.key).not.toBe(key);
});

test('the timer stays at zero when time is up', () => {
  let round = rules.act(start(), { type: 'begin' }, four, 0);
  round = rules.act(round, { type: 'expire', key: rules.timer(round)!.key }, four, 600_000);
  expect(view(round, 'a', 700_000).timer).toMatchObject({ remainingMs: 0, paused: false });
  expect(rules.timer(round)!.endsAt).toBeNull();
  expect(rules.act(round, { type: 'togglePause' }, four, 700_000)).toBe(round);
});

test("the spy's name survives their removal", () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
  const round = rules.act(start(), { type: 'revealSpy' }, four, 0);
  expect(view(round, 'a', 0, four.filter(player => player.id !== 'c')).spyName).toBe('Name c');
});

test('the lobby', () => {
  expect(view(null, 'a')).toMatchObject({ phase: 'lobby', round: 0, card: null, timer: null, canStart: true });
});
