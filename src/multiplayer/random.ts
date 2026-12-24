const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** crypto.randomUUID is missing on plain-http pages, such as a dev server opened from a phone. */
export function randomId(length = 16) {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), n => chars[n % chars.length]).join('');
}
