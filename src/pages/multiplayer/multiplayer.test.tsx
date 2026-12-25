// @vitest-environment jsdom
// Several phones on one page: each is rendered on its own and connected through a fake network.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../../App';
import en from '../../i18n/en.json';
import fa from '../../i18n/fa.json';
import { LanguageProvider } from '../../i18n/LanguageContext';
import { createFakeNetwork, settle } from '../../multiplayer/fakeTransport';
import type { OpenGuest, OpenHost } from '../../multiplayer/transport';
import { ThemeProvider } from '../../theme/ThemeContext';
import Host from './Host';
import Join from './Join';

let network: ReturnType<typeof createFakeNetwork>;
vi.mock('../../multiplayer/transport', () => ({
  openHost: ((handlers, roomId) => network.openHost(handlers, roomId)) satisfies OpenHost,
  openGuest: ((roomId, handlers) => network.openGuest(roomId, handlers)) satisfies OpenGuest,
  joinUrl: (roomId: string) => `https://example.com/?join=${roomId}`,
}));

beforeEach(() => {
  network = createFakeNetwork();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('imposter.language', 'en');
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const wait = (work: () => void = () => {}) => act(async () => { work(); await settle(); });

function phone(page: React.ReactNode, entry: { pathname: string; state?: unknown; key?: string }) {
  const { container, unmount } = render(
    <ThemeProvider>
      <LanguageProvider>
        <MemoryRouter initialEntries={[entry]}>{page}</MemoryRouter>
      </LanguageProvider>
    </ThemeProvider>,
    { container: document.body.appendChild(document.createElement('div')) },
  );
  const ui = within(container);
  return {
    ...ui, container, unmount,
    text: () => container.textContent!,
    has: (name: string | RegExp) => ui.queryByRole('button', { name }) !== null,
    tap: (name: string | RegExp) => wait(() => { fireEvent.click(ui.getByRole('button', { name })); }),
    card: () => container.querySelector<HTMLButtonElement>('.reveal-card')!,
    flip: () => wait(() => { fireEvent.click(container.querySelector('.reveal-card')!); }),
    cardText: () => container.querySelector('.reveal-card .heading')!.textContent!,
  };
}
type Phone = ReturnType<typeof phone>;

async function giveName(p: Phone, name: string, button: string) {
  fireEvent.change(p.getByLabelText('Your name'), { target: { value: name } });
  await p.tap(button);
}

async function host(game: 'imposter' | 'connect', state?: unknown) {
  const p = phone(<Host game={game} />, { pathname: `/${game}/host`, state });
  await giveName(p, 'Hamid', 'Open the room');
  return p;
}

async function guest(name: string) {
  for (const key of Object.keys(localStorage)) if (key.startsWith('imposter.room.')) localStorage.removeItem(key);
  const p = phone(<Join roomId="room-1" />, { pathname: '/' });
  await giveName(p, name, 'Join');
  return p;
}

test('both languages have the same keys', () => {
  expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
});

test.each(['Imposter', 'Connect'])('how to play %s explains own phones', game => {
  window.history.replaceState(null, '', `/how-to-play/${game}`);
  render(<App />);
  expect(screen.getByRole('heading', { name: "Everyone's own phone" })).toBeTruthy();
  for (const step of en.ownPhonesSteps) expect(screen.getByText(step)).toBeTruthy();
});

describe('setup', () => {
  const openSetup = (game: string) => {
    window.history.replaceState(null, '', `/${game}`);
    render(<App />);
  };

  test('one shared phone is preselected', () => {
    openSetup('imposter');
    expect(screen.getByRole('button', { name: 'One shared phone' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('group', { name: 'Number of players' })).toBeTruthy();
  });

  test('own phones hides the number of players and leads to the name form', async () => {
    openSetup('imposter');
    fireEvent.click(screen.getByRole('button', { name: "Everyone's own phone" }));
    expect(screen.queryByRole('group', { name: 'Number of players' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    expect(await screen.findByLabelText('Your name')).toBeTruthy();
    expect(window.location.pathname).toBe('/imposter/host');
  });

  test('a join link on the home page asks for a name', async () => {
    window.history.replaceState(null, '', '/?join=room-1');
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Join' })).toBeTruthy();
  });
});

describe('Imposter', () => {
  async function table() {
    const phones = [await host('imposter', { duration: 5, categories: [] }), await guest('Sara'), await guest('Ali')];
    return { phones, hamid: phones[0], sara: phones[1], ali: phones[2] };
  }

  test('the lobby shows the code and who is here', async () => {
    const { hamid, sara } = await table();
    expect(hamid.container.querySelector('svg[role="img"]')).toBeTruthy();
    expect(hamid.getByRole('link', { name: 'https://example.com/?join=room-1' })).toBeTruthy();
    for (const p of [hamid, sara]) {
      expect(p.getAllByRole('listitem').map(item => item.querySelector('bdi')!.textContent)).toEqual(['Hamid', 'Sara', 'Ali']);
    }
  });

  test('a full round on three phones', async () => {
    const { phones, hamid } = await table();
    await hamid.tap('Start Game');
    const cards: string[] = [];
    for (const p of phones) {
      expect(p.cardText()).toBe('Tap to reveal');
      await p.flip();
      cards.push(p.container.querySelector('.reveal-card .text-5xl')?.textContent ?? p.cardText());
    }
    expect(cards.filter(text => text === 'You are the SPY')).toHaveLength(1);
    expect(new Set(cards).size).toBe(2);
    for (const p of phones) expect(p.container.querySelector('.timer-face')!.textContent).toBe('5:00');

    await hamid.tap('Reveal Spy');
    const spy = ['Hamid', 'Sara', 'Ali'][cards.indexOf('You are the SPY')];
    for (const p of phones) expect(p.text()).toContain(`The spy was ${spy}`);
  });

  test('guests see no host controls', async () => {
    const { hamid, sara } = await table();
    const none = () => {
      for (const name of ['Settings', 'Start Game', 'Start the discussion', 'Pause', 'Reveal Spy', 'Next Round', /Remove/]) {
        expect(sara.has(name)).toBe(false);
      }
    };
    none();
    await hamid.tap('Start Game');
    none();
    await hamid.tap('Start the discussion');
    none();
    expect(hamid.has('Next Round')).toBe(true);
  });

  test('a newcomer waits for the next round', async () => {
    const { hamid } = await table();
    await hamid.tap('Start Game');
    const late = await guest('Late');
    expect(late.text()).toContain("You'll join in the next round.");
    expect(late.card()).toBeNull();
  });

  test('a card can be hidden, and a new round hides it again', async () => {
    const { hamid, sara } = await table();
    await hamid.tap('Start Game');
    await sara.flip();
    expect(sara.text()).toContain('Tap to hide');
    await sara.flip();
    expect(sara.cardText()).toBe('Tap to reveal');
    await sara.flip();
    await hamid.tap('Start the discussion');
    expect(sara.text()).toContain('Tap to hide');
    await hamid.tap('Next Round');
    expect(sara.cardText()).toBe('Tap to reveal');
  });

  test('cannot start with two players', async () => {
    const hamid = await host('imposter');
    await guest('Sara');
    expect(hamid.getByRole<HTMLButtonElement>('button', { name: 'Start Game' }).disabled).toBe(true);
    expect(hamid.text()).toContain('At least 3 connected players are needed.');
  });

  test('the host can remove a player', async () => {
    const { hamid, sara } = await table();
    await hamid.tap('Remove Sara');
    expect(hamid.text()).not.toContain('Sara');
    expect(sara.text()).toContain('The host removed you from the room.');
  });

  test('a reloaded page is back in the game without asking for a name', async () => {
    const hamid = await host('imposter');
    const sara = await guest('Sara');
    sara.unmount();
    expect(hamid.text()).toContain('offline');
    const again = phone(<Join roomId="room-1" />, { pathname: '/' });
    await wait();
    expect(again.text()).toContain('Waiting for the host');
    expect(hamid.text()).not.toContain('offline');
  });

  test('leaving asks first', async () => {
    const { hamid, sara } = await table();
    const back = () => wait(() => { fireEvent.click(sara.getByRole('link', { name: 'Back' })); });
    await back();
    expect(sara.getByRole('dialog').textContent).toContain('Leave the game?');
    await sara.tap('Stay');
    expect(sara.queryByRole('dialog')).toBeNull();
    expect(hamid.text()).toContain('Sara');
    await back();
    await sara.tap('Leave');
    expect(hamid.text()).not.toContain('Sara');
  });

  test('only the host beeps', async () => {
    const { default: RoundTimer } = await import('../../components/RoundTimer');
    const sounds = await import('../../components/sounds');
    const beep = vi.spyOn(sounds, 'playBeep').mockImplementation(() => {});
    vi.useFakeTimers();
    const silent = phone(<RoundTimer durationMinutes={5 / 60} silent />, { pathname: '/' });
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(silent.text()).toBe('0:03');
    expect(beep).not.toHaveBeenCalled();
    phone(<RoundTimer durationMinutes={5 / 60} />, { pathname: '/' });
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(beep).toHaveBeenCalled();
  });
});

describe('Connect', () => {
  const settings = { teams: 2, turnDuration: 60, turnGap: 10, categories: [] };
  async function table() {
    const hamid = await host('connect', settings);
    const sara = await guest('Sara');
    await hamid.tap('Team 1');
    await sara.tap('Team 2');
    return { hamid, sara };
  }

  test('setup keeps the number of teams and leads to the name form', async () => {
    window.history.replaceState(null, '', '/connect');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: "Everyone's own phone" }));
    expect(screen.getByRole('group', { name: 'Number of teams' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    expect(await screen.findByLabelText('Your name')).toBeTruthy();
    expect(window.location.pathname).toBe('/connect/host');
  });

  test('a round on two phones', async () => {
    vi.useFakeTimers();
    const { hamid, sara } = await table();
    await hamid.tap('Start Game');
    expect(sara.cardText()).toBe(hamid.cardText());
    expect(sara.cardText()).not.toBe('Tap to reveal');
    await hamid.tap('Start Round');
    for (const p of [hamid, sara]) {
      expect(p.getByRole('heading', { name: /Team 1/ })).toBeTruthy();
      expect(p.container.querySelector('.timer-face')!.textContent).toBe('1:00');
    }
    expect(hamid.text()).toContain("Your team's turn");
    expect(sara.text()).not.toContain("Your team's turn");
    await act(async () => { await vi.advanceTimersByTimeAsync(60_500); });
    for (const p of [hamid, sara]) expect(p.text()).toContain('Team 2 prepares');
    await act(async () => { await vi.advanceTimersByTimeAsync(10_500); });
    for (const p of [hamid, sara]) expect(p.getByRole('heading', { name: /Team 2/ })).toBeTruthy();
    expect(sara.text()).toContain("Your team's turn");
  });

  test("a taken team can't be picked", async () => {
    const { hamid, sara } = await table();
    const taken = sara.getByRole<HTMLButtonElement>('button', { name: /Team 1/ });
    expect(taken.disabled).toBe(true);
    expect(taken.textContent).toContain('Hamid');
    expect(hamid.getByRole('button', { name: /Team 1/ }).getAttribute('aria-pressed')).toBe('true');
  });

  test('every team needs a leader', async () => {
    const hamid = await host('connect', settings);
    await hamid.tap('Team 1');
    expect(hamid.getByRole<HTMLButtonElement>('button', { name: 'Start Game' }).disabled).toBe(true);
    expect(hamid.text()).toContain('Every team needs a connected leader.');
  });

  test('only the active leader and the host see Skip', async () => {
    const { hamid, sara } = await table();
    await hamid.tap('Start Game');
    await hamid.tap('Start Round');
    expect([hamid.has('Skip'), sara.has('Skip')]).toEqual([true, false]);
    await hamid.tap('Skip');
    expect(hamid.text()).toContain('Next team in');
  });

  test('the word is hidden once turns start, and a leader can look again', async () => {
    const { hamid, sara } = await table();
    await hamid.tap('Start Game');
    const word = sara.cardText();
    await hamid.tap('Start Round');
    expect(sara.cardText()).toBe('Tap to reveal');
    await sara.flip();
    expect(sara.cardText()).toBe(word);
  });

  test('a wrong team can be undone, by the host even after the first round', async () => {
    const { hamid, sara } = await table();
    await sara.tap(/Team 2/);
    expect(sara.getByRole('button', { name: 'Team 2' }).getAttribute('aria-pressed')).toBe('false');
    await sara.tap('Team 2');
    await hamid.tap('Start Game');
    await hamid.tap('Settings');
    await hamid.tap(/Team 1/);
    expect(hamid.card()).toBeNull();
    expect((await guest('Ali')).has('Team 1')).toBe(true);
  });

  test('someone without a team sees no word, and can take over a free one', async () => {
    const { hamid } = await table();
    await hamid.tap('Start Game');
    const ali = await guest('Ali');
    expect(ali.card()).toBeNull();
    await hamid.tap('Settings');
    await hamid.tap('Remove Sara');
    await ali.tap('Team 2');
    expect(ali.card()).toBeTruthy();
  });
});

describe("the browser's Back button on the host's phone", () => {
  async function openRoom() {
    window.history.pushState(null, '', '/imposter');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: "Everyone's own phone" }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Hamid' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open the room' }));
    await screen.findByRole('heading', { name: 'Scan to join' });
  }
  const back = () => act(async () => {
    window.history.back();
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  test('asks first, every time', async () => {
    await openRoom();
    for (let i = 0; i < 2; i++) {
      await back();
      expect(screen.getByRole('dialog').textContent).toContain('Leaving ends the game for everyone.');
      fireEvent.click(screen.getByRole('button', { name: 'Stay' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    expect(screen.getByRole('heading', { name: 'Scan to join' })).toBeTruthy();
    expect(network.destroyed).toEqual([]);
  });

  test('ends the game when confirmed', async () => {
    await openRoom();
    await back();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
      await new Promise(resolve => setTimeout(resolve, 50));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(network.destroyed).toEqual(['room-1']);
    expect(window.location.pathname).toBe('/imposter');
  });
});

describe("reloading the host's page", () => {
  const entry = { pathname: '/imposter/host', key: 'visit-1' };
  async function reload(next = entry) {
    const before = phone(<Host game="imposter" />, entry);
    await giveName(before, 'Hamid', 'Open the room');
    const kept = { ...sessionStorage };
    before.unmount(); // unlike a real reload, this ends the room
    Object.entries(kept).forEach(([key, value]) => sessionStorage.setItem(key, value as string));
    const after = phone(<Host game="imposter" />, next);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    return after;
  }

  test('reopens the same room without asking for a name', async () => {
    const hamid = await reload();
    expect(hamid.getByRole('link', { name: 'https://example.com/?join=room-1' })).toBeTruthy();
    expect(hamid.text()).toContain('Hamid');
  });

  test('a new game does not bring the old room back', async () => {
    const hamid = await reload({ ...entry, key: 'visit-2' });
    expect(hamid.getByLabelText('Your name')).toBeTruthy();
  });

  test("shows no browser warning", async () => {
    await host('imposter');
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('problems', () => {
  test.each([
    ['service', "Couldn't connect.", true],
    ['not-found', "This room isn't open any more.", true],
    ['unsupported', "This browser can't connect", false],
  ] as const)('joining: %s', async (error, message, retry) => {
    network.failGuests(error);
    const sara = await guest('Sara');
    expect(sara.getByRole('alert').textContent).toContain(message);
    expect(sara.has('Try again')).toBe(retry);
  });

  test('hosting without the matchmaker can be tried again', async () => {
    network.failHost('service');
    const hamid = await host('imposter');
    expect(hamid.getByRole('alert').textContent).toContain('play on one shared phone');
    network.failHost(undefined);
    await hamid.tap('Try again');
    expect(hamid.text()).toContain('Scan to join');
  });

  test('losing the connection keeps the game on screen, then offers to try again', async () => {
    vi.useFakeTimers();
    await host('imposter');
    const sara = await guest('Sara');
    network.failGuests('not-found');
    await wait(() => network.loseGuests());
    expect(sara.text()).toContain('Connection lost. Reconnecting…');
    expect(sara.text()).toContain('Hamid');
    await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
    expect(sara.has('Try again')).toBe(true);
  });

  test('the timer is still right after being away for a while', async () => {
    vi.useFakeTimers();
    const hamid = await host('imposter', { duration: 5 });
    const sara = await guest('Sara');
    await guest('Ali');
    await hamid.tap('Start Game');
    await hamid.tap('Start the discussion');
    const clock = () => sara.container.querySelector('.timer-face')!.textContent;
    expect(clock()).toBe('5:00');
    network.failGuests('not-found');
    await wait(() => network.loseGuests());
    await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
    expect(sara.getByRole('alert').textContent).toContain("Couldn't reconnect to the host.");
    network.failGuests(undefined);
    await sara.tap('Try again');
    expect(clock()).toBe('3:30');
  });

  test.each([['full', 'This room is full.'], ['version', 'different versions'], ['replaced', 'open in another tab']])(
    'turned away: %s', async (reason, message) => {
      const open = network.openGuest;
      vi.spyOn(network, 'openGuest').mockImplementation((id, handlers) =>
        open(id, { ...handlers, onOpen: () => { handlers.onOpen(); handlers.onMessage({ type: 'rejected', reason }); } }));
      await host('imposter');
      const sara = await guest('Sara');
      expect(sara.getByRole('alert').textContent).toContain(message);
    });

  test('the host ends the game', async () => {
    const hamid = await host('imposter');
    const sara = await guest('Sara');
    await wait(() => { fireEvent.click(hamid.getByRole('link', { name: 'Back' })); });
    await hamid.tap('Leave');
    hamid.unmount();
    await wait();
    expect(sara.getByRole('alert').textContent).toContain('The host ended the game.');
  });
});
