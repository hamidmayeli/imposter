import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { connectRules as rules, type ConnectRound } from './connect';
import { createFakeNetwork, settle } from './fakeTransport';
import { createHostSession } from './hostSession';
import { PROTOCOL, type ConnectView } from './protocol';
import type { Player } from './roster';

const person = (id: string, team: number | null, online = true): Player => ({
  id, name: `Name ${id}`, online, isHost: id === 'host', team, token: `token-${id}`, connId: null,
});
const people = [person('host', null), person('one', 1), person('two', 2), person('three', 3)];
const settings = { teams: 2, turnDuration: 60, turnGap: 10 };

const view = (round: ConnectRound | null, id = 'host', now = 0) =>
  rules.view({ round, players: people, settings, wordsUsed: 1, wordsTotal: 9 }, id, now);
const start = (changes = {}) => rules.start(people, { ...settings, ...changes }, 'Banana', 1, 0);
const act = (round: ConnectRound, action: Parameters<typeof rules.act>[1], now = 0) => rules.act(round, action, people, now);
const expire = (round: ConnectRound, now = 0) => act(round, { type: 'expire', key: rules.timer(round)!.key }, now);
const skip = (round: ConnectRound, playerId: string, turn: number) => act(round, { type: 'skip', playerId, turn });

test('needs a connected leader for every team', () => {
  expect(rules.canStart(people, settings)).toBe(true);
  expect(rules.canStart([people[0], people[1]], settings)).toBe(false);
  expect(rules.canStart([people[1], person('two', 2, false)], settings)).toBe(false);
});

test('only leaders get the word', () => {
  let round = start();
  for (const phase of ['word', 'turn', 'gap']) {
    expect(view(round).phase).toBe(phase);
    for (const id of ['one', 'two']) expect(view(round, id).card).toEqual({ kind: 'word', word: 'Banana' });
    for (const id of ['host', 'three']) expect(JSON.stringify(view(round, id))).not.toContain('Banana');
    round = phase === 'word' ? act(round, { type: 'begin' }) : expire(round);
  }
});

test('turns go round', () => {
  let round = act(start(), { type: 'begin' });
  expect(view(round)).toMatchObject({ phase: 'turn', activeTeam: 1, turn: 1, timer: { remainingMs: 60_000 } });
  round = expire(round);
  expect(view(round)).toMatchObject({ phase: 'gap', nextTeam: 2, timer: { remainingMs: 10_000 } });
  round = expire(round);
  expect(view(round)).toMatchObject({ phase: 'turn', activeTeam: 2, turn: 2 });
  round = expire(expire(round));
  expect(view(round)).toMatchObject({ phase: 'turn', activeTeam: 1, turn: 3 });
});

test('no gap when it is 0', () => {
  const round = expire(act(start({ turnGap: 0 }), { type: 'begin' }));
  expect(view(round)).toMatchObject({ phase: 'turn', activeTeam: 2 });
});

test('only the active leader or the host can skip', () => {
  const round = act(start(), { type: 'begin' });
  expect(skip(round, 'two', 1)).toBe(round);
  expect(skip(round, 'three', 1)).toBe(round);
  expect(view(skip(round, 'one', 1)).phase).toBe('gap');
  expect(view(skip(round, 'host', 1)).phase).toBe('gap');
});

test('a late or repeated skip is ignored', () => {
  const round = act(start({ turnGap: 0 }), { type: 'begin' });
  const next = skip(round, 'host', 1);
  expect(view(next)).toMatchObject({ activeTeam: 2, turn: 2 });
  expect(skip(next, 'host', 1)).toBe(next);
});

test('an old timer cannot end the current turn', () => {
  const round = act(start(), { type: 'begin' });
  const { key } = rules.timer(round)!;
  const later = expire(expire(round));
  expect(act(later, { type: 'expire', key })).toBe(later);
});

test('waking late moves one step', () => {
  const round = expire(act(start(), { type: 'begin' }), 360_000);
  expect(view(round, 'host', 360_000)).toMatchObject({ phase: 'gap', nextTeam: 2, timer: { remainingMs: 10_000 } });
});

test('pause only works during a turn', () => {
  const round = start();
  expect(act(round, { type: 'togglePause' })).toBe(round);
  const turn = act(round, { type: 'begin' });
  expect(view(act(turn, { type: 'togglePause' }, 20_000)).timer).toMatchObject({ remainingMs: 40_000, paused: true });
  const gap = expire(turn);
  expect(act(gap, { type: 'togglePause' })).toBe(gap);
});

describe('in a room', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  async function open(teams: number) {
    const network = createFakeNetwork();
    const session = createHostSession({
      game: 'connect', settings: { ...settings, teams }, pool: ['Banana'], hostName: 'Host', open: network.openHost,
    });
    await settle();
    const enter = (token: string, team?: number) => {
      const phone = network.connect();
      phone.send({ type: 'hello', v: PROTOCOL, token, name: token });
      if (team) phone.send({ type: 'pickTeam', team });
      return { ...phone, view: () => phone.last().view as ConnectView };
    };
    const hostView = () => session.getSnapshot().view as ConnectView;
    return { session, enter, view: hostView };
  }
  const word = { kind: 'word', word: 'Banana' };

  test('a turn runs out by itself, then the next team plays', async () => {
    const { session, enter, view } = await open(2);
    session.pickTeam(1);
    const two = enter('two', 2);
    session.nextRound();
    session.begin();
    vi.advanceTimersByTime(60_500);
    expect(two.view().phase).toBe('gap');
    vi.advanceTimersByTime(10_500);
    expect(view()).toMatchObject({ phase: 'turn', activeTeam: 2 });
    two.send({ type: 'skip', turn: 2 });
    expect(view().phase).toBe('gap');
  });

  test('a replacement leader gets the word', async () => {
    const { session, enter } = await open(2);
    session.pickTeam(1);
    const two = enter('two', 2);
    session.nextRound();
    session.removePlayer(two.view().you);
    const newcomer = enter('new');
    expect(newcomer.view().card).toBeNull();
    newcomer.send({ type: 'pickTeam', team: 2 });
    expect(newcomer.view().card).toEqual(word);
  });

  test('leaders cannot switch teams during a round', async () => {
    const { session, enter } = await open(2);
    session.pickTeam(1);
    const two = enter('two', 2);
    session.nextRound();
    session.setSettings({ ...settings, teams: 3 });
    two.send({ type: 'pickTeam', team: 3 });
    expect(two.view().players[1].team).toBe(2);
  });

  test('fewer teams frees leaders in the next round', async () => {
    const { session, enter } = await open(3);
    session.pickTeam(1);
    enter('two', 2);
    const three = enter('three', 3);
    session.nextRound();
    session.setSettings({ ...settings, teams: 2 });
    expect(three.view().card).toEqual(word);
    session.nextRound();
    expect(three.view().players[2].team).toBeNull();
    expect(three.view().card).toBeNull();
  });

  test('fewer teams frees leaders at once in the lobby', async () => {
    const { session, enter } = await open(3);
    const three = enter('three', 3);
    session.setSettings({ ...settings, teams: 2 });
    expect(three.view().players[1].team).toBeNull();
  });
});
