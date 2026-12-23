"use client";

import { useState } from "react";
import type { ImageDisplaySize, ImagePlacement } from "@/lib/markdown-images";
import { adminLabelClass as labelClass } from "@/lib/admin-ui";
import PostImageSizeControls, { PostImageSizeError, usePostImageSize } from "./PostImageSizeControls";

export type PostImageOptionsValue = {
  size: ImageDisplaySize | null;
  placement: ImagePlacement;
};

type PostImageOptionsModalProps = {
  isOpen: boolean;
  mode: "insert" | "resize";
  previewUrl?: string;
  previewAlt?: string;
  imageCount?: number;
  initialSize?: ImageDisplaySize | null;
  initialPlacement?: ImagePlacement;
  onClose: () => void;
  onConfirm: (value: PostImageOptionsValue) => void;
  onReplaceUpload?: () => void;
  onReplaceFromLibrary?: () => void;
};

function PostImageReplacementControls({
  onReplaceUpload,
  onReplaceFromLibrary
}: Pick<PostImageOptionsModalProps, "onReplaceUpload" | "onReplaceFromLibrary">) {
  if (!onReplaceUpload && !onReplaceFromLibrary) return null;

  return (
    <div>
      <p className={labelClass}>Replace image file</p>
      <p className="mt-1 text-xs text-olive dark:text-dark-muted">
        Upload a different file to swap the picture in this post. Display size stays the same unless you change it above.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {onReplaceUpload && (
          <button
            type="button"
            onClick={onReplaceUpload}
            className="rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
          >
            Upload replacement
          </button>
        )}
        {onReplaceFromLibrary && (
          <button
            type="button"
            onClick={onReplaceFromLibrary}
            className="rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
          >
            Choose from library
          </button>
        )}
      </div>
    </div>
  );
}

export default function PostImageOptionsModal({
  isOpen,
  mode,
  previewUrl,
  previewAlt,
  imageCount = 1,
  initialSize = null,
  initialPlacement = "block",
  onClose,
  onConfirm,
  onReplaceUpload,
  onReplaceFromLibrary
}: PostImageOptionsModalProps) {
  const [placement, setPlacement] = useState<ImagePlacement>(initialPlacement);
  const sizeOptions = usePostImageSize(initialSize);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (sizeOptions.isInvalid) {
      sizeOptions.revealError();
      return;
    }
    onConfirm({ size: sizeOptions.size, placement });
  };

  const title = mode === "resize"
    ? "Resize image"
    : imageCount > 1
      ? `Insert ${imageCount} images`
      : "Insert image";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-image-options-title"
        className="relative my-auto flex max-h-[calc(100vh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-desert-tan-dark bg-white shadow-2xl dark:border-dark-muted dark:bg-dark-surface"
      >
        <div className="flex items-center justify-between border-b border-desert-tan-dark p-4 dark:border-dark-muted">
          <h3 id="post-image-options-title" className="text-xl font-semibold text-chestnut dark:text-dark-text">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-chestnut-dark hover:bg-chestnut/5 dark:text-dark-text dark:hover:bg-dark-bg"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-5">
          {previewUrl && (
            <div className="overflow-hidden rounded-xl border border-desert-tan-dark bg-surface p-3 dark:border-dark-muted dark:bg-dark-bg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={previewAlt || "Selected image"}
                className="mx-auto max-h-40 w-auto rounded-lg"
              />
            </div>
          )}

          <PostImageSizeControls options={sizeOptions} />

          <fieldset>
            <legend className={labelClass}>Placement</legend>
            <div className="mt-2 flex flex-col gap-2">
              <label className="flex items-start gap-2 text-sm text-chestnut-dark dark:text-dark-text">
                <input
                  type="radio"
                  name="post-image-placement"
                  checked={placement === "block"}
                  onChange={() => setPlacement("block")}
                />
                <span>
                  Own line
                  <span className="block text-xs text-olive dark:text-dark-muted">
                    Place the image in its own paragraph.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm text-chestnut-dark dark:text-dark-text">
                <input
                  type="radio"
                  name="post-image-placement"
                  checked={placement === "inline"}
                  onChange={() => {
                    setPlacement("inline");
                    if (sizeOptions.presetId === "full") sizeOptions.applyPreset("small");
                  }}
                />
                <span>
                  Inline with text
                  <span className="block text-xs text-olive dark:text-dark-muted">
                    Place the image beside the previous paragraph, or beside nearby words.
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          {mode === "resize" && (
            <PostImageReplacementControls
              onReplaceUpload={onReplaceUpload}
              onReplaceFromLibrary={onReplaceFromLibrary}
            />
          )}

          <PostImageSizeError options={sizeOptions} />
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
            onClick={handleConfirm}
            className="rounded-lg bg-chestnut px-4 py-2 text-desert-tan transition hover:bg-chestnut-dark dark:text-dark-text"
          >
            {mode === "resize" ? "Apply size" : "Insert"}
          </button>
        </div>
      </div>
    </div>
  );
}
