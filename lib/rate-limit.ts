/*
  A small fixed-window counter kept in this server's memory. It only slows
  down one server instance, so it is a first brake, not the protection:
  WordPress's own lockout (SWC_Auth) is shared and is the one that counts.
*/

const windows = new Map<string, { count: number; resetAt: number }>();

/** Counts one attempt for `key`; false once there have been more than `limit` in the window. */
export function hit(key: string, limit: number, windowMs: number, now: number = Date.now()): boolean {
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    if (windows.size > 10_000) {
      for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
    }
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}
