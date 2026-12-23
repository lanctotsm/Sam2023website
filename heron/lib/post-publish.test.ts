import { describe, expect, it } from "vitest";
import {
  defaultFutureDateTimeLocal,
  fromDateTimeLocal,
  inferPublishChoice,
  isLivePost,
  isScheduledPost,
  publishActionLabel,
  publishSuccessMessage,
  publishSummary,
  resolvePublishFields,
  toDateTimeLocal
} from "./post-publish";

const now = new Date("2026-12-22T18:00:00.000Z");

describe("toDateTimeLocal / fromDateTimeLocal", () => {
  it("round-trips an ISO timestamp at minute precision", () => {
    const iso = "2026-12-23T14:30:00.000Z";
    const local = toDateTimeLocal(iso);
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromDateTimeLocal(local)).toBe(iso);
  });

  it("returns empty or null for missing values", () => {
    expect(toDateTimeLocal(null)).toBe("");
    expect(toDateTimeLocal("not-a-date")).toBe("");
    expect(fromDateTimeLocal("")).toBeNull();
    expect(fromDateTimeLocal("not-a-date")).toBeNull();
  });
});

describe("inferPublishChoice", () => {
  it("maps drafts, archives, live posts, and scheduled posts", () => {
    expect(inferPublishChoice("draft", null, now)).toBe("draft");
    expect(inferPublishChoice("archived", "2026-12-01T00:00:00.000Z", now)).toBe("archived");
    expect(inferPublishChoice("published", null, now)).toBe("now");
    expect(inferPublishChoice("published", "2026-12-01T00:00:00.000Z", now)).toBe("now");
    expect(inferPublishChoice("published", "2026-12-23T14:30:00.000Z", now)).toBe("future");
  });
});

describe("isScheduledPost / isLivePost", () => {
  it("treats a future published_at as scheduled and hidden", () => {
    expect(isScheduledPost("published", "2026-12-23T14:30:00.000Z", now)).toBe(true);
    expect(isLivePost("published", "2026-12-23T14:30:00.000Z", now)).toBe(false);
  });

  it("treats a published post with no date as live", () => {
    expect(isLivePost("published", null, now)).toBe(true);
    expect(isScheduledPost("published", null, now)).toBe(false);
  });
});

describe("resolvePublishFields", () => {
  it("saves a draft without changing an existing publish date", () => {
    expect(
      resolvePublishFields({
        choice: "draft",
        scheduledLocal: "",
        existingStatus: "published",
        existingPublishedAt: "2026-12-01T00:00:00.000Z",
        now
      })
    ).toEqual({
      ok: true,
      status: "draft",
      publishedAt: "2026-12-01T00:00:00.000Z"
    });
  });

  it("posts now by stamping the current time for a new or unpublished post", () => {
    expect(
      resolvePublishFields({
        choice: "now",
        scheduledLocal: "",
        existingStatus: "draft",
        existingPublishedAt: null,
        now
      })
    ).toEqual({
      ok: true,
      status: "published",
      publishedAt: now.toISOString()
    });
  });

  it("keeps the original publish date when updating a live post", () => {
    expect(
      resolvePublishFields({
        choice: "now",
        scheduledLocal: "",
        existingStatus: "published",
        existingPublishedAt: "2026-12-01T00:00:00.000Z",
        now
      })
    ).toEqual({
      ok: true,
      status: "published",
      publishedAt: "2026-12-01T00:00:00.000Z"
    });
  });

  it("publishes a scheduled post immediately when switching to Post now", () => {
    expect(
      resolvePublishFields({
        choice: "now",
        scheduledLocal: toDateTimeLocal("2026-12-23T14:30:00.000Z"),
        existingStatus: "published",
        existingPublishedAt: "2026-12-23T14:30:00.000Z",
        now
      })
    ).toEqual({
      ok: true,
      status: "published",
      publishedAt: now.toISOString()
    });
  });

  it("requires a future date when posting in the future", () => {
    expect(
      resolvePublishFields({
        choice: "future",
        scheduledLocal: "",
        now
      })
    ).toEqual({
      ok: false,
      error: "Pick a date and time for this post to go live."
    });

    const pastLocal = toDateTimeLocal("2026-12-01T00:00:00.000Z");
    expect(
      resolvePublishFields({
        choice: "future",
        scheduledLocal: pastLocal,
        now
      })
    ).toEqual({
      ok: false,
      error: "Choose a future date and time, or pick Post now."
    });
  });

  it("schedules a published post for a future local time", () => {
    const futureIso = "2026-12-23T14:30:00.000Z";
    expect(
      resolvePublishFields({
        choice: "future",
        scheduledLocal: toDateTimeLocal(futureIso),
        existingStatus: "draft",
        existingPublishedAt: null,
        now
      })
    ).toEqual({
      ok: true,
      status: "published",
      publishedAt: futureIso
    });
  });
});

describe("defaultFutureDateTimeLocal", () => {
  it("returns a local datetime later than now", () => {
    const local = defaultFutureDateTimeLocal(now);
    const iso = fromDateTimeLocal(local);
    expect(iso).toBeTruthy();
    expect(Date.parse(iso!)).toBeGreaterThan(now.getTime());
  });
});

describe("publish labels and summaries", () => {
  it("uses Post now and Schedule post for new publishing actions", () => {
    expect(
      publishActionLabel("now", { editing: false, currentlyLive: false, currentlyScheduled: false })
    ).toBe("Post now");
    expect(
      publishActionLabel("future", { editing: false, currentlyLive: false, currentlyScheduled: false })
    ).toBe("Schedule post");
    expect(
      publishActionLabel("now", { editing: true, currentlyLive: true, currentlyScheduled: false })
    ).toBe("Update post");
  });

  it("explains when a scheduled post will go live", () => {
    const local = toDateTimeLocal("2026-12-23T14:30:00.000Z");
    expect(
      publishSummary({
        choice: "future",
        scheduledLocal: local,
        currentlyLive: false
      })
    ).toMatch(/^This post stays hidden until /);
    expect(publishSuccessMessage("future", "2026-12-23T14:30:00.000Z")).toMatch(
      /^Post scheduled for /
    );
  });
});
