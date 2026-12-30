import "server-only";

const WINDOW_MS = 60_000;
const PER_VISITOR = 8;
const EVERYONE = 60;
const hits = new Map<string, number[]>();

/** Sliding one-minute window. Returns seconds to wait, or 0 if allowed. */
export function takeSlot(visitor: string, now = Date.now()): number {
  for (const [key, times] of hits) {
    const recent = times.filter((t) => now - t < WINDOW_MS);
    if (recent.length) hits.set(key, recent);
    else hits.delete(key);
  }
  const mine = hits.get(visitor) ?? [];
  const all = hits.get("*") ?? [];
  const full = mine.length >= PER_VISITOR ? mine : all.length >= EVERYONE ? all : null;
  if (full) return Math.ceil((full[0] + WINDOW_MS - now) / 1000);
  hits.set(visitor, [...mine, now]);
  hits.set("*", [...all, now]);
  return 0;
}
