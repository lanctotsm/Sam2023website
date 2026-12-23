"use client";

import { Archive, CalendarClock, FilePenLine, Send } from "lucide-react";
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
  type PublishChoice
} from "@/lib/post-publish";

type PostPublishControlsProps = {
  choice: PublishChoice;
  scheduledLocal: string;
  currentlyLive: boolean;
  existingPublishedAt?: string | null;
  disabled?: boolean;
  onChoiceChange: (choice: PublishChoice) => void;
  onScheduledLocalChange: (value: string) => void;
};

const OPTIONS: {
  value: PublishChoice;
  title: string;
  description: string;
  icon: typeof Send;
}[] = [
  {
    value: "draft",
    title: "Save as draft",
    description: "Keep this post private while you keep writing.",
    icon: FilePenLine
  },
  {
    value: "now",
    title: "Post now",
    description: "Publish immediately so visitors can read it.",
    icon: Send
  },
  {
    value: "future",
    title: "Post in the future",
    description: "Hide it until the date and time you choose.",
    icon: CalendarClock
  },
  {
    value: "archived",
    title: "Archive",
    description: "Take it off the public site without deleting it.",
    icon: Archive
  }
];

export default function PostPublishControls({
  choice,
  scheduledLocal,
  currentlyLive,
  existingPublishedAt,
  disabled = false,
  onChoiceChange,
  onScheduledLocalChange
}: PostPublishControlsProps) {
  const summary = publishSummary({
    choice,
    scheduledLocal,
    currentlyLive,
    existingPublishedAt
  });
  const minLocal = toDateTimeLocal(new Date().toISOString());
  const scheduledPreview = formatLocalDateTime(scheduledLocal);

  const handleChoiceChange = (nextChoice: PublishChoice) => {
    onChoiceChange(nextChoice);
    if (nextChoice !== "future") return;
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
          const selected = choice === option.value;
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
                name="publish-choice"
                value={option.value}
                checked={selected}
                disabled={disabled}
                onChange={() => handleChoiceChange(option.value)}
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

      {choice === "future" && (
        <div className="mt-4 rounded-lg border border-desert-tan-dark bg-white p-3 dark:border-dark-muted dark:bg-dark-bg">
          <label htmlFor="post-go-live-at" className={labelClass}>
            Go-live date and time
          </label>
          <input
            id="post-go-live-at"
            type="datetime-local"
            className={`${inputClass} mt-1`}
            value={scheduledLocal}
            min={minLocal}
            disabled={disabled}
            onChange={(event) => onScheduledLocalChange(event.target.value)}
          />
          <p className="mt-1 text-xs text-olive dark:text-dark-muted">
            Uses your local time: {localTimeZoneLabel()}.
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
