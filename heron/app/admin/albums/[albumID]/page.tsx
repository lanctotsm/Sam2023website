"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { useDialog } from "@/components/ui/DialogProvider";
import type { Album, Image as ImageMeta } from "@/lib/api";
import type { SortableImage } from "@/components/SortableImageGrid";
import ImageEditModal, { type ImageEditMetadata } from "@/components/ImageEditModal";
import { apiFetch, getImages, linkAlbumImage } from "@/lib/api";
import { formatViews } from "@/lib/content-metrics";
import { useContentMetrics } from "@/lib/use-content-metrics";
import { postFormDataWithProgress } from "@/lib/upload-with-progress";
import {
  isZipFile,
  maxUploadMegabytes,
  prepareUploadFiles
} from "@/lib/upload-utils";
import { parseId } from "@/lib/parse-id";
import { MAX_UPLOAD_FILES } from "@/lib/upload-limits";
import { adminCardClass as cardClass } from "@/lib/admin-ui";
import AlbumAddPhotosSection from "./AlbumAddPhotosSection";
import AlbumDetailsSection from "./AlbumDetailsSection";
import AlbumGallerySection from "./AlbumGallerySection";
import AlbumLinkExistingSection from "./AlbumLinkExistingSection";
import type { BatchUpload, PendingFile, UploadingFile } from "./album-upload-types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api";

function AlbumEditorNotice({
  message,
  tone,
  linkLabel
}: {
  message: string;
  tone: "error" | "muted";
  linkLabel?: string;
}) {
  const messageClass = tone === "error" ? "text-copper" : "text-olive dark:text-dark-muted";
  return (
    <article className={cardClass}>
      <p className={messageClass}>{message}</p>
      {linkLabel && (
        <Link href="/admin/albums" className="mt-4 inline-flex items-center rounded-lg border border-chestnut bg-transparent px-4 py-2.5 font-semibold text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg">
          {linkLabel}
        </Link>
      )}
    </article>
  );
}

export default function AdminAlbumEditorPage() {
  const { confirm } = useDialog();
  const metrics = useContentMetrics();
  const params = useParams();
  const id = typeof params.albumID === "string" ? parseId(params.albumID) : null;
  const [album, setAlbum] = useState<Album | null>(null);
  const [images, setImages] = useState<SortableImage[]>([]);
  const [form, setForm] = useState({ title: "", slug: "", description: "" });
  const [initialLoading, setInitialLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);
  const [batchUpload, setBatchUpload] = useState<BatchUpload | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [addPhotosOpen, setAddPhotosOpen] = useState(false);
  const [editingImage, setEditingImage] = useState<SortableImage | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [selectionEpoch, setSelectionEpoch] = useState(0);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [allImages, setAllImages] = useState<ImageMeta[]>([]);
  const [selectedImage, setSelectedImage] = useState<number | null>(null);
  const [sortOrder, setSortOrder] = useState(0);
  const [linkSectionOpen, setLinkSectionOpen] = useState(false);
  const [linking, setLinking] = useState(false);
  const linkingRef = useRef(false);

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      const [albumData, imagesData, allImagesData] = await Promise.all([
        apiFetch<Album>(`/albums/${id}`),
        apiFetch<SortableImage[]>(`/albums/${id}/images`),
        getImages()
      ]);
      setAlbum(albumData);
      setImages(Array.isArray(imagesData) ? imagesData : []);
      setAllImages(allImagesData || []);
      if (albumData) {
        setForm({
          title: albumData.title,
          slug: albumData.slug,
          description: albumData.description ?? ""
        });
      }
    } catch {
      setAlbum(null);
      setImages([]);
    } finally {
      setInitialLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveMetadata = async () => {
    if (!album) return;
    setSaving(true);
    setError("");
    try {
      const updated = await apiFetch<Album>(`/albums/${album.id}`, {
        method: "PUT",
        body: JSON.stringify(form)
      });
      setAlbum(updated);
      toast.success("Album updated.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save album";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const refreshEditingImage = useCallback(
    async (imageId: number) => {
      const imagesData = await apiFetch<SortableImage[]>(`/albums/${id}/images`);
      const list = Array.isArray(imagesData) ? imagesData : [];
      setImages(list);
      const updated = list.find((img) => img.id === imageId) ?? null;
      setEditingImage(updated);
      return updated;
    },
    [id]
  );

  const handleRotateEditingImage = async () => {
    if (!editingImage) return;
    try {
      await apiFetch(`/images/${editingImage.id}/rotate`, {
        method: "PATCH",
        body: JSON.stringify({ rotate: 90 })
      });
      await refreshEditingImage(editingImage.id);
      toast.success("Image rotated.");
    } catch {
      toast.error("Failed to rotate image.");
      throw new Error("rotate failed");
    }
  };

  const handleCropEditingImage = async (blob: Blob) => {
    if (!editingImage) return;
    try {
      const formData = new FormData();
      formData.append("file", blob, "cropped.jpg");
      const res = await fetch(`${API_BASE}/images/${editingImage.id}/replace`, {
        method: "PUT",
        credentials: "include",
        body: formData
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Replace failed (${res.status})`);
      }
      await refreshEditingImage(editingImage.id);
      toast.success("Image cropped.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to crop image.");
      throw err;
    }
  };

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setSelectionEpoch((n) => n + 1);
  }, []);

  const selectAllImages = useCallback(() => {
    setSelectedIds(new Set(images.map((img) => img.id)));
    setSelectionEpoch((n) => n + 1);
  }, [images]);

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const confirmed = await confirm({
      title: "Delete selected images",
      message: `Delete ${ids.length} selected image${ids.length === 1 ? "" : "s"} from the album and remove from storage?`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      variant: "danger"
    });
    if (!confirmed) return;
    setBulkDeleting(true);
    let failed = 0;
    try {
      for (const imageId of ids) {
        try {
          await apiFetch(`/images/${imageId}`, { method: "DELETE" });
        } catch {
          failed += 1;
        }
      }
      const deleted = ids.length - failed;
      clearSelection();
      if (editingImage && ids.includes(editingImage.id)) {
        setEditingImage(null);
      }
      await fetchData();
      if (failed === 0) {
        toast.success(`Deleted ${deleted} image${deleted === 1 ? "" : "s"}.`);
      } else {
        toast.error(`Deleted ${deleted}, failed ${failed}.`);
      }
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleReorder = async (order: number[]) => {
    try {
      await apiFetch(`/albums/${id}/images`, {
        method: "PUT",
        body: JSON.stringify({ order })
      });
      toast.success("Order saved.");
    } catch {
      toast.error("Failed to save order.");
    }
  };

  const handleSaveEditingMetadata = async (payload: ImageEditMetadata) => {
    if (!editingImage) return;
    const hasAny = Object.values(payload).some((v) => v !== "");
    if (!hasAny) {
      toast.error("Enter at least one field to update.");
      throw new Error("empty metadata");
    }
    try {
      await apiFetch(`/images/${editingImage.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      await refreshEditingImage(editingImage.id);
      toast.success("Image info updated.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update image info";
      toast.error(msg);
      throw err;
    }
  };

  const handleGenerateAltText = async () => {
    if (!editingImage) return "";
    try {
      const data = await apiFetch<{ alt_text: string }>(
        `/images/${editingImage.id}/generate-alt`,
        { method: "POST" }
      );
      toast.success("Alt text generated — review and Save info.");
      return data.alt_text ?? "";
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate alt text";
      toast.error(msg);
      throw err;
    }
  };

  const processSelectedFiles = useCallback(async (selectedFiles: File[]) => {
    if (selectedFiles.length === 0) return;
    setUploadError("");
    if (selectedFiles.some(isZipFile)) {
      setExtracting(true);
    }
    try {
      const result = await prepareUploadFiles(selectedFiles);
      if (!result.ok) {
        if (result.reason === "zip") {
          setUploadError("Failed to extract images from zip");
          toast.error("Failed to extract images from zip");
        } else if (result.reason === "too-many") {
          setUploadError(`Too many files selected. Upload ${MAX_UPLOAD_FILES} images or fewer at a time.`);
          toast.error("Too many files selected.");
        } else {
          const maxMB = maxUploadMegabytes();
          setUploadError(`Some files exceed ${maxMB}MB limit`);
          toast.error(`Max file size is ${maxMB}MB`);
        }
        return;
      }
      if (result.extractedCount > 0) {
        toast.success(`Extracted ${result.extractedCount} images from zip`);
      }
      const pending: PendingFile[] = result.files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        preview: URL.createObjectURL(file)
      }));
      setPendingFiles((prev) => [...prev, ...pending]);
      setAddPhotosOpen(true);
    } finally {
      setExtracting(false);
    }
  }, []);

  const removePending = (pendingId: string) => {
    setPendingFiles((prev) => {
      const p = prev.find((x) => x.id === pendingId);
      if (p) URL.revokeObjectURL(p.preview);
      return prev.filter((x) => x.id !== pendingId);
    });
  };

  const uploadAll = async () => {
    if (pendingFiles.length === 0) return;
    setUploadError("");
    const toUpload = [...pendingFiles];
    setPendingFiles([]);
    setBatchUpload({ completed: 0, total: toUpload.length, currentPercent: 0 });
    setUploadingFiles(
      toUpload.map(({ id: pendingId, file }) => ({
        id: `${pendingId}-uploading`,
        file,
        progress: 0
      }))
    );
    try {
      for (let index = 0; index < toUpload.length; index++) {
        const { id: pendingId, file } = toUpload[index];
        const uploadingId = `${pendingId}-uploading`;
        try {
          const formData = new FormData();
          formData.append("album_id", String(id));
          formData.append("files", file);
          const result = await postFormDataWithProgress<{ images: ImageMeta[] }>({
            url: `${API_BASE}/images/upload`,
            formData,
            onProgress: (pct) => {
              setUploadingFiles((prev) =>
                prev.map((u) => (u.id === uploadingId ? { ...u, progress: pct } : u))
              );
              setBatchUpload({
                completed: index,
                total: toUpload.length,
                currentPercent: pct
              });
            }
          });
          setUploadingFiles((prev) => prev.filter((u) => u.id !== uploadingId));
          URL.revokeObjectURL(toUpload.find((x) => x.id === pendingId)?.preview ?? "");
          await fetchData();
          if (result.images?.length) {
            toast.success(`Uploaded ${result.images.length} photo(s)`);
          }
        } catch (err) {
          setUploadingFiles((prev) => prev.filter((u) => u.id !== uploadingId));
          const msg = err instanceof Error ? err.message : "Upload failed";
          setUploadError(msg);
          toast.error(msg);
        }
        setBatchUpload({
          completed: index + 1,
          total: toUpload.length,
          currentPercent: 0
        });
      }
    } finally {
      setBatchUpload(null);
    }
  };

  const linkImage = async () => {
    if (!id || !selectedImage || linkingRef.current) return;
    linkingRef.current = true;
    setLinking(true);

    try {
      await linkAlbumImage(id, selectedImage, sortOrder);
      setSelectedImage(null);
      setSortOrder(0);
      toast.success("Image linked to album.");
      await fetchData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to link image";
      toast.error(msg);
    } finally {
      linkingRef.current = false;
      setLinking(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    processSelectedFiles(Array.from(e.target.files || []));
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const items = e.dataTransfer?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const f = items[i].getAsFile();
      if (f) files.push(f);
    }
    if (files.length > 0) processSelectedFiles(files);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  if (!id) {
    return <AlbumEditorNotice message="Invalid album id." tone="error" linkLabel="Back to Albums" />;
  }

  if (initialLoading) {
    return <AlbumEditorNotice message="Loading..." tone="muted" />;
  }

  if (!album) {
    return <AlbumEditorNotice message="Album not found." tone="error" linkLabel="Back to albums" />;
  }

  return (
    <article className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-chestnut dark:text-dark-text">Manage Album</h1>
          <p className="text-chestnut-dark dark:text-dark-muted">Edit album details and manage photos.</p>
          {metrics && (
            <p className="text-sm text-olive dark:text-dark-muted">
              {formatViews(metrics.albums[album.id]?.views ?? 0)}
            </p>
          )}
        </div>
        <Link href="/admin/albums" className="rounded-lg border border-chestnut bg-transparent px-4 py-2.5 font-semibold text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg">
          Back to albums
        </Link>
      </header>

      <AlbumDetailsSection
        form={form}
        saving={saving}
        error={error}
        onFormChange={setForm}
        onSave={handleSaveMetadata}
      />

      <AlbumAddPhotosSection
        open={addPhotosOpen}
        onToggle={() => setAddPhotosOpen((open) => !open)}
        extracting={extracting}
        pendingFiles={pendingFiles}
        uploadingFiles={uploadingFiles}
        batchUpload={batchUpload}
        uploadError={uploadError}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onFileChange={handleFileChange}
        onRemovePending={removePending}
        onUpload={uploadAll}
      />

      <AlbumLinkExistingSection
        open={linkSectionOpen}
        onToggle={() => setLinkSectionOpen((open) => !open)}
        allImages={allImages}
        selectedImage={selectedImage}
        sortOrder={sortOrder}
        linking={linking}
        onSelectImage={setSelectedImage}
        onSortOrderChange={setSortOrder}
        onLink={linkImage}
      />

      <AlbumGallerySection
        images={images}
        metrics={metrics?.images ?? null}
        pendingCount={pendingFiles.length}
        uploadingCount={uploadingFiles.length}
        selectedIds={selectedIds}
        selectionEpoch={selectionEpoch}
        bulkDeleting={bulkDeleting}
        onSelectAll={selectAllImages}
        onClearSelection={clearSelection}
        onBulkDelete={handleBulkDelete}
        onReorder={handleReorder}
        onEdit={setEditingImage}
        onSelectionChange={setSelectedIds}
        onOpenUpload={() => setAddPhotosOpen(true)}
      />

      {editingImage && (
        <ImageEditModal
          image={editingImage}
          imageUrl={`/api/images/${editingImage.id}/proxy`}
          onSaveMetadata={handleSaveEditingMetadata}
          onRotate={handleRotateEditingImage}
          onCrop={handleCropEditingImage}
          onGenerateAlt={handleGenerateAltText}
          onClose={() => setEditingImage(null)}
        />
      )}
    </article>
  );
}
