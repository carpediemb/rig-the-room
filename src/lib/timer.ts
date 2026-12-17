import { useEffect, useState } from 'react';

/**
 * Synchronized countdown hook using server clock offset so TV and all phones
 * show matching remaining seconds even if device clocks differ.
 */
export function useRemainingSeconds(
  phaseEndsAt: number | null,
  serverNow: number,
  paused: boolean,
  remainingMsWhenPaused: number | null
): number | null {
  const [offsetMs, setOffsetMs] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setOffsetMs(serverNow - Date.now());
    setNow(Date.now());
  }, [serverNow]);

  useEffect(() => {
    if (paused || phaseEndsAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [paused, phaseEndsAt]);

  if (paused) {
    return remainingMsWhenPaused !== null ? Math.max(0, Math.ceil(remainingMsWhenPaused / 1000)) : null;
  }
  if (phaseEndsAt === null) return null;

  const estimatedServerNow = now + offsetMs;
  return Math.max(0, Math.ceil((phaseEndsAt - estimatedServerNow) / 1000));
}
