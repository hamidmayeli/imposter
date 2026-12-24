// @vitest-environment jsdom
// Playing on one shared phone must keep working as it always has.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import App from '../App';

vi.mock('peerjs', () => {
  throw new Error('playing on one phone must not load peerjs');
});

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const wait = (seconds: number) => {
  // one second at a time, so that effects run in between
  for (let i = 0; i < seconds; i++) act(() => { vi.advanceTimersByTime(1000); });
};
const card = () => document.querySelector<HTMLButtonElement>('.reveal-card')!;

function setUp(game: 'imposter' | 'connect') {
  render(<App />);
  fireEvent.click(document.querySelector(`a[href="/${game}"]`)!);
  tap('Start Game');
}

/** Passes the phone around; returns what each player saw. */
function lookAtCards(players: number) {
  const seen: string[] = [];
  for (let i = 0; i < players; i++) {
    expect(screen.getByRole('heading', { name: `Player ${i + 1}` })).toBeTruthy();
    fireEvent.click(card());
    seen.push(card().querySelector('.heading')!.textContent!);
    fireEvent.click(card());
  }
  return seen;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.setItem('imposter.language', 'en');
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('imposter deals one spy and the same word to everyone else', () => {
  setUp('imposter');
  const seen = lookAtCards(4);
  const words = seen.filter(text => text !== 'You are the SPY');
  expect(words).toHaveLength(3);
  expect(new Set(words).size).toBe(1);
  expect(screen.getByRole('heading', { name: 'Discussion time' })).toBeTruthy();
  expect(document.querySelector('.timer-face')!.textContent).toBe('10:00');
});

test('imposter reveals the spy', () => {
  setUp('imposter');
  const spy = lookAtCards(4).indexOf('You are the SPY') + 1;
  tap('Reveal Spy');
  expect(screen.getByRole('status').textContent).toBe(`The spy was Player ${spy}`);
});

test('imposter next round starts again at player 1', () => {
  setUp('imposter');
  lookAtCards(4);
  tap('Next Round');
  expect(screen.getByRole('heading', { name: 'Player 1' })).toBeTruthy();
  expect(card().textContent).toContain('Tap to reveal');
});

test('connect runs word, turn, gap, next team', () => {
  setUp('connect');
  const word = document.querySelector('.panel.heading')!.textContent!;
  expect(word).not.toBe('');
  tap('Start Round');
  expect(screen.queryByText(word)).toBeNull();
  expect(screen.getByRole('heading', { name: 'Team 1' })).toBeTruthy();
  wait(60);
  expect(screen.getByRole('status').textContent).toContain('Next team in 10');
  wait(10);
  expect(screen.getByRole('heading', { name: 'Team 2' })).toBeTruthy();
});

test('connect skip goes to the gap', () => {
  setUp('connect');
  tap('Start Round');
  tap('Skip');
  expect(screen.getByRole('status').textContent).toContain('Next team in');
});

test.each(['imposter', 'connect'] as const)('%s setup can start without choosing a mode', game => {
  setUp(game);
  expect(window.location.pathname).toBe(`/${game}/play`);
});
