import type { SavedRoom } from '../../multiplayer/hostSession';
import { PROTOCOL } from '../../multiplayer/protocol';

// Lasts as long as the tab, so it survives a reload
const KEY = 'imposter.hosting';

/** `visit` is the history entry of the host's page: it stays the same on reload, but not for a new game. */
export function loadRoom(visit: string): SavedRoom | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { v: number; visit: string; room: SavedRoom } | null;
    return saved?.v === PROTOCOL && saved.visit === visit ? saved.room : null;
  } catch {
    return null;
  }
}

export function saveRoom(visit: string, room: SavedRoom | null) {
  try {
    if (room) sessionStorage.setItem(KEY, JSON.stringify({ v: PROTOCOL, visit, room }));
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage can be blocked; then a reload ends the game
  }
}
