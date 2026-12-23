"use client";

import { CalendarClock, Send } from "lucide-react";
import {
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";
import {
  defaultFutureDateTimeLocal,
  formatLocalDateTime,
  localTimeZoneLabel,
  publishSummary,
  toDateTimeLocal,
  type PublishTiming
} from "@/lib/post-publish";

type PostPublishControlsProps = {
  timing: PublishTiming;
  scheduledLocal: string;
  currentlyLive: boolean;
  existingPublishedAt?: string | null;
  disabled?: boolean;
  onTimingChange: (timing: PublishTiming) => void;
  onScheduledLocalChange: (value: string) => void;
};

const OPTIONS: {
  value: PublishTiming;
  title: string;
  description: string;
  icon: typeof Send;
}[] = [
  {
    value: "now",
    title: "Post now",
    description: "Publish immediately so visitors can read it.",
    icon: Send
  },
  {
    value: "future",
    title: "Schedule in future",
    description: "Hide it until the date and time you choose.",
    icon: CalendarClock
  }
];

export default function PostPublishControls({
  timing,
  scheduledLocal,
  currentlyLive,
  existingPublishedAt,
  disabled = false,
  onTimingChange,
  onScheduledLocalChange
}: PostPublishControlsProps) {
  const summary = publishSummary({
    choice: timing,
    scheduledLocal,
    currentlyLive,
    existingPublishedAt
  });
  const minLocal = toDateTimeLocal(new Date().toISOString());
  const scheduledPreview = formatLocalDateTime(scheduledLocal);

  const handleTimingChange = (nextTiming: PublishTiming) => {
    onTimingChange(nextTiming);
    if (nextTiming !== "future") return;
    if (scheduledLocal) return;
    onScheduledLocalChange(defaultFutureDateTimeLocal());
  };

  return (
    <fieldset className="mt-2 rounded-xl border border-desert-tan-dark p-4 dark:border-dark-muted">
      <legend className="px-1 text-sm font-semibold text-chestnut-dark dark:text-dark-text">
        When should this post go live?
      </legend>
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        {OPTIONS.map((option) => {
          const selected = timing === option.value;
          const Icon = option.icon;
          return (
            <label
              key={option.value}
              className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${
                selected
                  ? "border-chestnut bg-desert-tan/50 dark:border-caramel dark:bg-dark-bg"
                  : "border-desert-tan-dark bg-white hover:border-caramel dark:border-dark-muted dark:bg-dark-bg"
              }`}
            >
              <input
                type="radio"
                name="publish-timing"
                value={option.value}
                checked={selected}
                disabled={disabled}
                onChange={() => handleTimingChange(option.value)}
                className="mt-1"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-medium text-chestnut dark:text-dark-text">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  {option.title}
                </span>
                <span className="mt-1 block text-sm text-olive dark:text-dark-muted">
                  {option.value === "now" && currentlyLive
                    ? "Keep this post live. Visitors can keep reading it."
                    : option.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {timing === "future" && (
        <div className="mt-4 rounded-lg border border-desert-tan-dark bg-white p-3 dark:border-dark-muted dark:bg-dark-bg">
          <label htmlFor="post-go-live-at" className={labelClass}>
            Go-live date and time <span className="text-copper">*</span>
            <span className="sr-only"> (required)</span>
          </label>
          <input
            id="post-go-live-at"
            type="datetime-local"
            className={`${inputClass} mt-1`}
            value={scheduledLocal}
            min={minLocal}
            required
            aria-required="true"
            disabled={disabled}
            onChange={(event) => onScheduledLocalChange(event.target.value)}
          />
          <p className="mt-1 text-xs text-olive dark:text-dark-muted">
            Required to schedule. Uses your local time: {localTimeZoneLabel()}.
            {scheduledPreview ? ` Goes live ${scheduledPreview}.` : ""}
          </p>
        </div>
      )}

      <p className="mt-3 text-sm text-chestnut-dark dark:text-dark-text" aria-live="polite">
        {summary}
      </p>
    </fieldset>
  );
}
