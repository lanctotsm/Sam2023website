type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();
const PRUNE_EVERY = 32;
const PRUNE_AT = 256;
const MAX_BUCKETS = 10_000;
let callsSincePrune = 0;

function pruneBuckets(now: number, force: boolean): void {
  callsSincePrune += 1;
  if (!force && callsSincePrune < PRUNE_EVERY && buckets.size < PRUNE_AT) {
    return;
  }
  callsSincePrune = 0;

  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) {
      buckets.delete(key);
    }
  }

  if (buckets.size <= MAX_BUCKETS) {
    return;
  }

  const oldest = [...buckets.entries()].sort((left, right) => left[1].resetAt - right[1].resetAt);
  for (const [key] of oldest) {
    if (buckets.size <= MAX_BUCKETS) {
      break;
    }
    buckets.delete(key);
  }
}

/** Fixed-window counter. Returns false once `limit` requests have been seen in the window. */
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  pruneBuckets(now, false);
  const bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > MAX_BUCKETS) {
      pruneBuckets(now, true);
    }
    return true;
  }
  if (bucket.count >= limit) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export function rateLimitBucketCount(): number {
  return buckets.size;
}

export function resetRateLimits(): void {
  buckets.clear();
  callsSincePrune = 0;
}
