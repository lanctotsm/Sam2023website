"use client";

import {
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";
import {
  defaultFutureDateTimeLocal,
  formatLocalDateTime,
  localTimeZoneLabel,
  toDateTimeLocal,
  type PublishTiming
} from "@/lib/post-publish";

type PostPublishControlsProps = {
  timing: PublishTiming;
  scheduledLocal: string;
  disabled?: boolean;
  onTimingChange: (timing: PublishTiming) => void;
  onScheduledLocalChange: (value: string) => void;
};

const OPTIONS: {
  value: PublishTiming;
  title: string;
  explainer: string;
}[] = [
  {
    value: "now",
    title: "Post Now",
    explainer: "Publish immediately so visitors can read it."
  },
  {
    value: "future",
    title: "Schedule",
    explainer: "Hide this post until the date and time you choose."
  }
];

export default function PostPublishControls({
  timing,
  scheduledLocal,
  disabled = false,
  onTimingChange,
  onScheduledLocalChange
}: PostPublishControlsProps) {
  const minLocal = toDateTimeLocal(new Date().toISOString());
  const scheduledPreview = formatLocalDateTime(scheduledLocal);

  const handleTimingChange = (nextTiming: PublishTiming) => {
    onTimingChange(nextTiming);
    if (nextTiming !== "future") return;
    if (scheduledLocal) return;
    onScheduledLocalChange(defaultFutureDateTimeLocal());
  };

  return (
    <fieldset className="mt-2">
      <legend className="sr-only">Publish timing</legend>
      <div className="flex items-center justify-between gap-3" role="radiogroup" aria-label="Publish timing">
        {OPTIONS.map((option) => {
          const selected = timing === option.value;
          const tooltipId = `publish-timing-${option.value}-explainer`;
          return (
            <span key={option.value} className="group relative">
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                aria-describedby={tooltipId}
                disabled={disabled}
                onClick={() => handleTimingChange(option.value)}
                className={`rounded-lg border px-4 py-2.5 text-sm font-medium transition disabled:opacity-60 ${
                  selected
                    ? "border-chestnut bg-chestnut text-desert-tan dark:text-dark-text"
                    : "border-chestnut bg-transparent text-chestnut hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
                }`}
              >
                {option.title}
              </button>
              <span
                id={tooltipId}
                role="tooltip"
                className={`pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-[min(16rem,calc(100vw-2rem))] rounded-lg bg-chestnut px-3 py-2 text-xs text-desert-tan opacity-0 shadow-md transition group-hover:opacity-100 dark:bg-dark-bg dark:text-dark-text ${
                  option.value === "now" ? "left-0" : "right-0"
                }`}
              >
                {option.explainer}
              </span>
            </span>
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
            Uses your local time: {localTimeZoneLabel()}.
            {scheduledPreview ? ` Goes live ${scheduledPreview}.` : ""}
          </p>
        </div>
      )}
    </fieldset>
  );
}
