# Playing with everyone's own phone: design

Status: approach and behaviour approved 2026-12-24. Items marked *(my call)* were filled in while writing.

## Why

Today one phone is passed around. We want each player (in Connect, one leader per team) to use their own phone, joining by scanning one QR code, with all phones staying in sync and no backend of our own.

## Goals

- One scan to join, no app install or account.
- Both games work this way, in English and Farsi and in both looks.
- **The current way of playing, on one shared phone, keeps working exactly as it does now, including offline. It stays the default.**

## Non-goals

- Playing without internet on several phones. Joining needs internet.
- Remote play, chat, voting, scoring, or moving the game to another phone if the host leaves.

## This would be a failure if

- A phone receives a secret its player shouldn't have, even if it isn't shown.
- Single-phone play changes, or needs a network.
- A locked phone or a reload costs a player their place.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A. Free public matchmaker (chosen)** | One scan. Depends on internet and a free service with no uptime guarantee. |
| B. Two-way QR codes | No outside service, but the host must scan every player's phone too. |
| C. Everything derived from the QR code | No connection to break, but no lobby, shared timer or automatic next round. |

A was chosen because scanning opens the website, so a new player needs internet at that moment anyway.

## How it connects

- The library is PeerJS with its default public service. The service introduces the phones, then data goes phone to phone, encrypted.
- PeerJS's default settings include free relay servers. We keep them, so that WiFi which blocks phone-to-phone traffic may still work. In that case encrypted game data passes through the relay. *(my call)*
- The host's phone runs the game. Other phones send requests and receive only what their player may see.
- The QR code holds `<site>/?join=<room id>`. A query on the home page works on any static hosting, including after a reload. *(my call)*

## Behaviour

**Setup.** Each game's setup page asks "How are you playing?": *One shared phone* (default) or *Everyone's own phone*. The second hides the number of players in Imposter, since that comes from who joins.

**Lobby.** The host enters a name, then sees the QR code, the link, and who has joined. Players enter a name and join. The host can remove a player.

- Names are trimmed and limited to 20 characters. A repeated name gets a number, e.g. "Sara 2". *(my call)*
- A room holds up to 20 people. *(my call)*

**Imposter.**
- The host plays too. At least 3 connected players are needed to start.
- Each player taps to see their card and can hide it and look again. The spy's phone never receives the word.
- The discussion timer starts once every dealt player has looked. The host can start it sooner, so a missing player can't block the game. *(my call)*
- The host can reveal the spy, which shows the spy's name on every phone.

**Connect.**
- Each leader picks a free team, and the host may lead one too. A round needs a connected leader for every team.
- Leaders see the word, the host starts the turns, then every phone shows the active team, the timer and the gap. Leaders can look at the word again during the round.
- The active leader or the host can skip the turn. Skip is ignored in the first second of a turn, except the round's first, so a double tap can't cost the next team its turn.
- In the lobby, tapping your own team again gives it up. The host can also do this during a game, from Settings.
- Someone without a team never receives the word.

**Host controls.** Only the host can change settings, pause, reveal the spy, start the turns or discussion, and start the next round. Changed settings apply from the next round. *(my call)*

**Language.** Words are in the host's language. Everything else follows each player's own.

**Sound.** Only the host's phone beeps, so that phones don't beep over each other. *(my call)*

**Dropouts.**
- A phone that locks, reloads or rescans gets its place and card back.
- People who are offline, or who join during a round, are not dealt into it. They wait for the next round.
- If a leader's phone is gone for good, the host removes them and someone else can take the team.
- Phones stay awake while in a room. If the host's phone was asleep when a turn ended, the game moves on one step when it wakes.
- Going back or leaving on the host's phone ends the room, and asks first in the app's own dialog.
- Reloading the host's page reopens the same room and round, and guests reconnect by themselves. So there is no browser warning, which can't be styled. The game is kept in the tab's own storage, so closing the tab ends it without asking.

**Problems a player can see.** Each has a plain message: can't reach the matchmaker, room not found, room full, removed by the host, game ended, connection lost (retrying), and different app versions (reload the page).

## Known limits

- Someone who opened the site before this release may see the old home page on their first scan, because the app is cached. Reloading fixes it.
- The free service can be down or busy. One shared phone always remains available.

## Connection test

- Real phones, on the deployed site: Android and iOS connected, and messages arrived in both directions. Locking a phone was not reported on, so it stays in the final check.
- Three separate desktop browsers through the public service: joined in under 1 s, and a vanished phone was noticed after about 16 s.

## Left to the builder

Component layout and styling within the existing design system.
