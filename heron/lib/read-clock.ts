/** Reading rarely goes this long without a scroll, tap, or key press. */
export const READ_IDLE_MS = 60_000;
/** A longer gap between ticks means the device slept or the timer was throttled. */
export const READ_MAX_TICK_MS = 2_000;

export type ReadClock = {
  /** Marks the reader as present. */
  activity: (now: number) => void;
  /** Adds the time since the last tick if the page was visible and in use. */
  tick: (now: number, visible: boolean) => void;
  pendingSeconds: () => number;
  /** Returns the unreported whole seconds and keeps the remainder. */
  take: () => number;
};

export function createReadClock(startedAt: number): ReadClock {
  let lastTickAt = startedAt;
  let lastActivityAt = startedAt;
  let pendingMs = 0;

  const pendingSeconds = () => Math.floor(pendingMs / 1000);

  return {
    activity(now) {
      lastActivityAt = now;
    },
    tick(now, visible) {
      const elapsed = Math.max(0, now - lastTickAt);
      lastTickAt = now;
      if (visible && now - lastActivityAt <= READ_IDLE_MS) {
        pendingMs += Math.min(elapsed, READ_MAX_TICK_MS);
      }
    },
    pendingSeconds,
    take() {
      const seconds = pendingSeconds();
      pendingMs -= seconds * 1000;
      return seconds;
    }
  };
}
