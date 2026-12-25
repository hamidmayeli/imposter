export const CODE_LENGTH = 6;

/** Only digits, as every keyboard has them. */
export function newRoomCode() {
  const [random] = crypto.getRandomValues(new Uint32Array(1));
  return String(100_000 + (random % 900_000));
}

/** Reads what someone typed, also with Farsi or Arabic digits. The result may still be too short. */
export function parseRoomCode(text: string) {
  return text
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '')
    .slice(0, CODE_LENGTH);
}
