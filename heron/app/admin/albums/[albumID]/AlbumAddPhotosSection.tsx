"use client";

import UploadBatchProgress from "@/components/admin/UploadBatchProgress";
import { adminCardClass as cardClass } from "@/lib/admin-ui";
import AlbumPhotoDropzone from "./AlbumPhotoDropzone";
import AlbumUploadPreviewGrid from "./AlbumUploadPreviewGrid";
import type { BatchUpload, PendingFile, UploadingFile } from "./album-upload-types";

type AlbumAddPhotosSectionProps = {
  open: boolean;
  onToggle: () => void;
  extracting: boolean;
  pendingFiles: PendingFile[];
  uploadingFiles: UploadingFile[];
  batchUpload: BatchUpload | null;
  uploadError: string;
  onDrop: (event: React.DragEvent) => void;
  onDragOver: (event: React.DragEvent) => void;
  onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemovePending: (pendingId: string) => void;
  onUpload: () => void;
};

export default function AlbumAddPhotosSection({
  open,
  onToggle,
  extracting,
  pendingFiles,
  uploadingFiles,
  batchUpload,
  uploadError,
  onDrop,
  onDragOver,
  onFileChange,
  onRemovePending,
  onUpload
}: AlbumAddPhotosSectionProps) {
  const toggleLabel = open ? "Hide" : "Show Upload Options";

  return (
    <section className={`${cardClass} flex flex-col gap-4`}>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between text-left"
      >
        <h2 className="m-0 text-chestnut dark:text-dark-text">Add Photos</h2>
        <span
          className="text-sm font-semibold text-copper h-8 w-8 flex items-center justify-center rounded-full transition-colors hover:bg-copper/5"
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-4">
          <AlbumPhotoDropzone
            extracting={extracting}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onFileChange={onFileChange}
          />

          {batchUpload && (
            <UploadBatchProgress
              completed={batchUpload.completed}
              total={batchUpload.total}
              currentPercent={batchUpload.currentPercent}
            />
          )}

          <AlbumUploadPreviewGrid
            pendingFiles={pendingFiles}
            uploadingFiles={uploadingFiles}
            onRemovePending={onRemovePending}
          />

          <div className="flex items-center justify-between">
            {pendingFiles.length > 0 && (
              <button
                type="button"
                className="rounded-lg bg-chestnut px-4 py-2.5 font-semibold text-desert-tan transition hover:bg-chestnut-dark disabled:opacity-60 dark:text-dark-text"
                onClick={onUpload}
              >
                Upload {pendingFiles.length} photo(s)
              </button>
            )}
            {uploadError && <p className="m-0 text-sm text-copper">{uploadError}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
