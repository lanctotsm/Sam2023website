"use client";

import { useEffect, useState } from "react";
import type { Image as ImageMeta } from "@/lib/api";
import { getImages } from "@/lib/api";
import { buildThumbUrl } from "@/lib/images";
import { toast } from "sonner";

type MediaSelectModalProps = {
  isOpen: boolean;
  selectionMode?: "single" | "multiple";
  onClose: () => void;
  onSelect: (images: ImageMeta[]) => void;
};

export default function MediaSelectModal({
  isOpen,
  selectionMode = "multiple",
  onClose,
  onSelect
}: MediaSelectModalProps) {
  const [images, setImages] = useState<ImageMeta[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const fetchImages = async () => {
      setLoading(true);
      try {
        const data = await getImages();
        setImages(data || []);
      } catch {
        toast.error("Failed to fetch images");
        setImages([]);
      } finally {
        setLoading(false);
      }
    };
    fetchImages();
  }, [isOpen]);

  if (!isOpen) return null;

  const toggle = (id: number) => {
    setSelectedIds((prev) => {
      if (selectionMode === "single") return prev.includes(id) ? [] : [id];
      return prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const selectedImages = images.filter((image) => selectedIds.includes(image.id));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="media-select-title"
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-desert-tan-dark bg-white shadow-2xl dark:border-dark-muted dark:bg-dark-surface"
      >
        <div className="flex items-center justify-between border-b border-desert-tan-dark p-4 dark:border-dark-muted">
          <h3 id="media-select-title" className="text-xl font-semibold text-chestnut dark:text-dark-text">
            Choose image from library
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-chestnut-dark transition hover:bg-chestnut/5 dark:text-dark-text dark:hover:bg-dark-bg"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex h-32 items-center justify-center">
              <span className="text-olive dark:text-dark-muted">Loading images...</span>
            </div>
          ) : images.length === 0 ? (
            <div className="flex h-32 items-center justify-center">
              <span className="text-olive dark:text-dark-muted">No images in the library yet.</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((image) => {
                const selected = selectedIds.includes(image.id);
                const label = image.alt_text || image.caption || image.name || "Library image";
                return (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => toggle(image.id)}
                    aria-pressed={selected}
                    className={`overflow-hidden rounded-xl border text-left transition ${
                      selected
                        ? "border-chestnut ring-2 ring-chestnut/30 dark:border-dark-text"
                        : "border-desert-tan-dark hover:border-chestnut dark:border-dark-muted"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- Library picker needs raw thumbs */}
                    <img
                      src={buildThumbUrl(image)}
                      alt={label}
                      className="h-28 w-full object-cover"
                    />
                    <span className="block truncate px-2 py-1.5 text-xs text-chestnut-dark dark:text-dark-text">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-desert-tan-dark p-4 dark:border-dark-muted">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-chestnut bg-transparent px-4 py-2 text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedImages.length === 0}
            onClick={() => onSelect(selectedImages)}
            className="rounded-lg bg-chestnut px-4 py-2 text-desert-tan transition hover:bg-chestnut-dark disabled:opacity-60 dark:text-dark-text"
          >
            {selectedImages.length > 1 ? `Use ${selectedImages.length} images` : "Use image"}
          </button>
        </div>
      </div>
    </div>
  );
}
