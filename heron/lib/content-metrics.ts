/** Longest reading time one report may add. The page reports about once a minute. */
export const MAX_READ_SECONDS_PER_REPORT = 90;

export type PostMetrics = { views: number; readSeconds: number };
export type ViewMetrics = { views: number };

/** Keyed by row id. Content nobody has opened yet has no entry. */
export type ContentMetrics = {
  posts: Record<number, PostMetrics>;
  albums: Record<number, ViewMetrics>;
  images: Record<number, ViewMetrics>;
};

export type ContentMetricTotals = {
  postViews: number;
  postReadSeconds: number;
  albumViews: number;
  imageViews: number;
};

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

export function formatViews(views: number): string {
  return `${formatCount(views)} ${views === 1 ? "view" : "views"}`;
}

export function formatMinutesRead(readSeconds: number): string {
  if (readSeconds > 0 && readSeconds < 60) {
    return "<1 minute read";
  }
  const minutes = Math.round(readSeconds / 60);
  return `${formatCount(minutes)} ${minutes === 1 ? "minute" : "minutes"} read`;
}
