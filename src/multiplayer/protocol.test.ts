import { expect, test } from 'vitest';
import { parseClientMessage, parseHostMessage, PROTOCOL, type ClientMessage, type HostMessage } from './protocol';

const view = {
  game: 'imposter', phase: 'lobby', settings: { duration: 10 }, seen: 0, dealt: 0, spyName: null,
  you: 'a', players: [], round: 0, card: null, timer: null, canStart: false, wordsUsed: 0, wordsTotal: 5,
} as const;

test('parses each valid message', () => {
  const fromGuests: ClientMessage[] = [
    { type: 'hello', v: PROTOCOL, token: 'abc', name: 'Sara' },
    { type: 'seen', round: 2 },
    { type: 'pickTeam', team: 1 },
    { type: 'skip', turn: 3 },
    { type: 'leave' },
  ];
  for (const message of fromGuests) {
    expect(parseClientMessage(JSON.parse(JSON.stringify(message)))).toEqual(message);
  }
  const fromHost: HostMessage[] = [
    { type: 'view', v: PROTOCOL, view: { ...view, players: [] } },
    { type: 'rejected', reason: 'full' },
    { type: 'ended' },
  ];
  for (const message of fromHost) {
    expect(parseHostMessage(JSON.parse(JSON.stringify(message)))).toEqual(message);
  }
});

test.each([
  null, 'x', 5, {}, [], { type: 'nope' },
  { type: 'pickTeam', team: '1' }, { type: 'pickTeam', team: 1.5 }, { type: 'seen' }, { type: 'skip', turn: NaN },
  { type: 'hello', v: 1, token: '', name: 'a' },
  { type: 'hello', v: 1, token: 'x'.repeat(65), name: 'a' },
  { type: 'hello', v: 1, token: 'x', name: 7 },
])('rejects junk from guests: %j', data => {
  expect(parseClientMessage(data)).toBeNull();
});

test.each([null, 'x', {}, { type: 'rejected', reason: 'bored' }, { type: 'view', v: 1 }, { type: 'view', view }])(
  'rejects junk from the host: %j', data => {
    expect(parseHostMessage(data)).toBeNull();
  });

test('keeps a hello from another version, so that it can be answered', () => {
  expect(parseClientMessage({ type: 'hello', v: 99, token: 'abc', name: 'Sara' })).toMatchObject({ v: 99 });
});
