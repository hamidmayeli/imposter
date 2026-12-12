// One AudioContext for the whole app: browsers limit how many a page may create.
let audioContext: AudioContext | null = null;

function getContext() {
  try {
    const win = window as Window & { webkitAudioContext?: typeof AudioContext };
    const Ctor = window.AudioContext || win.webkitAudioContext;
    if (!Ctor) return null;
    audioContext ??= new Ctor();
    if (audioContext.state === 'suspended') void audioContext.resume();
    return audioContext;
  } catch {
    return null;
  }
}

/** Call from a tap, so that browsers allow the timer to make sounds later. */
export function unlockAudio() {
  getContext();
}

export function playBeep(freq: number, duration = 0.12, type: OscillatorType = 'sine', volume = 0.4) {
  const ctx = getContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}

export function playDoubleBeep() {
  playBeep(880, 0.1);
  setTimeout(() => playBeep(660, 0.12), 160);
}

/** A rising glide for the end of the countdown. */
export function playFinalBeep() {
  const ctx = getContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, ctx.currentTime);
  osc.frequency.linearRampToValueAtTime(1040, ctx.currentTime + 0.9);
  gain.gain.setValueAtTime(0.5, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.0);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 1.05);
}
