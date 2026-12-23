"use client";

import { batchUploadPercent } from "@/lib/upload-with-progress";

type UploadBatchProgressProps = {
  completed: number;
  total: number;
  currentPercent: number;
  itemLabel?: string;
};

export default function UploadBatchProgress({
  completed,
  total,
  currentPercent,
  itemLabel = "photo"
}: UploadBatchProgressProps) {
  if (total <= 1) {
    return null;
  }

  const percent = batchUploadPercent(completed, currentPercent, total);
  const currentIndex = Math.min(completed + 1, total);

  return (
    <div className="space-y-2">
      <p className="m-0 text-sm text-olive dark:text-dark-muted">
        Uploading {currentIndex} of {total} {itemLabel}s...
      </p>
      <div
        className="h-3 w-full overflow-hidden rounded-full bg-desert-tan-dark/30"
        role="progressbar"
        aria-label={`Batch upload progress, ${percent}%`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div
          className="h-full rounded-full bg-chestnut transition-[width] duration-200 ease-out dark:bg-caramel"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="m-0 text-xs font-medium text-chestnut-dark dark:text-dark-muted">{percent}%</p>
    </div>
  );
}
