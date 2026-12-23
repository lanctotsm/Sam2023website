"use client";

import Image from "next/image";
import type { PendingFile, UploadingFile } from "./album-upload-types";

type AlbumUploadPreviewGridProps = {
  pendingFiles: PendingFile[];
  uploadingFiles: UploadingFile[];
  onRemovePending: (pendingId: string) => void;
};

export default function AlbumUploadPreviewGrid({
  pendingFiles,
  uploadingFiles,
  onRemovePending
}: AlbumUploadPreviewGridProps) {
  if (pendingFiles.length === 0 && uploadingFiles.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
      {pendingFiles.map(({ id: pendingId, preview }) => (
        <div key={pendingId} className="group relative overflow-hidden rounded-lg border border-desert-tan-dark dark:border-dark-muted">
          <Image
            src={preview}
            alt="Preview"
            width={120}
            height={90}
            className="block h-[90px] w-full object-cover"
            unoptimized
          />
          <button
            type="button"
            onClick={() => onRemovePending(pendingId)}
            className="absolute right-1 top-1 rounded bg-chestnut/90 px-2 py-1 text-xs font-medium text-desert-tan transition hover:bg-chestnut dark:bg-dark-surface dark:text-dark-text"
            aria-label="Remove"
          >
            Remove
          </button>
        </div>
      ))}
      {uploadingFiles.map(({ id: uploadingId, progress }) => (
        <div key={uploadingId} className="overflow-hidden rounded-lg border border-desert-tan-dark dark:border-dark-muted">
          <div className="flex h-[90px] w-full items-center justify-center bg-desert-tan-dark/20 dark:bg-dark-muted/20">
            <span className="text-sm font-bold text-chestnut-dark dark:text-dark-text">{progress}%</span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-b bg-desert-tan-dark/30 dark:bg-dark-muted/30"
            role="progressbar"
            aria-label={`Photo upload progress, ${progress}%`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className="h-full bg-chestnut dark:bg-caramel"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
