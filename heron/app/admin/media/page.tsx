"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { toast } from "sonner";
import { useDialog } from "@/components/ui/DialogProvider";
import type { Image as ImageMeta } from "@/lib/api";
import { apiFetch } from "@/lib/api";
import { formatViews } from "@/lib/content-metrics";
import { useContentMetrics } from "@/lib/use-content-metrics";
import { buildThumbUrl } from "@/lib/images";
import { MediaItemSkeleton } from "@/components/Skeleton";
import {
  isZipFile,
  isFileWithinSizeLimit,
  maxUploadMegabytes,
  prepareUploadFiles,
} from "@/lib/upload-utils";
import { postFormDataWithProgress } from "@/lib/upload-with-progress";
import { MAX_UPLOAD_FILES } from "@/lib/upload-limits";
import {
  adminCardClass as cardClass,
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api";

function formatImageMeta(image: ImageMeta): string {
  if (image.created_at) {
    const d = new Date(image.created_at);
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }
  const parts = image.s3_key.split("/");
  return parts[parts.length - 1] || image.s3_key;
}

export default function AdminMediaPage() {
  const { confirm } = useDialog();
  const metrics = useContentMetrics();
  const [images, setImages] = useState<ImageMeta[]>([]);
  const [unlinkedImages, setUnlinkedImages] = useState<ImageMeta[]>([]);
  const [showUnlinked, setShowUnlinked] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [deletingSelection, setDeletingSelection] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [altText, setAltText] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingImages, setLoadingImages] = useState(true);
  const [error, setError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchImages = async (quiet = false) => {
    if (!quiet) setLoadingImages(true);
    try {
      const [all, unlinked] = await Promise.all([
        apiFetch<ImageMeta[]>("/images"),
        apiFetch<ImageMeta[]>("/images/unlinked")
      ]);
      setImages(all || []);
      setUnlinkedImages(unlinked || []);
    } catch {
      setImages([]);
      setUnlinkedImages([]);
    } finally {
      if (!quiet) setLoadingImages(false);
    }
  };

  useEffect(() => {
    fetchImages();
  }, []);

  const visibleImages = showUnlinked ? unlinkedImages : images;

  const toggleSelected = (imageId: number) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(imageId)) next.delete(imageId);
      else next.add(imageId);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleImages.map((image) => image.id)));
  };

  const processSelectedFiles = async (selectedFiles: File[]) => {
    if (selectedFiles.length === 0) return;

    setError("");
    if (selectedFiles.some(isZipFile)) {
      setStatus("Extracting images from zip...");
    }

    const result = await prepareUploadFiles(selectedFiles);
    if (!result.ok) {
      if (result.reason === "zip") {
        setError("Failed to extract images from zip file");
        toast.error("Failed to extract images from zip file");
      } else if (result.reason === "too-many") {
        setError(`Too many files selected. Upload ${MAX_UPLOAD_FILES} images or fewer at a time.`);
        toast.error("Too many files selected.");
      } else {
        const maxMB = maxUploadMegabytes();
        setError(`Some files exceed ${maxMB}MB limit: ${result.oversizedNames.join(", ")}`);
        toast.error(`Max file size is ${maxMB}MB. Remove or resize the oversized file(s).`);
      }
      setStatus("");
      return;
    }

    if (result.extractedCount > 0) {
      toast.success(`Extracted ${result.extractedCount} images from zip file(s)`);
    }
    setFiles(result.files);
    setStatus("");
  };

  const handleFileSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    await processSelectedFiles(Array.from(event.target.files || []));
    event.target.value = "";
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const items = e.dataTransfer?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const entry = items[i];
      if (entry.kind === "file") {
        const file = entry.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length === 0) return;
    await processSelectedFiles(files);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false);
  };

  const upload = async () => {
    if (files.length === 0) return;

    const oversized = files.filter((f) => !isFileWithinSizeLimit(f));
    if (oversized.length > 0) {
      const maxMB = maxUploadMegabytes();
      setError(`Some files exceed ${maxMB}MB limit.`);
      toast.error(`Max file size is ${maxMB}MB.`);
      return;
    }

    setLoading(true);
    setError("");
    setStatus("Uploading...");
    setUploadProgress(0);

    try {
      const uploaded: ImageMeta[] = [];
      for (let index = 0; index < files.length; index++) {
        const formData = new FormData();
        formData.append("caption", caption);
        formData.append("alt_text", altText);
        formData.append("files", files[index]);
        const data = await postFormDataWithProgress<{ images: ImageMeta[] }>({
          url: `${API_BASE}/images/upload`,
          formData,
          onProgress: (percent) => {
            const overall = Math.round(((index + percent / 100) / files.length) * 100);
            setUploadProgress(overall);
          }
        });
        uploaded.push(...data.images);
      }
      setImages((prev) => [...uploaded, ...prev]);
      setUnlinkedImages((prev) => [...uploaded, ...prev]);
      setFiles([]);
      setCaption("");
      setAltText("");
      toast.success(`${uploaded.length} image(s) uploaded.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setError(msg);
      toast.error("Upload failed.");
    } finally {
      setLoading(false);
      setStatus("");
    }
  };

  const handleDelete = async (imageId: number) => {
    toast("Are you sure you want to delete this image?", {
      action: {
        label: "Delete",
        onClick: async () => {
          try {
            await apiFetch(`/images/${imageId}`, { method: "DELETE" });
            setImages((prev) => prev.filter((img) => img.id !== imageId));
            setUnlinkedImages((prev) => prev.filter((img) => img.id !== imageId));
            setSelectedIds((current) => {
              const next = new Set(current);
              next.delete(imageId);
              return next;
            });
            toast.success("Image deleted.");
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed to delete image";
            setError(msg);
            toast.error(msg);
          }
        }
      },
      cancel: { label: "Cancel", onClick: () => {} }
    });
  };

  const handleDeleteSelected = async () => {
    const ids = visibleImages.filter((image) => selectedIds.has(image.id)).map((image) => image.id);
    if (ids.length === 0 || deletingSelection) return;
    const confirmed = await confirm({
      title: "Delete unlinked images",
      message: `Delete ${ids.length} image${ids.length === 1 ? "" : "s"} that ${ids.length === 1 ? "is" : "are"} not on an album or a post? This removes the files from storage.`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      variant: "danger"
    });
    if (!confirmed) return;

    setDeletingSelection(true);
    try {
      const deletedIds: number[] = [];
      const skippedIds: number[] = [];
      const failedIds: number[] = [];
      for (let index = 0; index < ids.length; index += 200) {
        const result = await apiFetch<{ deleted: number[]; skipped: number[]; storage_failed: number[] }>(
          "/images/unlinked",
          { method: "POST", body: JSON.stringify({ ids: ids.slice(index, index + 200) }) }
        );
        deletedIds.push(...result.deleted);
        skippedIds.push(...result.skipped);
        failedIds.push(...result.storage_failed);
      }
      setSelectedIds(new Set());
      await fetchImages(true);
      const deleted = deletedIds.length;
      const skipped = skippedIds.length;
      const failed = failedIds.length;
      if (failed > 0) {
        toast.error(`Removed ${deleted + failed} image record${deleted + failed === 1 ? "" : "s"}, but ${failed} file delete${failed === 1 ? "" : "s"} failed.`);
      } else if (skipped > 0) {
        toast.success(`Deleted ${deleted}. Kept ${skipped} that are now in use.`);
      } else {
        toast.success(`Deleted ${deleted} image${deleted === 1 ? "" : "s"}.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to delete images";
      setError(msg);
      toast.error(msg);
      await fetchImages(true);
    } finally {
      setDeletingSelection(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <section className={`${cardClass} flex flex-col gap-4`}>
        <h2 className="m-0 text-chestnut dark:text-dark-text">Upload New Images</h2>
        <label className={labelClass}>Select Images (multiple or zip file)</label>
        <div
          role="button"
          tabIndex={0}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            isDragging
              ? "border-chestnut bg-chestnut/10 dark:bg-chestnut/20"
              : "border-desert-tan-dark bg-surface hover:border-chestnut/50 dark:border-dark-muted dark:bg-dark-surface dark:hover:border-chestnut/50"
          }`}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.currentTarget.querySelector<HTMLInputElement>("input[type=file]")?.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            type="file"
            accept="image/*,.zip"
            multiple
            onChange={handleFileSelection}
            aria-label="Select images or zip file"
          />
          <p className="pointer-events-none m-0 text-sm text-chestnut-dark dark:text-dark-muted">
            {isDragging ? "Drop images or zip here" : "Drag and drop images or zip here, or click to browse"}
          </p>
        </div>
        {files.length > 0 && (
          <p className="text-sm text-olive dark:text-dark-muted">
            {files.length} file(s) selected
          </p>
        )}
        <label className={labelClass}>Caption (optional, applies to all)</label>
        <input
          className={inputClass}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Image caption"
        />
        <label className={labelClass}>Alt Text (optional, applies to all)</label>
        <input
          className={inputClass}
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="Description for accessibility"
        />
        {error && <p className="text-copper text-sm dark:text-copper-light">{error}</p>}
        {loading && (
          <div className="space-y-2">
            <p className="text-olive text-sm">Uploading {files.length} file(s)...</p>
            <div className="h-3 w-full overflow-hidden rounded-full bg-desert-tan-dark/30">
              <div
                className="h-full rounded-full bg-chestnut transition-[width] duration-200 ease-out"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-xs font-medium text-chestnut-dark dark:text-dark-muted">{uploadProgress}%</p>
          </div>
        )}
        {status && !loading && <p className="text-olive text-sm dark:text-dark-muted">{status}</p>}
        <button
          className="rounded-lg bg-chestnut px-4 py-2.5 text-desert-tan transition hover:bg-chestnut-dark disabled:opacity-60 dark:text-dark-text"
          onClick={upload}
          disabled={files.length === 0 || loading}
        >
          {loading ? "Uploading..." : `Upload ${files.length > 0 ? `${files.length} Image(s)` : "Images"}`}
        </button>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="m-0 text-chestnut dark:text-dark-text">
              {showUnlinked ? `Unlinked (${visibleImages.length})` : `Media Library (${images.length} images)`}
            </h2>
            <p className="m-0 mt-1 text-sm text-olive dark:text-dark-muted">
              {showUnlinked
                ? "These photos are not on an album or a post, and their files are not used in page text."
                : "Edit tags, alt text, and descriptions from the album editor."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={showUnlinked}
              onClick={() => {
                setShowUnlinked((current) => !current);
                setSelectedIds(new Set());
              }}
              className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                showUnlinked
                  ? "border-chestnut bg-chestnut text-desert-tan dark:border-dark-text dark:text-dark-text"
                  : "border-desert-tan-dark text-chestnut hover:bg-surface-hover dark:border-dark-muted dark:text-dark-text dark:hover:bg-dark-bg"
              }`}
            >
              {showUnlinked ? "Show all" : `Unlinked (${unlinkedImages.length})`}
            </button>
            {showUnlinked && visibleImages.length > 0 && (
              <button
                type="button"
                onClick={selectAllVisible}
                className="rounded-lg border border-desert-tan-dark px-3 py-1.5 text-sm text-chestnut transition hover:bg-surface-hover dark:border-dark-muted dark:text-dark-text dark:hover:bg-dark-bg"
              >
                Select all
              </button>
            )}
          </div>
        </div>
        {showUnlinked && selectedIds.size > 0 && (
          <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-chestnut/30 bg-surface/95 px-4 py-3 shadow-md backdrop-blur dark:border-caramel/30 dark:bg-dark-surface/95">
            <p className="m-0 text-sm font-medium text-chestnut dark:text-dark-text">
              {selectedIds.size} selected
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-lg border border-desert-tan-dark px-4 py-2 text-sm font-semibold text-chestnut transition hover:bg-surface-hover dark:border-dark-muted dark:text-dark-text dark:hover:bg-dark-bg"
              >
                Clear selection
              </button>
              <button
                type="button"
                disabled={deletingSelection}
                onClick={handleDeleteSelected}
                className="rounded-lg border border-copper bg-copper/10 px-4 py-2 text-sm font-semibold text-copper transition hover:bg-copper/20 disabled:opacity-60 dark:border-copper dark:text-copper-light"
              >
                {deletingSelection ? "Deleting…" : `Delete ${selectedIds.size}`}
              </button>
            </div>
          </div>
        )}
        {loadingImages ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <MediaItemSkeleton key={i} />
            ))}
          </div>
        ) : visibleImages.length === 0 ? (
          <p className={`${cardClass} text-olive dark:text-dark-muted`}>
            {showUnlinked ? "No unlinked images." : "No images uploaded yet."}
          </p>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {visibleImages.map((image) => (
              <div
                className={`${cardClass} flex flex-col gap-3 ${selectedIds.has(image.id) ? "ring-2 ring-chestnut dark:ring-caramel" : ""}`}
                key={image.id}
              >
                <div className="relative overflow-hidden rounded-lg">
                  {showUnlinked && (
                    <label className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded bg-surface/90 px-1.5 py-1 text-xs text-chestnut dark:bg-dark-surface/90 dark:text-dark-text">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(image.id)}
                        onChange={() => toggleSelected(image.id)}
                        aria-label={`Select ${image.caption || image.name || "image"}`}
                      />
                      Select
                    </label>
                  )}
                  <Image
                    src={buildThumbUrl(image)}
                    alt={image.alt_text || image.caption || "Uploaded image"}
                    width={300}
                    height={200}
                    className="block h-[150px] w-full object-cover"
                    unoptimized
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-medium text-chestnut-dark dark:text-dark-text">
                    {image.caption || "No caption"}
                  </p>
                  <p className="mt-1 truncate text-xs text-olive dark:text-dark-muted">
                    {formatImageMeta(image)}
                    {metrics && ` · ${formatViews(metrics.images[image.id]?.views ?? 0)}`}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Link
                      href="/admin/albums"
                      className="rounded border border-chestnut px-2 py-1 text-xs text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
                    >
                      Open Albums
                    </Link>
                    <button
                      className="rounded border border-copper px-2 py-1 text-xs text-copper transition hover:bg-copper/10 dark:border-copper dark:text-copper-light dark:hover:bg-copper/20"
                      onClick={() => handleDelete(image.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
