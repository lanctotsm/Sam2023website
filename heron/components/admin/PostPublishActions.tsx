"use client";

import type { ReactNode } from "react";
import { CalendarClock, Loader2, Send } from "lucide-react";
import { adminInputClass, adminLabelClass } from "@/lib/admin-ui";
import {
  defaultFutureDateTimeLocal,
  formatLocalDateTime,
  localTimeZoneLabel,
  toDateTimeLocal,
  type PublishChoice,
  type PublishTiming
} from "@/lib/post-publish";

type PostPublishActionsProps = {
  timing: PublishTiming;
  scheduledLocal: string;
  saving: PublishChoice | null;
  error: string;
  isEditing: boolean;
  isLive: boolean;
  existingStatus: string | null;
  onTimingChange: (timing: PublishTiming) => void;
  onScheduledLocalChange: (value: string) => void;
  onSave: (choice: PublishChoice) => void;
  onCancel: () => void;
};

const buttonBase =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-caramel disabled:cursor-not-allowed disabled:opacity-60 sm:h-10";

const primaryButton = `${buttonBase} bg-chestnut px-5 font-semibold text-desert-tan-light shadow-sm hover:bg-chestnut-light dark:bg-desert-tan dark:text-chestnut-dark dark:hover:bg-desert-tan-light`;

const secondaryButton = `${buttonBase} border border-desert-tan-dark bg-white text-chestnut hover:border-caramel hover:bg-desert-tan-light dark:border-dark-muted/50 dark:bg-dark-bg dark:text-dark-text dark:hover:bg-dark-surface-hover`;

const quietButton = `${buttonBase} text-olive-dark hover:bg-desert-tan/40 hover:text-chestnut dark:text-dark-muted dark:hover:bg-dark-surface-hover dark:hover:text-dark-text`;

export default function PostPublishActions({
  timing,
  scheduledLocal,
  saving,
  error,
  isEditing,
  isLive,
  existingStatus,
  onTimingChange,
  onScheduledLocalChange,
  onSave,
  onCancel
}: PostPublishActionsProps) {
  const disabled = saving !== null;
  const scheduling = timing === "future";
  const scheduledPreview = formatLocalDateTime(scheduledLocal);

  const toggleScheduling = () => {
    if (scheduling) {
      onTimingChange("now");
      return;
    }
    onTimingChange("future");
    if (!scheduledLocal) onScheduledLocalChange(defaultFutureDateTimeLocal());
  };

  const withSpinner = (choice: PublishChoice, icon: ReactNode = null) =>
    saving === choice ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : icon;

  const publishNowLabel = isLive ? "Update Post" : "Post Now";

  return (
    <div className="-mx-4 -mb-4 mt-2 flex flex-col gap-4 rounded-b-xl border-t border-desert-tan-dark bg-desert-tan-light/40 p-4 dark:border-dark-hairline dark:bg-dark-bg/40">
      {scheduling && (
        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
            <label htmlFor="post-go-live-at" className={adminLabelClass}>
              Go live on
            </label>
            <input
              id="post-go-live-at"
              type="datetime-local"
              className={`${adminInputClass} dark:[color-scheme:dark] sm:h-10 sm:!w-60 sm:!py-0 sm:text-sm`}
              value={scheduledLocal}
              min={toDateTimeLocal(new Date().toISOString())}
              required
              disabled={disabled}
              aria-describedby="post-go-live-preview"
              onChange={(event) => onScheduledLocalChange(event.target.value)}
            />
          </div>
          <p id="post-go-live-preview" className="m-0 text-xs text-olive-dark dark:text-dark-muted">
            {scheduledPreview
              ? `${scheduledPreview}, ${localTimeZoneLabel(new Date(scheduledLocal))}`
              : "Pick a date and time"}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="m-0 text-sm text-copper sm:text-right dark:text-copper-light">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {isEditing && (
          <div className="flex justify-center gap-1 sm:-ml-2 sm:justify-start">
            <button type="button" className={quietButton} disabled={disabled} onClick={onCancel}>
              Cancel
            </button>
            {existingStatus !== "archived" && (
              <button type="button" className={quietButton} disabled={disabled} onClick={() => onSave("archived")}>
                {withSpinner("archived")}
                Archive
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex">
          <button type="button" className={secondaryButton} disabled={disabled} onClick={() => onSave("draft")}>
            {withSpinner("draft")}
            {existingStatus === "published" ? "Revert to Draft" : "Save as Draft"}
          </button>
          <button
            type="button"
            className={secondaryButton}
            disabled={disabled}
            aria-expanded={scheduling}
            onClick={toggleScheduling}
          >
            {!scheduling && <CalendarClock className="size-4" aria-hidden="true" />}
            {scheduling ? "Don't Schedule" : "Schedule"}
          </button>
          <button
            type="button"
            className={`${primaryButton} order-first col-span-2 sm:order-none`}
            disabled={disabled}
            onClick={() => onSave(timing)}
          >
            {withSpinner(
              timing,
              scheduling ? (
                <CalendarClock className="size-4" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )
            )}
            {scheduling ? "Schedule Post" : publishNowLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
