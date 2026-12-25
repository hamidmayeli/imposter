import { useEffect, useRef, useState } from 'react';
import { useNum } from '../i18n/format';
import { useWakeLock } from './useWakeLock';
import { playBeep, playDoubleBeep, playFinalBeep } from './sounds';

interface RoundTimerProps {
  durationMinutes: number; // read on mount; change the `key` to restart
  onExpire?: () => void;   // called once when the timer hits zero
  paused?: boolean;
  silent?: boolean;
}

export default function RoundTimer({ durationMinutes, onExpire, paused = false, silent = false }: RoundTimerProps) {
  const [initialMs] = useState(() => Math.round(durationMinutes * 60_000));
  const [secondsLeft, setSecondsLeft] = useState(() => Math.ceil(initialMs / 1000));
  const msLeftRef = useRef(initialMs);
  const announcedRef = useRef(secondsLeft);
  const running = !paused && secondsLeft > 0;
  const num = useNum();

  // Count down against the clock: background tabs and locked phones slow down timers
  useEffect(() => {
    if (!running) return;
    const end = Date.now() + msLeftRef.current;
    const update = () => {
      msLeftRef.current = Math.max(0, end - Date.now());
      setSecondsLeft(Math.ceil(msLeftRef.current / 1000));
    };
    const id = setInterval(update, 200);
    return () => {
      clearInterval(id);
      msLeftRef.current = Math.max(0, end - Date.now());
    };
  }, [running]);

  // Sounds, once per second reached (not at the full duration)
  useEffect(() => {
    if (announcedRef.current === secondsLeft) return;
    announcedRef.current = secondsLeft;

    if (secondsLeft === 0) {
      if (!silent) playFinalBeep();
      onExpire?.();
    } else if (silent) {
      return;
    } else if (secondsLeft <= 10) {
      playBeep(secondsLeft === 1 ? 1000 : 900, secondsLeft === 1 ? 0.25 : 0.12, 'square', 0.5);
    } else if (secondsLeft === 30) {
      playDoubleBeep();
    } else if (secondsLeft % 60 === 0) {
      playBeep(820);
    }
  }, [secondsLeft, onExpire, silent]);

  useWakeLock(running);

  return <div>{num(Math.floor(secondsLeft / 60))}:{num(secondsLeft % 60, 2)}</div>;
}
