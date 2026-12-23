"use client";

import type { Image as ImageMeta } from "@/lib/api";
import {
  adminCardClass as cardClass,
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";

type AlbumLinkExistingSectionProps = {
  open: boolean;
  onToggle: () => void;
  allImages: ImageMeta[];
  selectedImage: number | null;
  sortOrder: number;
  linking: boolean;
  onSelectImage: (imageId: number) => void;
  onSortOrderChange: (sortOrder: number) => void;
  onLink: () => void;
};

function imageOptionLabel(image: ImageMeta): string {
  return image.name || image.caption || image.s3_key;
}

export default function AlbumLinkExistingSection({
  open,
  onToggle,
  allImages,
  selectedImage,
  sortOrder,
  linking,
  onSelectImage,
  onSortOrderChange,
  onLink
}: AlbumLinkExistingSectionProps) {
  const toggleLabel = open ? "Hide" : "Show Gallery Picker";

  return (
    <section className={cardClass}>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between text-left"
      >
        <h2 className="m-0 text-chestnut dark:text-dark-text">Link Existing Assets</h2>
        <span
          className="text-sm text-olive dark:text-dark-text h-8 w-8 flex items-center justify-center rounded-full transition-colors hover:bg-olive/5 dark:hover:bg-dark-bg"
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <div className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Select Image</label>
              <select
                className={inputClass}
                onChange={(event) => onSelectImage(Number(event.target.value))}
                value={selectedImage ?? ""}
              >
                <option value="">Choose an image from vault...</option>
                {allImages.map((image) => (
                  <option key={image.id} value={image.id}>
                    {imageOptionLabel(image)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Sort Priority</label>
              <input
                className={inputClass}
                type="number"
                value={sortOrder}
                onChange={(event) => onSortOrderChange(Number(event.target.value))}
                placeholder="0"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded-lg bg-chestnut px-4 py-2.5 font-semibold text-desert-tan transition hover:bg-chestnut-dark disabled:opacity-60 dark:text-dark-text"
              onClick={onLink}
              disabled={!selectedImage || linking}
            >
              {linking ? "Linking..." : "Link Image to Album"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
