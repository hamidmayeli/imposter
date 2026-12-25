// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createFakeNetwork, settle } from './fakeTransport';
import { createGuestSession, savedName } from './guestSession';
import { createHostSession } from './hostSession';
import { PROTOCOL, type ImposterView } from './protocol';
import type { OpenGuest } from './transport';

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const advance = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await settle(); };

async function room() {
  const network = createFakeNetwork();
  const host = createHostSession({
    game: 'imposter', settings: { duration: 10 }, pool: ['word'], hostName: 'Host', open: network.openHost,
  });
  await settle();
  const enter = async (name = 'Sara') => {
    const guest = createGuestSession({ roomId: '100000001', name, open: network.openGuest });
    guest.start();
    await settle();
    return guest;
  };
  return { network, host, enter, hostView: () => host.getSnapshot().view as ImposterView };
}

/** A host that only records what it is told. */
function recorder() {
  const hellos: { token: string }[] = [];
  const open: OpenGuest = (_roomId, handlers) => {
    queueMicrotask(handlers.onOpen);
    return {
      send(message) {
        hellos.push(message as { token: string });
        handlers.onMessage({ type: 'view', v: PROTOCOL, view: {} });
      },
      close() {},
    };
  };
  return { hellos, open };
}

test('joins and gets a view', async () => {
  const { enter, hostView } = await room();
  const guest = await enter();
  expect(guest.getSnapshot()).toMatchObject({ status: 'joined', view: { phase: 'lobby' } });
  expect(hostView().players.map(p => p.name)).toEqual(['Host', 'Sara']);
  expect(savedName('100000001')).toBe('Sara');
  expect(savedName('100000002')).toBeNull();
});

test('says hello with a remembered token', async () => {
  const { hellos, open } = recorder();
  for (const roomId of ['x', 'x', 'y']) {
    createGuestSession({ roomId, name: 'Sara', open }).start();
    await settle();
  }
  expect(hellos[0].token).toBe(hellos[1].token);
  expect(hellos[2].token).not.toBe(hellos[0].token);
});

test('only remembers the latest 5 rooms', async () => {
  const { open } = recorder();
  for (let i = 0; i < 7; i++) {
    createGuestSession({ roomId: `r${i}`, name: 'Sara', open }).start();
    await settle();
    vi.advanceTimersByTime(1000);
  }
  expect([0, 1, 2, 3, 4, 5, 6].filter(i => savedName(`r${i}`))).toEqual([2, 3, 4, 5, 6]);
});

test('works when storage is blocked', async () => {
  for (const method of ['getItem', 'setItem', 'key'] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => { throw new Error('blocked'); });
  }
  const { enter } = await room();
  expect((await enter()).getSnapshot().status).toBe('joined');
});

test('reconnects with growing delays, gives up after a minute, and can be retried', async () => {
  const { network, enter, hostView } = await room();
  const guest = await enter();
  network.failGuests('not-found');
  const lostAt = Date.now();
  network.loseGuests();
  expect(guest.getSnapshot().status).toBe('reconnecting');
  await advance(24_000);
  expect(network.attempts.slice(1).map(at => at - lostAt)).toEqual([1_000, 3_000, 7_000, 15_000, 23_000]);
  await advance(40_000);
  expect(guest.getSnapshot().status).toBe('lost');
  const attempts = network.attempts.length;
  await advance(60_000);
  expect(network.attempts).toHaveLength(attempts);

  network.failGuests(undefined);
  guest.retry();
  await settle();
  expect(guest.getSnapshot().status).toBe('joined');
  expect(hostView().players).toHaveLength(2);
});

test('keeps the last view while reconnecting', async () => {
  const { network, enter } = await room();
  const guest = await enter();
  const { view } = guest.getSnapshot();
  network.loseGuests();
  expect(guest.getSnapshot().view).toEqual(view);
});

test('reconnects at once when the phone is unlocked', async () => {
  const { network, enter } = await room();
  const guest = await enter();
  network.loseGuests();
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
  expect(guest.getSnapshot().status).toBe('joined');
});

test.each(['ended', 'removed', 'leave'] as const)('does not reconnect after %s', async how => {
  const { network, host, enter, hostView } = await room();
  const guest = await enter();
  if (how === 'ended') host.end();
  if (how === 'removed') host.removePlayer(hostView().players[1].id);
  if (how === 'leave') guest.leave();
  await advance(60_000);
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
  expect(guest.getSnapshot().status).toBe(how === 'leave' ? 'ended' : how);
  expect(network.attempts).toHaveLength(1);
  if (how === 'leave') expect(hostView().players).toHaveLength(1);
});

test('a second tab wins, and the first stays quiet', async () => {
  const { enter, hostView } = await room();
  const first = await enter();
  const second = await enter();
  await advance(60_000);
  expect(first.getSnapshot().status).toBe('replaced');
  expect(second.getSnapshot().status).toBe('joined');
  expect(hostView().players).toHaveLength(2);
});

test('an unknown room is reported at once on the first join', async () => {
  const network = createFakeNetwork();
  const guest = createGuestSession({ roomId: 'gone', name: 'Sara', open: network.openGuest });
  guest.start();
  await settle();
  expect(guest.getSnapshot()).toEqual({ status: 'not-found', view: null });
  expect(savedName('gone')).toBeNull();
});

test('someone who comes back in a new tab waits for a host who is briefly away', async () => {
  const { network, enter, hostView } = await room();
  (await enter()).close();
  network.failGuests('not-found');
  const again = await enter();
  expect(again.getSnapshot().status).toBe('reconnecting');
  network.failGuests(undefined);
  await advance(1_000);
  expect(again.getSnapshot().status).toBe('joined');
  expect(hostView().players).toHaveLength(2);
});

test('a view from another version', async () => {
  const open: OpenGuest = (_roomId, handlers) => {
    queueMicrotask(() => handlers.onMessage({ type: 'view', v: 99, view: {} }));
    return { send() {}, close() {} };
  };
  const guest = createGuestSession({ roomId: 'x', name: 'Sara', open });
  guest.start();
  await settle();
  expect(guest.getSnapshot()).toEqual({ status: 'version', view: null });
});

test('a card looked at while offline still counts', async () => {
  const { network, host, enter, hostView } = await room();
  const guest = await enter();
  localStorage.clear(); // another phone
  createGuestSession({ roomId: '100000001', name: 'Ali', open: network.openGuest }).start();
  await settle();
  host.nextRound();
  network.loseGuests();
  guest.seen();
  await advance(1_000);
  expect(hostView().seen).toBe(1);
});

function lockFor(ms: number) {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  vi.setSystemTime(Date.now() + ms); // timers stand still meanwhile
  visibility.mockReturnValue('visible');
  document.dispatchEvent(new Event('visibilitychange'));
}

test('makes a fresh connection after a long lock, as the old one is probably dead', async () => {
  const { network, enter, hostView } = await room();
  const guest = await enter();
  lockFor(5_000);
  expect(network.attempts).toHaveLength(1);
  lockFor(30_000);
  await settle();
  expect(network.attempts).toHaveLength(2);
  expect(guest.getSnapshot().status).toBe('joined');
  expect(hostView().players).toMatchObject([{ online: true }, { online: true }]);
});

test('tries again by itself when a phone that had given up is unlocked', async () => {
  const { network, enter } = await room();
  const guest = await enter();
  network.failGuests('not-found');
  network.loseGuests();
  await advance(61_000);
  expect(guest.getSnapshot().status).toBe('lost');
  network.failGuests(undefined);
  lockFor(1_000);
  await settle();
  expect(guest.getSnapshot().status).toBe('joined');
});

test('can be started again after closing', async () => {
  const { enter, hostView } = await room();
  const guest = await enter();
  guest.close();
  expect(hostView().players[1].online).toBe(false);
  guest.start();
  await settle();
  expect(guest.getSnapshot().status).toBe('joined');
  expect(hostView().players).toHaveLength(2);
});
