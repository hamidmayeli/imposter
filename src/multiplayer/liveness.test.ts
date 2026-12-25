import { expect, test } from 'vitest';
import { isStale } from './transport';

test('a phone silent for over 15 s is stale', () => {
  expect(isStale(0, 10_000, 15_001)).toBe(true);
  expect(isStale(0, 10_000, 15_000)).toBe(false);
});

test('nobody is stale right after this phone itself was asleep', () => {
  expect(isStale(0, 5_000, 60_000)).toBe(false); // over 10 s since the previous check
});
