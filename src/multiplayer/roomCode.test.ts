import { expect, test } from 'vitest';
import { newRoomCode, parseRoomCode } from './roomCode';

test('a room code is 6 digits and does not start with 0', () => {
  const codes = Array.from({ length: 200 }, newRoomCode);
  for (const code of codes) expect(code).toMatch(/^[1-9]\d{5}$/);
  expect(new Set(codes).size).toBeGreaterThan(190);
});

test.each([
  ['482913', '482913'],
  [' 482 913 ', '482913'],
  ['482-913', '482913'],
  ['۴۸۲۹۱۳', '482913'], // Farsi keyboard
  ['٤٨٢٩١٣', '482913'], // Arabic keyboard
  ['4829135', '482913'],
  ['48a', '48'],
  ['', ''],
])('reads %j as %j', (typed, code) => {
  expect(parseRoomCode(typed)).toBe(code);
});
