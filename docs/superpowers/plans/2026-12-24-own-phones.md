# Everyone's Own Phone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each player join Imposter or Connect from their own phone by scanning one QR code, while single-phone play stays unchanged.

**Architecture:** The host's browser owns the game in a plain TypeScript session object. It sends each phone a `View` containing only what that player may see. PeerJS sits behind a small transport interface, so game logic is tested with a fake. The existing `Play.tsx` pages are not touched.

**Tech Stack:** React 19, TypeScript, Vite 7, `peerjs` 1.5.5, `qrcode.react` 4.2.0; tests with `vitest` 5.1.2, `jsdom`, `@testing-library/react`, `@testing-library/user-event`.

**Spec:** [2026-12-24-own-phones-design.md](../specs/2026-12-24-own-phones-design.md)

## Global Constraints

- Single-phone play is the default, behaves as today and makes no network requests. Do not modify `src/pages/imposter/Play.tsx` or `src/pages/connect/Play.tsx`.
- Load `peerjs` only through dynamic `import('peerjs')` when hosting or joining.
- Never send a player's token to anyone else, or the word to someone who may not see it.
- Imposter needs at least 3 connected players. A room holds at most 20 people. Names are at most 20 characters.
- Every new text exists in both `en.json` and `fa.json`. Show numbers with `useNum()`, and wrap names and words in `<bdi>`.
- Work on branch `feat/own-phones`. `pnpm test && pnpm lint && pnpm build` passes at the end of every task.

## Review Focus

1. A phone locks mid-round and returns in a new tab: same player, same card (Task 3).
2. Skip arrives twice, or just after the turn ended: the next team keeps its turn (Task 5).
3. The host's phone sleeps past the end of a turn: the game moves one step, not several (Task 5).
4. Someone is offline when a round starts: they are never the spy, and a team without a connected leader blocks the start (Tasks 4 and 5).
5. Blank, very long, repeated or right-to-left names: the list stays readable and unambiguous (Task 3).

## Files

| File | Responsibility |
|---|---|
| `src/multiplayer/protocol.ts` | Message and `View` types, parsing of untrusted messages |
| `src/multiplayer/transport.ts` | PeerJS wrapper: rooms, connections, liveness |
| `src/multiplayer/roster.ts` | Who is in the room |
| `src/multiplayer/imposter.ts`, `connect.ts` | Rules and per-player view of each game |
| `src/multiplayer/hostSession.ts` | Ties roster, rules, clock and transport together |
| `src/multiplayer/guestSession.ts` | Joining, reconnecting, latest view |
| `src/components/useWakeLock.ts` | Keeps the screen on |
| `src/pages/multiplayer/Host.tsx`, `Join.tsx` | The two entry pages |
| `src/pages/multiplayer/Lobby.tsx`, `ImposterScreen.tsx`, `ConnectScreen.tsx` | Screens drawn from a `View`, shared by host and guests |

---

### Task 1: Prove that real phones connect

**This is a gate. Do not start Task 2 until the user has reported the results.**

**Files:**
- Create: `src/multiplayer/transport.ts`, `src/multiplayer/liveness.test.ts`, `src/pages/NetTest.tsx` (temporary)
- Modify: `src/App.tsx` (temporary, shown for `/?net-test`), `package.json`

**Interfaces (produces):**

```ts
export type NetError = 'service' | 'not-found' | 'unsupported';
export interface HostTransport {
  send(connId: string, message: unknown): void;
  close(connId: string): void;
  destroy(): void; // waits 500 ms so that final messages get out
}
export interface HostHandlers {
  onReady(roomId: string): void;
  onMessage(connId: string, data: unknown): void;
  onClose(connId: string): void;
  onError(error: NetError): void;
}
export type OpenHost = (handlers: HostHandlers) => HostTransport;

export interface GuestTransport { send(message: unknown): void; close(): void }
export interface GuestHandlers {
  onOpen(): void;
  onMessage(data: unknown): void;
  onClose(): void;
  onError(error: NetError): void;
}
export type OpenGuest = (roomId: string, handlers: GuestHandlers) => GuestTransport;

export const openHost: OpenHost;
export const openGuest: OpenGuest;
export function joinUrl(roomId: string): string;
export function isStale(lastSeen: number, previousCheck: number, now: number): boolean;
```

- [ ] **Step 1:** Create the branch. Run `pnpm add peerjs@1.5.5 qrcode.react@4.2.0` and `pnpm add -D vitest@5.1.2 jsdom @testing-library/react @testing-library/user-event`. Add the script `"test": "vitest run"`.
- [ ] **Step 2: Write the failing test** in `liveness.test.ts`:

```ts
test('a phone silent for over 15 s is stale', () => {
  expect(isStale(0, 10_000, 15_001)).toBe(true);
  expect(isStale(0, 10_000, 15_000)).toBe(false);
});
test('nobody is stale right after this phone itself was asleep', () => {
  expect(isStale(0, 5_000, 60_000)).toBe(false); // over 10 s since the previous check
});
```

- [ ] **Step 3:** Run `pnpm test`. Expected: FAIL, `isStale` is not defined.
- [ ] **Step 4: Implement `transport.ts`:**
  - The room id is `imposter-` plus 16 characters from `a-z0-9`, using `crypto.getRandomValues` (`randomUUID` is missing on plain-http test addresses). On `unavailable-id`, try a new id.
  - Use PeerJS default servers and `{ reliable: true, serialization: 'json' }`.
  - Both sides send `{ type: 'ping' }` every 5 s and check liveness at the same time. Pings are handled here and never reach `onMessage`. If the host's check was itself delayed by over 10 s, reset every `lastSeen` to now.
  - When the host loses only the matchmaker (`disconnected`), call `peer.reconnect()` and retry every 5 s. Existing players stay connected.
  - Map `peer-unavailable` to `not-found`, `browser-incompatible` to `unsupported`, and other fatal errors to `service`. Report `service` if nothing opens within 15 s.
  - `onClose` fires at most once per connection. Ignore callbacks after `close()` or `destroy()`, including when `import('peerjs')` resolves late (React StrictMode mounts twice).
  - `joinUrl` returns `<origin><BASE_URL>?join=<roomId>`.
- [ ] **Step 5:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 6:** Build the test page at `/?net-test`. Without `?room=` it hosts and shows a QR code to `/?net-test&room=<id>`. Both sides show connection status, a "send" button with a count of messages received, and round-trip time.
- [ ] **Step 7: The user tests on real phones** using a deployed preview, or `pnpm build && pnpm preview` opened at the computer's LAN address (not `localhost`):

| Check | Expected |
|---|---|
| iPhone hosts, Android and iPhone join | All connect within 10 s |
| Android hosts, iPhone and Android join | All connect within 10 s |
| A guest locks the phone for 30 s | Host shows it offline |
| The host locks the phone for 30 s, then unlocks | Guests are connected, or can connect again by reloading |
| Guest WiFi or a phone hotspot, if available | Note the result |

- [ ] **Step 8:** Record the results in the spec under "Known limits". If the first two rows fail, stop and return to the user.
- [ ] **Step 9:** Delete `NetTest.tsx` and its route. Commit `feat: add phone-to-phone transport`.

---

### Task 2: Protect single-phone play with tests

**Files:**
- Create: `src/pages/singlePhone.test.tsx`
- Modify: `vite.config.ts` only if the tests need configuration

- [ ] **Step 1:** Write tests against today's code, using `// @vitest-environment jsdom`, `<App />`, English, and fake timers where time passes. Mock `peerjs` with a factory that throws, which proves that it is never loaded.

| Test | Asserts |
|---|---|
| `imposter deals one spy and the same word to everyone else` | With the default 4 players, tapping through gives exactly 1 "You are the SPY" and 3 identical words, then "Discussion time" |
| `imposter reveals the spy` | "Reveal Spy" shows "The spy was Player N", matching the card seen |
| `imposter next round starts again at player 1` | "Player 1" with a hidden card |
| `connect runs word, turn, gap, next team` | Word shown; after "Start Round" it is hidden and "Team 1" is active; after 60 s the gap shows; after 10 s more "Team 2" is active |
| `connect skip goes to the gap` | "Skip" shows "Next team in" |
| `setup can start without choosing a mode` | Home → New Game → Start Game reaches the play screen in both games |

- [ ] **Step 2:** Run `pnpm test`. Expected: PASS without changing any app code. **These tests must stay green and unedited in every later task.**
- [ ] **Step 3:** Commit `test: cover single-phone play`.

---

### Task 3: Messages and roster

**Files:**
- Create: `src/multiplayer/protocol.ts`, `src/multiplayer/roster.ts`
- Test: `src/multiplayer/protocol.test.ts`, `src/multiplayer/roster.test.ts`

**Interfaces (produces):**

```ts
// protocol.ts
export const PROTOCOL = 1;
export type ClientMessage =
  | { type: 'hello'; v: number; token: string; name: string }
  | { type: 'seen'; round: number }
  | { type: 'pickTeam'; team: number }
  | { type: 'skip'; turn: number }
  | { type: 'leave' };
export type RejectReason = 'version' | 'full' | 'removed';
export type HostMessage =
  | { type: 'view'; v: number; view: View }
  | { type: 'rejected'; reason: RejectReason }
  | { type: 'ended' };
export function parseClientMessage(data: unknown): ClientMessage | null;
export function parseHostMessage(data: unknown): HostMessage | null;

export type PublicPlayer = { id: string; name: string; online: boolean; isHost: boolean; team: number | null };
export type TimerView = { key: number; remainingMs: number; paused: boolean };
export type Card = { kind: 'word'; word: string } | { kind: 'spy' };
type ViewBase = {
  you: string; players: PublicPlayer[];
  round: number;            // 0 in the lobby
  card: Card | null;        // null: nothing for this player to see
  timer: TimerView | null;
  canStart: boolean;        // a new round could start now
  wordsUsed: number; wordsTotal: number;
};
export type ImposterView = ViewBase & {
  game: 'imposter'; phase: 'lobby' | 'reveal' | 'discussion';
  settings: ImposterSettings; seen: number; dealt: number; spyName: string | null;
};
export type ConnectView = ViewBase & {
  game: 'connect'; phase: 'lobby' | 'word' | 'turn' | 'gap';
  settings: ConnectSettings; turn: number; activeTeam: number; nextTeam: number;
};
export type View = ImposterView | ConnectView;
export type ImposterSettings = { duration: number };                                   // minutes
export type ConnectSettings = { teams: number; turnDuration: number; turnGap: number }; // seconds

// roster.ts: pure functions, players in order of joining
export type Player = PublicPlayer & { token: string; connId: string | null };
export function join(players: Player[], who: { token: string; name: string; connId: string | null; isHost?: boolean }):
  { players: Player[]; player: Player; replacedConnId: string | null } | 'full';
export function disconnect(players: Player[], connId: string): Player[];
export function remove(players: Player[], playerId: string): Player[];
export function pickTeam(players: Player[], playerId: string, team: number, teams: number, canSwitch: boolean): Player[];
```

- [ ] **Step 1: Write the failing tests:**

| Test | Asserts |
|---|---|
| `parses each valid message` | Every variant survives a round trip |
| `rejects junk` | `null`, `'x'`, `{}`, an unknown type, `team: '1'`, and an empty or over-64-character token all give `null` |
| `keeps a hello from another version` | `v: 99` still parses, so that the host can answer `version` |
| `cleans names` | `'  Sara  '` → `Sara`; 50 letters → 20; blank → `?` |
| `numbers repeated names` | Three `Sara` → `Sara`, `Sara 2`, `Sara 3`, each at most 20 characters |
| `same token returns to the same place` | Same id, name and team, `online: true`, `replacedConnId` is the old connection, list length unchanged |
| `a late close of the replaced connection changes nothing` | `disconnect` with the old id leaves the player online |
| `the 21st person is refused` | `'full'`, but a known token can still return |
| `a team has one leader` | Picking a taken team, 0, or above `teams` changes nothing |
| `switching teams needs canSwitch` | With `false`, only a player without a team can pick |

- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL, modules missing.
- [ ] **Step 3:** Implement both files. Player ids are random and unrelated to tokens.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add room messages and roster`.

---

### Task 4: Imposter rules and host session

**Files:**
- Create: `src/multiplayer/imposter.ts`, `src/multiplayer/hostSession.ts`, `src/multiplayer/fakeTransport.ts` (used only by tests)
- Test: `src/multiplayer/imposter.test.ts`, `src/multiplayer/hostSession.test.ts`

**Interfaces:**
- Consumes: Task 1 transport types, Task 3 types, `drawWord` from `src/game/words.ts`.
- Produces:

```ts
// imposter.ts
export type Timer = { key: number; remainingMs: number; endsAt: number | null }; // null while paused
export type Rules<S, R, V extends View> = {
  canStart(players: Player[], settings: S): boolean;
  start(players: Player[], settings: S, word: string, number: number, now: number): R;
  act(round: R, action: GameAction, players: Player[], now: number): R; // same object when nothing changes
  timer(round: R | null): Timer | null;
  view(ctx: { round: R | null; players: Player[]; settings: S; wordsUsed: number; wordsTotal: number }, playerId: string, now: number): V;
};
export type GameAction =
  | { type: 'seen'; playerId: string; round: number }
  | { type: 'skip'; playerId: string; turn: number }
  | { type: 'begin' }        // discussion in Imposter, turns in Connect
  | { type: 'togglePause' }
  | { type: 'revealSpy' }
  | { type: 'expire'; key: number };
export const imposterRules: Rules<ImposterSettings, ImposterRound, ImposterView>;

// hostSession.ts
export type HostStatus = 'opening' | 'open' | NetError;
export interface HostSession<S = ImposterSettings | ConnectSettings> {
  subscribe(listener: () => void): () => void;
  getSnapshot(): { status: HostStatus; roomId: string | null; view: View }; // stable until something changes
  setSettings(settings: S): void;
  nextRound(): void;         // also starts the first round
  begin(): void;
  togglePause(): void;
  revealSpy(): void;
  seen(): void;
  skip(): void;
  pickTeam(team: number): void;
  removePlayer(playerId: string): void;
  end(): void;               // tells the guests, then closes
}
export function createHostSession(options: {
  game: 'imposter' | 'connect'; settings: ImposterSettings | ConnectSettings;
  pool: string[]; hostName: string; open: OpenHost;
}): HostSession;
```

- [ ] **Step 1: Write the failing rules tests:**

| Test | Asserts |
|---|---|
| `needs three connected players` | Two online plus one offline → `canStart` false |
| `never deals an offline player` | With `Math.random` mocked to 0, then 0.999, the spy is online and offline players have `card: null` |
| `the spy's view never contains the word` | `JSON.stringify(view)` lacks the word for the spy and for a waiting player |
| `views give away nothing else` | No view contains any token; `spyName` is null before `revealSpy`; views of non-spies carry nothing about who the spy is |
| `discussion starts when every dealt player has looked` | Repeated and old-round `seen` don't count; the timer is `duration * 60_000` |
| `the host can begin sooner` | `begin` moves from reveal to discussion, and does nothing in discussion |
| `pause keeps the remaining time` | Pause at 40 s left, resume 1 min later: 40 s left with a new `key` |
| `the spy's name survives their removal` | `revealSpy` still shows it |

- [ ] **Step 2: Write the failing session tests** with the fake transport and fake timers:

| Test | Asserts |
|---|---|
| `sends each phone its own view` | Every change sends one personal view to every connected player |
| `answers bad hellos` | A wrong version gets `rejected/version`, a 21st person `rejected/full`, then the connection closes |
| `ignores everything before hello` | `skip` from an unknown connection has no effect |
| `a returning token gets its card back` | The same `card` in the first view after a second `hello` |
| `removed players cannot return` | `rejected/removed` straight away and on a later `hello` with that token |
| `leaving frees the place` | `leave` removes the player |
| `settings wait for the next round` | A new duration changes the running timer only after `nextRound` |
| `words are not repeated until all are used` | A pool of 3 gives 3 different words |
| `end tells everyone` | `ended` is sent to all, then `destroy` is called |

- [ ] **Step 3:** Run `pnpm test`. Expected: FAIL, modules missing.
- [ ] **Step 4:** Implement. The session holds the roster, used words and round, chooses `Rules` by game, and schedules one timeout for `timer.endsAt` that sends `expire` with that timer's `key`. Rules ignore an old `key`. In Imposter, `expire` leaves the timer at 0.
- [ ] **Step 5:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: host Imposter for several phones`.

---

### Task 5: Connect rules

**Files:**
- Create: `src/multiplayer/connect.ts`
- Modify: `src/multiplayer/hostSession.ts`
- Test: `src/multiplayer/connect.test.ts`

**Interfaces:**
- Consumes: `Rules`, `GameAction`, `Timer` (Task 4); `ConnectSettings`, `ConnectView` (Task 3).
- Produces: `export const connectRules: Rules<ConnectSettings, ConnectRound, ConnectView>`. A round keeps the settings it started with. `turn` increases with every turn.

- [ ] **Step 1: Write the failing tests:**

| Test | Asserts |
|---|---|
| `needs a connected leader for every team` | A missing or offline leader → `canStart` false |
| `only leaders get the word` | Leaders have the word in `word`, `turn` and `gap`; the JSON for someone without a team, or with a team above the round's `teams`, lacks it |
| `turns go round` | With 2 teams: `begin` → team 1 → gap → team 2 → gap → team 1 |
| `no gap when it is 0` | `expire` goes straight to the next team |
| `only the active leader or the host can skip` | Another leader's skip changes nothing |
| `a late or repeated skip is ignored` | With gap 0, two skips for turn 1 leave team 2 active on turn 2 |
| `waking late moves one step` | `expire` 5 min late from team 1 → gap with its full time |
| `pause only works during a turn` | `togglePause` in `word` and `gap` changes nothing |
| `a replacement leader gets the word` | Remove a leader mid-round and let a newcomer pick the team: they get the word |
| `fewer teams frees leaders` | Going from 3 to 2 teams, then `nextRound`: the leader of team 3 has `team: null` and no word |

- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL, module missing.
- [ ] **Step 3:** Implement and connect it to the session. `canSwitch` for `pickTeam` is true only in the lobby.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: host Connect for several phones`.

---

### Task 6: Guest session

**Files:**
- Create: `src/multiplayer/guestSession.ts`
- Test: `src/multiplayer/guestSession.test.ts`

**Interfaces (produces):**

```ts
export type GuestStatus = 'connecting' | 'joined' | 'reconnecting' | 'lost' | 'ended' | RejectReason | NetError;
export interface GuestSession {
  subscribe(listener: () => void): () => void;
  getSnapshot(): { status: GuestStatus; view: View | null };
  seen(): void; pickTeam(team: number): void; skip(): void;
  retry(): void; leave(): void;
  close(): void; // on unmount: closes without giving up the place
}
export function savedName(roomId: string): string | null;
export function createGuestSession(options: { roomId: string; name: string; open: OpenGuest }): GuestSession;
```

- [ ] **Step 1: Write the failing tests:**

| Test | Asserts |
|---|---|
| `says hello with a remembered token` | Two sessions for one room send the same token; another room gets a different one |
| `works when storage is blocked` | `localStorage` throwing still joins |
| `reconnects with growing delays` | After a close: `reconnecting`, with attempts after 1, 2, 4, 8 and then every 8 s; `lost` after 60 s; `retry()` starts again |
| `keeps the last view while reconnecting` | `view` is unchanged |
| `does not reconnect when it is over` | No attempts after `ended`, any rejection or `leave()` |
| `an unknown room is not-found on the first join, but retried after having joined` | Both cases |
| `a view from another version` | Status `version` |

- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL, module missing.
- [ ] **Step 3:** Implement. Store `{ token, name }` in `localStorage` under `imposter.room.<roomId>`, keeping only the latest 5 rooms. Also reconnect immediately on `visibilitychange` to visible while `reconnecting`.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: join a room and reconnect`.

---

### Task 7: Hosting, joining and playing Imposter

**Files:**
- Create: `src/components/useWakeLock.ts`, `src/pages/multiplayer/Host.tsx`, `Join.tsx`, `Lobby.tsx`, `ImposterScreen.tsx`
- Modify: `src/App.tsx`, `src/pages/imposter/NewGame.tsx`, `src/components/ui.tsx`, `src/components/RoundTimer.tsx`, `src/i18n/en.json`, `src/i18n/fa.json`
- Test: `src/pages/multiplayer/multiplayer.test.tsx`

**Interfaces:**
- Consumes: `HostSession`, `GuestSession`, views, `joinUrl`.
- Produces:

```ts
export function useWakeLock(active: boolean): void;            // moved out of RoundTimer unchanged
// RoundTimer gains `silent?: boolean` (default false): no beeps
// TopBar gains `confirmLeave?: string`: asks with window.confirm before going back
export function ModePicker(props: { value: 'one' | 'own'; onChange(value: 'one' | 'own'): void }): ReactNode; // in ui.tsx
export type HostControls = Pick<HostSession, 'setSettings' | 'nextRound' | 'begin' | 'togglePause' | 'revealSpy' | 'removePlayer'>;
// Lobby, ImposterScreen and ConnectScreen take { view, actions, controls?: HostControls }; controls exist only on the host
export type PlayerActions = { seen(): void; pickTeam(team: number): void; skip(): void };
```

- [ ] **Step 1:** Add these texts to both language files:

| Key | English | Farsi |
|---|---|---|
| `playMode` | How are you playing? | چطور بازی می‌کنید؟ |
| `onePhone` | One shared phone | با یک گوشی مشترک |
| `ownPhones` | Everyone's own phone | هر نفر با گوشی خودش |
| `yourName` | Your name | نام شما |
| `openRoom` | Open the room | باز کردن اتاق |
| `join` | Join | پیوستن |
| `scanToJoin` | Scan to join | برای پیوستن اسکن کنید |
| `whoIsHere` | Who's here | حاضران |
| `you` | you | شما |
| `host` | host | میزبان |
| `offline` | offline | آفلاین |
| `remove` | Remove | حذف |
| `needPlayers` | At least 3 connected players are needed. | حداقل ۳ بازیکن متصل لازم است. |
| `waitingForHost` | Waiting for the host | در انتظار میزبان |
| `waitNextRound` | You'll join in the next round. | از دور بعدی وارد بازی می‌شوید. |
| `tapToHide` | Tap to hide | برای پنهان کردن لمس کنید |
| `haveLooked` | have looked | کارت خود را دیده‌اند |
| `startDiscussion` | Start the discussion | شروع گفتگو |
| `spyWas` | The spy was | جاسوس این بازیکن بود: |
| `nextRoundSettings` | Changes apply from the next round. | تغییرات از دور بعدی اعمال می‌شوند. |
| `leaveHost` | Leaving ends the game for everyone. Leave? | با خروج شما بازی برای همه تمام می‌شود. خارج می‌شوید؟ |
| `connecting` | Connecting… | در حال اتصال… |
| `reconnecting` | Connection lost. Reconnecting… | اتصال قطع شد. در حال اتصال دوباره… |
| `netService` | Couldn't connect. Check the internet and try again, or play on one shared phone. | اتصال برقرار نشد. اینترنت را بررسی و دوباره تلاش کنید، یا با یک گوشی مشترک بازی کنید. |
| `netNotFound` | This room isn't open any more. Scan the host's code again. | این اتاق دیگر باز نیست. کد میزبان را دوباره اسکن کنید. |
| `netUnsupported` | This browser can't connect to other phones. Try Safari or Chrome. | این مرورگر نمی‌تواند به گوشی‌های دیگر وصل شود. از سافاری یا کروم استفاده کنید. |
| `roomFull` | This room is full. | این اتاق پر است. |
| `removedByHost` | The host removed you from the room. | میزبان شما را از اتاق حذف کرد. |
| `roomEnded` | The host ended the game. | میزبان بازی را تمام کرد. |
| `wrongVersion` | The phones have different versions of the game. Reload the page on both. | نسخه بازی در گوشی‌ها یکسان نیست. صفحه را در هر دو گوشی دوباره بارگذاری کنید. |
| `tryAgain` | Try again | تلاش دوباره |

- [ ] **Step 2: Write the failing tests** (jsdom; host and guests linked by the fake transport):

| Test | Asserts |
|---|---|
| `both languages have the same keys` | Sorted keys of `en.json` equal those of `fa.json` |
| `one shared phone is preselected` | `aria-pressed` is true, and the number of players is visible |
| `own phones hides the number of players` | The stepper is gone and Start leads to the name form |
| `a full Imposter round on three phones` | Join, start, all look: one spy and two equal words, a timer on each phone, and Reveal Spy shows the name on each |
| `guests see no host controls` | No Next Round, Pause, Settings or Remove |
| `a newcomer waits` | Joining mid-round shows `waitNextRound` |
| `each failure has a message` | Every non-playing `GuestStatus` shows its text, with `tryAgain` for `lost` and `service` |
| `hiding the card` | Tapping toggles the word, and a new round hides it again |

- [ ] **Step 3:** Run `pnpm test`. Expected: the new tests FAIL and Task 2 tests PASS.
- [ ] **Step 4: Implement:**
  - Routes: `/imposter/host` renders `Host`. `/` renders `Join` when `?join=` is present, otherwise `Home`. Load both pages with `React.lazy`.
  - `Host` gets its settings from `location.state`, with the same defaults as today, and asks for a name before opening the room. The pool comes from `getWords` in the host's language.
  - Show the QR code with `QRCodeSVG` as black on white with a quiet zone in both looks, and the link below it. The host can reopen it during a game from Settings for latecomers.
  - Create and close sessions in effects that survive StrictMode's double mount. Read them with `useSyncExternalStore`.
  - Key each `RoundTimer` by `timer.key`; guests pass `silent`. Call `unlockAudio()` on the host's "Open the room" tap.
  - Keep the screen awake for as long as a room is open. The host gets a `beforeunload` prompt and `confirmLeave`.
  - The word card looks the same for spies and others, as in `Play.tsx`.
- [ ] **Step 5:** Run `pnpm test && pnpm lint && pnpm build`. Expected: all PASS, and PeerJS is in its own chunk in `dist/assets`.
- [ ] **Step 6:** Commit `feat: play Imposter on everyone's own phone`.

---

### Task 8: Playing Connect

**Files:**
- Create: `src/pages/multiplayer/ConnectScreen.tsx`
- Modify: `src/pages/connect/NewGame.tsx`, `src/pages/multiplayer/Host.tsx`, `Join.tsx`, `Lobby.tsx`, `src/App.tsx` (route `/connect/host`), both language files
- Test: `src/pages/multiplayer/multiplayer.test.tsx`

**Interfaces:** Consumes `ModePicker`, `HostControls`, `PlayerActions` (Task 7) and `ConnectView` (Task 3).

- [ ] **Step 1:** Add the texts:

| Key | English | Farsi |
|---|---|---|
| `pickTeam` | Which team do you lead? | سرگروه کدام تیم هستید؟ |
| `needLeaders` | Every team needs a connected leader. | هر تیم به یک سرگروه متصل نیاز دارد. |
| `yourTurn` | Your team's turn | نوبت تیم شماست |

- [ ] **Step 2: Write the failing tests:**

| Test | Asserts |
|---|---|
| `a Connect round on two phones` | Pick teams, start, both see the word, start turns: both show Team 1 and a timer; after the turn and the gap, Team 2 |
| `a taken team can't be picked` | Its button is disabled and shows the leader's name |
| `only the active leader sees Skip` | The host always sees it; the other guest doesn't |
| `the word is hidden once turns start` | A leader can tap to see it again |

- [ ] **Step 3:** Run `pnpm test`. Expected: the new tests FAIL.
- [ ] **Step 4:** Implement. The number of teams stays on the setup page in both modes. The gap uses a `silent` `RoundTimer`, as gaps make no sound today.
- [ ] **Step 5:** Run `pnpm test && pnpm lint && pnpm build`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: play Connect on leaders' own phones`.

---

### Task 9: Help, README and final check on phones

**Files:** Modify `src/pages/HowToPlay.tsx`, both language files, `README.md`

- [ ] **Step 1:** Below the steps of each game, add a section titled with `ownPhones` that lists the new array `ownPhonesSteps`:

| English | Farsi |
|---|---|
| On the setup page, choose "Everyone's own phone" and open the room. | در صفحه تنظیمات «هر نفر با گوشی خودش» را انتخاب و اتاق را باز کنید. |
| The others scan the code with their camera and enter a name. In Connect, only one leader per team joins. | بقیه کد را با دوربین اسکن و نام خود را وارد می‌کنند. در Connect فقط یک سرگروه از هر تیم وارد می‌شود. |
| Use the same WiFi, with internet access. Keep the game open on the host's phone. | همه به یک وای‌فای دارای اینترنت وصل شوید و بازی را روی گوشی میزبان باز نگه دارید. |

- [ ] **Step 2:** In the README, describe both ways of playing and `pnpm test`. State that own-phone play needs internet and uses the public PeerJS service and its relays, and that a phone can't join a host opened at `localhost`.
- [ ] **Step 3: Check on a real iPhone and Android phone**, in both languages and looks:
  - Play two full rounds of each game with each phone hosting once.
  - Mid-round, lock a guest's phone for 30 s, reload it, and rescan the code. The same card returns each time.
  - Lock the host's phone past the end of a turn. The game moves one step.
  - Scan the QR code from about 1 m away in both looks.
  - **In airplane mode, with the app already installed, play a full single-phone round of both games.**
- [ ] **Step 4:** Run `pnpm test && pnpm lint && pnpm build`. Expected: PASS. `git diff main -- src/pages/imposter/Play.tsx src/pages/connect/Play.tsx` is empty.
- [ ] **Step 5:** Commit `docs: explain playing on several phones`.
