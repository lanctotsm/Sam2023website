export type PostStatus = "draft" | "published" | "archived";
export type PublishChoice = "draft" | "now" | "future" | "archived";

export type PublishResolution =
  | { ok: true; status: PostStatus; publishedAt: string | null }
  | { ok: false; error: string };

export function toDateTimeLocal(isoString?: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
}

export function fromDateTimeLocal(localString?: string | null): string | null {
  if (!localString) return null;
  const date = new Date(localString);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function isFutureTimestamp(isoString?: string | null, now: Date = new Date()): boolean {
  if (!isoString) return false;
  const publishedMs = Date.parse(isoString);
  if (Number.isNaN(publishedMs)) return false;
  return publishedMs > now.getTime();
}

export function isScheduledPost(
  status: string,
  publishedAt?: string | null,
  now: Date = new Date()
): boolean {
  return status === "published" && isFutureTimestamp(publishedAt, now);
}

export function isLivePost(
  status: string,
  publishedAt?: string | null,
  now: Date = new Date()
): boolean {
  if (status !== "published") return false;
  if (publishedAt == null || publishedAt === "") return true;
  const publishedMs = Date.parse(publishedAt);
  if (Number.isNaN(publishedMs)) return false;
  return publishedMs <= now.getTime();
}

export function inferPublishChoice(
  status: string,
  publishedAt?: string | null,
  now: Date = new Date()
): PublishChoice {
  if (status === "archived") return "archived";
  if (status === "draft") return "draft";
  if (isScheduledPost(status, publishedAt, now)) return "future";
  if (status === "published") return "now";
  return "draft";
}

export function defaultFutureDateTimeLocal(now: Date = new Date()): string {
  const nextMorning = new Date(now);
  nextMorning.setDate(nextMorning.getDate() + 1);
  nextMorning.setHours(9, 0, 0, 0);
  if (nextMorning.getTime() <= now.getTime()) {
    nextMorning.setTime(now.getTime() + 60 * 60 * 1000);
  }
  return toDateTimeLocal(nextMorning.toISOString());
}

export function formatLocalDateTime(localString: string): string {
  const date = new Date(localString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function formatIsoDateTime(isoString?: string | null): string {
  if (!isoString) return "";
  return formatLocalDateTime(toDateTimeLocal(isoString));
}

export function localTimeZoneLabel(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" }).formatToParts(now);
  const zone = parts.find((part) => part.type === "timeZoneName")?.value;
  const iana = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (zone && iana && zone !== iana) return `${zone} (${iana})`;
  return zone || iana || "your local time";
}

export function resolvePublishFields(input: {
  choice: PublishChoice;
  scheduledLocal: string;
  existingStatus?: string | null;
  existingPublishedAt?: string | null;
  now?: Date;
}): PublishResolution {
  const now = input.now ?? new Date();
  const existingPublishedAt = input.existingPublishedAt ?? null;

  if (input.choice === "draft") {
    return { ok: true, status: "draft", publishedAt: existingPublishedAt };
  }

  if (input.choice === "archived") {
    return { ok: true, status: "archived", publishedAt: existingPublishedAt };
  }

  if (input.choice === "now") {
    const alreadyLive = isLivePost(input.existingStatus || "", existingPublishedAt, now);
    return {
      ok: true,
      status: "published",
      publishedAt: alreadyLive ? existingPublishedAt : now.toISOString()
    };
  }

  if (!input.scheduledLocal) {
    return { ok: false, error: "Pick a date and time for this post to go live." };
  }

  const scheduledIso = fromDateTimeLocal(input.scheduledLocal);
  if (!scheduledIso) {
    return { ok: false, error: "Enter a valid go-live date and time." };
  }

  if (!isFutureTimestamp(scheduledIso, now)) {
    return { ok: false, error: "Choose a future date and time, or pick Post now." };
  }

  return { ok: true, status: "published", publishedAt: scheduledIso };
}

export function publishActionLabel(
  choice: PublishChoice,
  options: { editing: boolean; currentlyLive: boolean; currentlyScheduled: boolean }
): string {
  if (choice === "draft") return options.editing ? "Update draft" : "Save draft";
  if (choice === "archived") return options.editing ? "Update archived post" : "Archive post";
  if (choice === "future") {
    return options.currentlyScheduled ? "Update schedule" : "Schedule post";
  }
  if (options.currentlyLive) return "Update post";
  return "Post now";
}

export function publishSuccessMessage(
  choice: PublishChoice,
  publishedAt: string | null
): string {
  if (choice === "draft") return "Draft saved.";
  if (choice === "archived") return "Post archived.";
  if (choice === "future") {
    const when = formatIsoDateTime(publishedAt);
    return when ? `Post scheduled for ${when}.` : "Post scheduled.";
  }
  return "Post is live.";
}

export function publishSummary(input: {
  choice: PublishChoice;
  scheduledLocal: string;
  currentlyLive: boolean;
  existingPublishedAt?: string | null;
}): string {
  if (input.choice === "draft") {
    return "This post stays private until you publish it.";
  }
  if (input.choice === "archived") {
    return "This post stays hidden from the public site.";
  }
  if (input.choice === "now") {
    if (input.currentlyLive) {
      const when = formatIsoDateTime(input.existingPublishedAt);
      return when
        ? `This post is live. It went live on ${when}.`
        : "This post is live. Saving keeps it published.";
    }
    return "This post goes live immediately when you save.";
  }

  const when = formatLocalDateTime(input.scheduledLocal);
  if (!when) {
    return "Pick a future date and time. The post stays hidden until then.";
  }
  return `This post stays hidden until ${when}.`;
}
