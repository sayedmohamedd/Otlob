'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** How often the alarm repeats while a ticket is still late (design 3.6). */
export const ALARM_INTERVAL_MS = 30_000;
const TONE_HZ = 880;

export type AlarmStatus = 'blocked' | 'armed' | 'muted';

/**
 * The late-ticket alarm.
 *
 * A late ticket on a screen nobody is watching is a silent failure, so this is
 * the piece that makes it loud: a three-beep tone the moment a ticket crosses
 * the late threshold and every 30 seconds after, until it is bumped.
 *
 * Browsers will not start audio without a gesture, so the tone stays `blocked`
 * until someone taps "شغّل الصوت" on the screen. That is stated on the screen
 * rather than hidden, because a kitchen that thinks the alarm is armed and is
 * wrong is worse off than one that knows it is not.
 */
export function useLateAlarm(hasLate: boolean): {
  status: AlarmStatus;
  muted: boolean;
  alarms: number;
  enable: () => void;
  toggleMute: () => void;
} {
  const contextRef = useRef<AudioContext | null>(null);
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const [alarms, setAlarms] = useState(0);

  const enable = useCallback(() => {
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const context = contextRef.current ?? new Ctor();
    contextRef.current = context;
    void context.resume().then(() => setReady(context.state === 'running'));
  }, []);

  const play = useCallback(() => {
    const context = contextRef.current;
    if (!context || context.state !== 'running') return;
    const start = context.currentTime;
    for (const offset of [0, 0.2, 0.4] as const) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'square';
      oscillator.frequency.value = TONE_HZ;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.3, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.16);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.18);
    }
    setAlarms((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!hasLate || muted || !ready) return;
    play();
    const timer = setInterval(play, ALARM_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [hasLate, muted, ready, play]);

  return {
    status: muted ? 'muted' : ready ? 'armed' : 'blocked',
    muted,
    alarms,
    enable,
    toggleMute: () => setMuted((current) => !current),
  };
}
