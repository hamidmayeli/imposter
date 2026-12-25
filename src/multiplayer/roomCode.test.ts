import { expect, test } from 'vitest';
import { groupsOf, newRoomCode, parseRoomCode } from './roomCode';

test('a room code is 9 digits and does not start with 0', () => {
  const codes = Array.from({ length: 200 }, newRoomCode);
  for (const code of codes) expect(code).toMatch(/^[1-9]\d{8}$/);
  expect(new Set(codes).size).toBe(200);
});

test('is shown in groups of three', () => {
  expect(groupsOf('482913057')).toEqual(['482', '913', '057']);
});

test.each([
  '482913057', '482 913 057', ' 482  913 057 ', '482-913-057', '4829 13057',
  '۴۸۲ ۹۱۳ ۰۵۷', // Farsi keyboard
  '٤٨٢٩١٣٠٥٧',   // Arabic keyboard
])('accepts %j', typed => {
  expect(parseRoomCode(typed)).toBe('482913057');
});

test.each(['', '482 913 05', '482 913 0571', '482 913 o57'])('does not accept %j', typed => {
  expect(parseRoomCode(typed)).toBeNull();
});
