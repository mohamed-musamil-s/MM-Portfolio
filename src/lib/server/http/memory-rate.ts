import "server-only";

/*
 * A fixed-window request limit kept in server memory, for cheap public reads (downloads).
 * Per instance only: good against one client hammering an endpoint, not a shared quota.
 * Writes that must hold across instances use MongoDB (auth, contact, chat bot).
 */

type Window = { count: number; resetAt: number };

/** Most clients tracked at once; the oldest windows are dropped beyond this. */
const MAX_KEYS = 5000;

export type RateResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export const createMemoryRate = ({ max, windowMs }: { max: number; windowMs: number }) => {
  const windows = new Map<string, Window>();

  const prune = (now: number) => {
    for (const [key, window] of windows) {
      if (window.resetAt <= now) windows.delete(key);
    }
    while (windows.size >= MAX_KEYS) {
      const oldest = windows.keys().next().value;
      if (oldest === undefined) break;
      windows.delete(oldest);
    }
  };

  /** Counts one request for `key`; refuses once `max` is reached within the window. */
  return (key: string): RateResult => {
    const now = Date.now();
    const current = windows.get(key);
    if (!current || current.resetAt <= now) {
      if (windows.size >= MAX_KEYS) prune(now);
      windows.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true };
    }
    if (current.count >= max) {
      return { allowed: false, retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000) };
    }
    current.count += 1;
    return { allowed: true };
  };
};
