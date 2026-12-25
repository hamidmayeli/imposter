// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createFakeNetwork, settle } from './fakeTransport';
import { createHostSession } from './hostSession';
import { PROTOCOL, type ImposterView } from './protocol';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

async function open(pool = ['one', 'two', 'three', 'four', 'five']) {
  const network = createFakeNetwork();
  const session = createHostSession({
    game: 'imposter', settings: { duration: 10 }, pool, hostName: 'Hamid', open: network.openHost,
  });
  await settle();
  const enter = (token: string, v = PROTOCOL) => {
    const phone = network.connect();
    phone.send({ type: 'hello', v, token, name: token });
    return { ...phone, view: () => phone.last().view as ImposterView };
  };
  return { network, session, enter, view: () => session.getSnapshot().view as ImposterView };
}

test('opens a room with the host in it', async () => {
  const { session, view } = await open();
  expect(session.getSnapshot()).toMatchObject({ status: 'open', roomId: '100000001' });
  expect(view().players).toMatchObject([{ name: 'Hamid', isHost: true, online: true }]);
  expect(session.getSnapshot()).toBe(session.getSnapshot());
});

test('reports that the matchmaker is unreachable', async () => {
  const network = createFakeNetwork();
  network.failHost('service');
  const session = createHostSession({ game: 'imposter', settings: { duration: 1 }, pool: ['a'], hostName: 'H', open: network.openHost });
  await settle();
  expect(session.getSnapshot().status).toBe('service');
});

test('sends each phone its own view', async () => {
  const { session, enter, view } = await open();
  const phones = [enter('sara'), enter('ali')];
  session.nextRound();
  const cards = [view().card, ...phones.map(phone => phone.view().card)];
  expect(cards.filter(card => card?.kind === 'spy')).toHaveLength(1);
  expect(cards.filter(card => card?.kind === 'word')).toHaveLength(2);
  expect(new Set([view(), ...phones.map(phone => phone.view())].map(v => v.you)).size).toBe(3);
});

test('answers bad hellos and closes the connection', async () => {
  const { enter } = await open();
  const old = enter('old', 99);
  expect(old.last()).toEqual({ type: 'rejected', reason: 'version' });
  expect(old.state.closed).toBe(true);
  for (let i = 0; i < 19; i++) enter(`p${i}`);
  const late = enter('late');
  expect(late.last()).toEqual({ type: 'rejected', reason: 'full' });
  expect(late.state.closed).toBe(true);
});

test('ignores junk, and everything before hello', async () => {
  const { network, view } = await open();
  const phone = network.connect();
  phone.send('junk');
  phone.send({ type: 'pickTeam', team: 1 });
  phone.send({ type: 'leave' });
  expect(phone.received).toEqual([]);
  expect(view().players).toHaveLength(1);
});

test('a returning token gets its card back', async () => {
  const { session, enter, view } = await open();
  const sara = enter('sara');
  enter('ali');
  session.nextRound();
  const card = sara.view().card;
  sara.drop();
  expect(view().players[1].online).toBe(false);
  const again = enter('sara');
  expect(again.view()).toMatchObject({ card, you: sara.view().you });
  expect(view().players).toHaveLength(3);
});

test('a second tab takes over from the first', async () => {
  const { enter, view } = await open();
  const first = enter('sara');
  enter('sara');
  expect(first.last()).toEqual({ type: 'rejected', reason: 'replaced' }); // or it would fight to get back in
  expect(first.state.closed).toBe(true);
  expect(view().players[1].online).toBe(true);
});

test('removed players cannot return', async () => {
  const { session, enter, view } = await open();
  const sara = enter('sara');
  session.removePlayer(sara.view().you);
  expect(sara.last()).toEqual({ type: 'rejected', reason: 'removed' });
  expect(sara.state.closed).toBe(true);
  expect(enter('sara').last()).toEqual({ type: 'rejected', reason: 'removed' });
  expect(view().players).toHaveLength(1);
});

test('the host cannot be removed', async () => {
  const { session, view } = await open();
  session.removePlayer(view().you);
  expect(view().players).toHaveLength(1);
});

test('leaving frees the place', async () => {
  const { enter, view } = await open();
  enter('sara').send({ type: 'leave' });
  expect(view().players).toHaveLength(1);
});

test('does not start without enough players', async () => {
  const { session, enter, view } = await open();
  enter('sara');
  session.nextRound();
  expect(view()).toMatchObject({ phase: 'lobby', canStart: false });
});

test('settings wait for the next round', async () => {
  const { session, enter, view } = await open();
  enter('sara'); enter('ali');
  session.nextRound();
  session.begin();
  session.setSettings({ duration: 3 });
  expect(view().settings).toEqual({ duration: 3 });
  expect(view().timer!.remainingMs).toBe(600_000);
  session.nextRound();
  session.begin();
  expect(view().timer!.remainingMs).toBe(180_000);
});

test('the discussion runs out by itself', async () => {
  const { session, enter, view } = await open();
  enter('sara'); enter('ali');
  session.nextRound();
  session.begin();
  vi.advanceTimersByTime(601_000);
  expect(view()).toMatchObject({ phase: 'discussion', timer: { remainingMs: 0 } });
});

test('words are not repeated until all are used', async () => {
  const { session, enter, view } = await open(['one', 'two', 'three']);
  const phones = [enter('sara'), enter('ali')];
  const words = [1, 2, 3].map(() => {
    session.nextRound();
    const card = [view(), ...phones.map(p => p.view())].map(v => v.card).find(c => c?.kind === 'word');
    return card?.kind === 'word' && card.word;
  });
  expect(new Set(words).size).toBe(3);
  expect(view()).toMatchObject({ wordsUsed: 3, wordsTotal: 3 });
});

test('end tells everyone', async () => {
  const { network, session, enter } = await open();
  const phones = [enter('sara'), enter('ali')];
  session.end();
  for (const phone of phones) expect(phone.last()).toEqual({ type: 'ended' });
  expect(network.destroyed).toEqual(['100000001']);
});
