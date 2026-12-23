"use client";

import SortableImageGrid, { type SortableImage } from "@/components/SortableImageGrid";
import type { ContentMetrics } from "@/lib/content-metrics";
import { adminCardClass as cardClass } from "@/lib/admin-ui";

type AlbumGallerySectionProps = {
  images: SortableImage[];
  metrics: ContentMetrics["images"] | null;
  pendingCount: number;
  uploadingCount: number;
  selectedIds: Set<number>;
  selectionEpoch: number;
  bulkDeleting: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onBulkDelete: () => void;
  onReorder: (order: number[]) => void;
  onEdit: (image: SortableImage) => void;
  onSelectionChange: (ids: Set<number>) => void;
  onOpenUpload: () => void;
};

export default function AlbumGallerySection({
  images,
  metrics,
  pendingCount,
  uploadingCount,
  selectedIds,
  selectionEpoch,
  bulkDeleting,
  onSelectAll,
  onClearSelection,
  onBulkDelete,
  onReorder,
  onEdit,
  onSelectionChange,
  onOpenUpload
}: AlbumGallerySectionProps) {
  const showEmptyState = images.length === 0 && pendingCount === 0 && uploadingCount === 0;

  return (
    <section className="flex flex-col gap-4">
      <header className="mb-0 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-chestnut dark:text-dark-text">Gallery Arrangement ({images.length})</h2>
          <p className="text-chestnut-dark dark:text-dark-muted">
            Click a photo to edit. Shift+click once to start a range, again to end it (Start/End badges).
            Ctrl/Cmd+click adds or removes. Use Clear to drop the selection. Drag to reorder.
          </p>
        </div>
        {images.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSelectAll}
              className="rounded-lg border border-desert-tan-dark px-3 py-1.5 text-sm text-chestnut transition hover:bg-surface-hover dark:border-dark-muted dark:text-dark-text dark:hover:bg-dark-bg"
            >
              Select all
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="rounded-lg border border-desert-tan-dark px-3 py-1.5 text-sm text-chestnut transition hover:bg-surface-hover dark:border-dark-muted dark:text-dark-text dark:hover:bg-dark-bg"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </header>

      {selectedIds.size > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-chestnut/30 bg-surface/95 px-4 py-3 shadow-md backdrop-blur dark:border-caramel/30 dark:bg-dark-surface/95">
          <p className="m-0 text-sm font-medium text-chestnut dark:text-dark-text">
            {selectedIds.size} selected
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClearSelection}
              className="rounded-lg border border-desert-tan-dark px-4 py-2 text-sm font-semibold text-chestnut transition hover:bg-surface-hover dark:border-dark-muted dark:text-dark-text dark:hover:bg-dark-bg"
            >
              Clear selection
            </button>
            <button
              type="button"
              disabled={bulkDeleting}
              onClick={onBulkDelete}
              className="rounded-lg border border-copper bg-copper/10 px-4 py-2 text-sm font-semibold text-copper transition hover:bg-copper/20 disabled:opacity-60 dark:border-copper dark:text-copper-light"
            >
              {bulkDeleting ? "Deleting…" : `Delete ${selectedIds.size}`}
            </button>
          </div>
        </div>
      )}

      {showEmptyState ? (
        <div className={`${cardClass} py-12 text-center`}>
          <p className="mb-4 text-olive dark:text-dark-muted">No images in this album yet.</p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="rounded-lg border border-chestnut bg-transparent px-4 py-2.5 font-semibold text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
          >
            Upload your first photo
          </button>
        </div>
      ) : (
        <SortableImageGrid
          images={images}
          metrics={metrics}
          onReorder={onReorder}
          onEdit={onEdit}
          selectedIds={selectedIds}
          onSelectionChange={onSelectionChange}
          selectionEpoch={selectionEpoch}
        />
      )}
    </section>
  );
}
