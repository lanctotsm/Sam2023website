"use client";

import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { Image as ImageMeta, Post } from "@/lib/api";
import { apiFetch, createPost, uploadImages } from "@/lib/api";
import { slugify } from "@/lib/slug";
import { POST_SEO_META_KEYS } from "@/lib/post-seo";
import { parseId } from "@/lib/parse-id";
import {
  adminCardClass as cardClass,
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";
import { buildImageUrl, buildThumbUrl } from "@/lib/images";
import {
  buildInsertedImageMarkdown,
  detectMarkdownImagePlacement,
  findMarkdownImageIndex,
  findMarkdownImageIndexAtCursor,
  findMarkdownImages,
  insertImageMarkdown,
  replaceMarkdownImage,
  setMarkdownImagePlacement,
  type ImageDisplaySize,
  type ImagePlacement
} from "@/lib/markdown-images";
import { MAX_UPLOAD_FILES } from "@/lib/upload-limits";
import AlbumSelectModal from "@/components/AlbumSelectModal";
import MarkdownPreview from "@/components/MarkdownPreview";
import AdminPostsList from "@/components/admin/AdminPostsList";
import MarkdownToolbar, { applyMarkdownFormat, getShortcutFormat } from "@/components/admin/MarkdownToolbar";
import MediaSelectModal from "@/components/admin/MediaSelectModal";
import PostImageOptionsModal from "@/components/admin/PostImageOptionsModal";

const emptyPost = {
  title: "",
  slug: "",
  summary: "",
  markdown: "",
  status: "draft",
  published_at: "",
  metadata: {} as Record<string, string>
};

function toDateTimeLocal(isoString?: string | null) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "";
  // Adjust for local timezone offset to show correct local time in input
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
}

function fromDateTimeLocal(localString?: string) {
  if (!localString) return null;
  const d = new Date(localString);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
}

type PendingInsertImage = {
  id: number;
  url: string;
  alt: string;
  previewUrl: string;
};

function toPendingInsertImage(image: ImageMeta): PendingInsertImage {
  return {
    id: image.id,
    url: buildImageUrl(image.s3_key),
    alt: image.alt_text || image.caption || image.name || "Image",
    previewUrl: buildThumbUrl(image)
  };
}

export default function AdminPostsPage() {
  const searchParams = useSearchParams();
  const [posts, setPosts] = useState<Post[]>([]);
  const [form, setForm] = useState(emptyPost);
  const [ownedImageIds, setOwnedImageIds] = useState<number[] | null>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [error, setError] = useState("");
  const [isAlbumModalOpen, setIsAlbumModalOpen] = useState(false);
  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [pendingInsertImages, setPendingInsertImages] = useState<PendingInsertImage[] | null>(null);
  const [resizeImageIndex, setResizeImageIndex] = useState<number | null>(null);
  const [mediaPickerMode, setMediaPickerMode] = useState<"insert" | "replace">("insert");
  const replaceUploadInputRef = useRef<HTMLInputElement>(null);
  const markdownRef = useRef<HTMLTextAreaElement>(null);
  const inlineUploadInputRef = useRef<HTMLInputElement>(null);
  const savedSelectionRef = useRef({ start: 0, end: 0 });

  const [newMetaKey, setNewMetaKey] = useState("");
  const [newMetaValue, setNewMetaValue] = useState("");

  const fetchPosts = async () => {
    try {
      const data = await apiFetch<Post[]>("/posts");
      setPosts(data || []);
    } catch {
      setPosts([]);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const appliedEditRef = useRef<string | null>(null);
  useEffect(() => {
    const editId = searchParams.get("edit");
    if (editId && posts.length > 0 && appliedEditRef.current !== editId) {
      const id = parseId(editId);
      if (!id) return;
      appliedEditRef.current = editId;
      const post = posts.find((p) => p.id === id);
      if (post) {
        handleEdit(post);
      }
    }
  }, [searchParams, posts]);

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...form,
        published_at: fromDateTimeLocal(form.published_at),
        inline_image_ids: ownedImageIds || []
      };

      if (editingId) {
        const updated = await apiFetch<Post>(`/posts/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        setPosts((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
        setEditingId(null);
      } else {
        const created = await createPost(payload);
        setPosts((prev) => [created, ...prev]);
      }
      setForm(emptyPost);
      setOwnedImageIds([]);
      toast.success(editingId ? "Post updated." : "Post created.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save post";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (post: Post) => {
    setLoadingEdit(true);
    try {
      const fullPost = await apiFetch<Post>(`/posts/${post.id}`);
      setEditingId(fullPost.id);
      setForm({
        title: fullPost.title,
        slug: fullPost.slug,
        summary: fullPost.summary || "",
        markdown: fullPost.markdown,
        status: fullPost.status,
        published_at: toDateTimeLocal(fullPost.published_at),
        metadata: fullPost.metadata || {}
      });
      setOwnedImageIds(fullPost.inline_image_ids || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load post";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleDelete = async (postId: number) => {
    toast("Are you sure you want to delete this post?", {
      action: {
        label: "Delete",
        onClick: async () => {
          try {
            await apiFetch(`/posts/${postId}`, { method: "DELETE" });
            setPosts((prev) => prev.filter((p) => p.id !== postId));
            toast.success("Post deleted.");
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed to delete post";
            setError(msg);
            toast.error(msg);
          }
        }
      },
      cancel: { label: "Cancel", onClick: () => {} }
    });
  };

  const handleCancel = () => {
    setEditingId(null);
    setForm(emptyPost);
    setOwnedImageIds([]);
    setError("");
    setNewMetaKey("");
    setNewMetaValue("");
  };

  const addMetadata = () => {
    const k = newMetaKey.trim();
    const v = newMetaValue.trim();
    if (!k || !v) return;
    if (Object.prototype.hasOwnProperty.call(form.metadata, k)) {
      toast.error(`Metadata key "${k}" already exists.`);
      return;
    }
    setForm((prev) => ({
      ...prev,
      metadata: { ...prev.metadata, [k]: v }
    }));
    setNewMetaKey("");
    setNewMetaValue("");
  };

  const removeMetadata = (key: string) => {
    setForm((prev) => {
      const nextMeta = { ...prev.metadata };
      delete nextMeta[key];
      return { ...prev, metadata: nextMeta };
    });
  };

  const rememberMarkdownSelection = () => {
    const textarea = markdownRef.current;
    savedSelectionRef.current = {
      start: textarea?.selectionStart ?? form.markdown.length,
      end: textarea?.selectionEnd ?? form.markdown.length
    };
  };

  const insertMarkdownAtCursor = (snippet: string) => {
    const textarea = markdownRef.current;
    if (!textarea) {
      setForm((prev) => ({ ...prev, markdown: `${prev.markdown}\n\n${snippet}`.trim() }));
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const existing = form.markdown;
    const before = existing.slice(0, start);
    const after = existing.slice(end);
    const nextValue = `${before}${snippet}${after}`;
    const nextCursorPos = before.length + snippet.length;
    setForm((prev) => ({ ...prev, markdown: nextValue }));

    requestAnimationFrame(() => {
      if (!markdownRef.current) return;
      markdownRef.current.focus();
      markdownRef.current.selectionStart = nextCursorPos;
      markdownRef.current.selectionEnd = nextCursorPos;
    });
  };

  const insertImagesIntoMarkdown = (
    images: PendingInsertImage[],
    size: ImageDisplaySize | null,
    placement: ImagePlacement
  ) => {
    const snippet = buildInsertedImageMarkdown(
      images.map((image) => ({ alt: image.alt, url: image.url, size })),
      placement
    );
    const { start, end } = savedSelectionRef.current;
    setForm((prev) => {
      const inserted = insertImageMarkdown(prev.markdown, start, end, snippet, placement);
      requestAnimationFrame(() => {
        if (!markdownRef.current) return;
        markdownRef.current.focus();
        markdownRef.current.selectionStart = inserted.cursor;
        markdownRef.current.selectionEnd = inserted.cursor;
      });
      return { ...prev, markdown: inserted.value };
    });
    setOwnedImageIds((prev) => {
      const base = prev || [];
      return Array.from(new Set([...base, ...images.map((image) => image.id)]));
    });
  };

  const handleAlbumSelect = (slug: string) => {
    insertMarkdownAtCursor(`[[album:${slug}]]`);
    setIsAlbumModalOpen(false);
  };

  const handleUploadAndInsert = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    setUploadingInline(true);
    try {
      if (files.length > MAX_UPLOAD_FILES) {
        throw new Error(`Too many files selected. Upload ${MAX_UPLOAD_FILES} images or fewer at a time.`);
      }
      const uploadedImages: ImageMeta[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append("files", file);
        const uploaded = await uploadImages(formData);
        uploadedImages.push(...uploaded.images);
      }
      setPendingInsertImages(uploadedImages.map(toPendingInsertImage));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to upload image";
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingInline(false);
    }
  };

  const handleLibrarySelect = (images: ImageMeta[]) => {
    setIsMediaModalOpen(false);
    if (mediaPickerMode === "replace") {
      if (images.length !== 1) {
        toast.error("Choose one image to replace the current picture.");
        return;
      }
      replaceResizedImage(toPendingInsertImage(images[0]));
      return;
    }
    setPendingInsertImages(images.map(toPendingInsertImage));
  };

  const replaceResizedImage = (image: PendingInsertImage) => {
    if (resizeImageIndex === null) return;
    setForm((prev) => ({
      ...prev,
      markdown: replaceMarkdownImage(prev.markdown, resizeImageIndex, {
        url: image.url
      })
    }));
    setOwnedImageIds((prev) => Array.from(new Set([...(prev || []), image.id])));
    toast.success("Image replaced.");
  };

  const handleReplaceUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || resizeImageIndex === null) return;

    setUploadingInline(true);
    try {
      const formData = new FormData();
      formData.append("files", file);
      const uploaded = await uploadImages(formData);
      const image = uploaded.images[0];
      if (!image) throw new Error("Upload did not return an image");
      replaceResizedImage(toPendingInsertImage(image));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to replace image";
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingInline(false);
    }
  };

  const handleConfirmInsert = (size: ImageDisplaySize | null, placement: ImagePlacement) => {
    if (!pendingInsertImages?.length) return;
    insertImagesIntoMarkdown(pendingInsertImages, size, placement);
    toast.success(
      pendingInsertImages.length === 1
        ? "Inserted image."
        : `Inserted ${pendingInsertImages.length} images.`
    );
    setPendingInsertImages(null);
  };

  const openResizeForIndex = (index: number) => {
    const images = findMarkdownImages(form.markdown);
    if (!images[index]) {
      toast.error("Place the cursor on an image, or click one in the preview.");
      return;
    }
    setResizeImageIndex(index);
  };

  const handlePreviewImageSelect = (src: string, index: number | null) => {
    if (index !== null && findMarkdownImages(form.markdown)[index]) {
      setResizeImageIndex(index);
      return;
    }
    const fallback = findMarkdownImageIndex(form.markdown, src, 0);
    if (fallback === -1) {
      toast.error("Could not find that image in the markdown.");
      return;
    }
    setResizeImageIndex(fallback);
  };

  const handleResizeToolbar = () => {
    rememberMarkdownSelection();
    const cursor = savedSelectionRef.current.start;
    openResizeForIndex(findMarkdownImageIndexAtCursor(form.markdown, cursor));
  };

  const handleConfirmResize = (size: ImageDisplaySize | null, placement: ImagePlacement) => {
    if (resizeImageIndex === null) return;
    setForm((prev) => {
      const resized = replaceMarkdownImage(prev.markdown, resizeImageIndex, { size });
      return {
        ...prev,
        markdown: setMarkdownImagePlacement(resized, resizeImageIndex, placement)
      };
    });
    setResizeImageIndex(null);
    toast.success("Image updated.");
  };

  return (
    <div className="flex flex-col gap-6">
      <section className={`${cardClass} flex flex-col gap-4`}>
        <h2 className="m-0 text-chestnut dark:text-dark-text">{editingId ? "Edit Post" : "Create Post"}</h2>
        <label className={labelClass}>Title</label>
        <input
          className={inputClass}
          value={form.title}
          onChange={(e) => {
            const title = e.target.value;
            setForm((prev) => ({
              ...prev,
              title,
              slug: editingId ? prev.slug : slugify(title)
            }));
          }}
          placeholder="Post title"
        />
        <label className={labelClass}>Slug</label>
        <input
          className={inputClass}
          value={form.slug}
          onChange={(e) => setForm({ ...form, slug: e.target.value })}
          placeholder="post-url-slug"
        />
        <label className={labelClass}>Summary</label>
        <textarea
          className={inputClass}
          value={form.summary}
          onChange={(e) => setForm({ ...form, summary: e.target.value })}
          placeholder="Brief summary of the post"
          rows={2}
        />
        <label htmlFor="post-markdown" className={labelClass}>
          Content (Markdown)
        </label>
        <MarkdownToolbar textareaRef={markdownRef} disabled={loading}>
          <button
            type="button"
            onClick={() => {
              rememberMarkdownSelection();
              inlineUploadInputRef.current?.click();
            }}
            className="rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
            disabled={uploadingInline || loading}
          >
            {uploadingInline ? "Uploading..." : "Upload & Insert Image"}
          </button>
          <button
            type="button"
            onClick={() => {
              rememberMarkdownSelection();
              setMediaPickerMode("insert");
              setIsMediaModalOpen(true);
            }}
            className="rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
            disabled={loading}
          >
            Insert Image
          </button>
          <button
            type="button"
            onClick={handleResizeToolbar}
            className="rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
            disabled={loading}
          >
            Resize Image
          </button>
          <button
            type="button"
            onClick={() => setIsAlbumModalOpen(true)}
            className="rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
            disabled={loading}
          >
            Insert Album
          </button>
        </MarkdownToolbar>
        <input
          ref={inlineUploadInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleUploadAndInsert}
          disabled={uploadingInline || loading}
        />
        <input
          ref={replaceUploadInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleReplaceUpload}
          disabled={uploadingInline || loading}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <textarea
            id="post-markdown"
            ref={markdownRef}
            className={inputClass}
            rows={12}
            value={form.markdown}
            onChange={(e) => setForm({ ...form, markdown: e.target.value })}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              const format = getShortcutFormat(event);
              if (!format) return;
              event.preventDefault();
              applyMarkdownFormat(event.currentTarget, format);
            }}
            placeholder="Write your post content in markdown..."
          />
          <div className="rounded-lg border border-desert-tan-dark bg-white px-3 py-2.5 dark:border-dark-muted dark:bg-dark-bg">
            <p className="mb-2 text-xs font-medium text-olive dark:text-dark-muted">Preview</p>
            <div className="max-h-[32rem] overflow-y-auto">
              {form.markdown ? (
                <MarkdownPreview
                  markdown={form.markdown}
                  onImageSelect={({ src, index }) => handlePreviewImageSelect(src, index)}
                />
              ) : (
                <p className="text-olive dark:text-dark-muted">Preview will appear here...</p>
              )}
            </div>
          </div>
        </div>
        <p className="text-xs text-olive dark:text-dark-muted">
          Images can be full width or resized. Choose Inline with text to place a smaller image beside the previous paragraph. Click an image in the preview to change its size or replace the file. Sized images are stored as markdown like <code>![alt](url =400)</code>.
        </p>

        <div className="grid gap-4 md:grid-cols-2 mt-2">
          <div>
            <label className={labelClass}>Status</label>
            <select
              className={inputClass}
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Publish Date (Local Time)</label>
            <input
              type="datetime-local"
              className={inputClass}
              value={form.published_at}
              onChange={(e) => setForm({ ...form, published_at: e.target.value })}
            />
            <p className="mt-1 text-xs text-olive dark:text-dark-muted">
              Set a future date with &apos;Published&apos; status to schedule.
            </p>
          </div>
        </div>

        <div className="mt-4 border-t border-desert-tan-dark pt-4 dark:border-dark-muted">
          <h3 className="text-sm font-semibold text-chestnut-dark dark:text-dark-text mb-3">Custom Fields (Metadata)</h3>
          <div className="flex flex-col gap-2">
            {Object.entries(form.metadata).map(([key, val]) => (
              <div key={key} className="flex items-center gap-2">
                <input className={`${inputClass} !py-1.5`} value={key} disabled />
                <input className={`${inputClass} !py-1.5`} value={val} disabled />
                <button
                  type="button"
                  onClick={() => removeMetadata(key)}
                  className="rounded px-2 text-copper hover:bg-copper/10"
                >
                  ✕
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2 mt-2">
              <datalist id="meta-key-suggestions">
                {POST_SEO_META_KEYS.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
              <input
                className={`${inputClass} !py-1.5`}
                placeholder="Key (e.g., seo_title)"
                list="meta-key-suggestions"
                value={newMetaKey}
                onChange={(e) => setNewMetaKey(e.target.value)}
              />
              <input
                className={`${inputClass} !py-1.5`}
                placeholder="Value"
                value={newMetaValue}
                onChange={(e) => setNewMetaValue(e.target.value)}
              />
              <button
                type="button"
                className="rounded-lg bg-olive px-3 py-1.5 text-sm text-white transition hover:bg-olive-dark"
                onClick={addMetadata}
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {error && <p className="text-copper text-sm dark:text-copper-light">{error}</p>}
        <div className="flex flex-wrap gap-3 mt-4">
          <button
            className="rounded-lg bg-chestnut px-4 py-2.5 text-desert-tan transition hover:bg-chestnut-dark disabled:opacity-60 dark:text-dark-text"
            disabled={loading}
            onClick={handleSubmit}
          >
            {loading ? "Saving..." : editingId ? "Update Post" : "Create Post"}
          </button>
          {editingId && (
            <button
              className="rounded-lg border border-chestnut bg-transparent px-4 py-2.5 text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
              onClick={handleCancel}
            >
              Cancel
            </button>
          )}
        </div>
      </section>

      <AdminPostsList
        posts={posts}
        editingId={editingId}
        loadingEdit={loadingEdit}
        cardClass={cardClass}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <AlbumSelectModal
        isOpen={isAlbumModalOpen}
        onClose={() => setIsAlbumModalOpen(false)}
        onSelect={handleAlbumSelect}
      />

      {pendingInsertImages?.length ? (
        <PostImageOptionsModal
          isOpen
          mode="insert"
          previewUrl={pendingInsertImages[0]?.previewUrl}
          previewAlt={pendingInsertImages[0]?.alt}
          imageCount={pendingInsertImages.length}
          initialSize={null}
          initialPlacement="block"
          onClose={() => setPendingInsertImages(null)}
          onConfirm={({ size, placement }) => handleConfirmInsert(size, placement)}
        />
      ) : null}

      {resizeImageIndex !== null ? (
        <PostImageOptionsModal
          isOpen
          mode="resize"
          previewUrl={findMarkdownImages(form.markdown)[resizeImageIndex]?.url}
          previewAlt={findMarkdownImages(form.markdown)[resizeImageIndex]?.alt}
          initialSize={findMarkdownImages(form.markdown)[resizeImageIndex]?.size ?? null}
          initialPlacement={detectMarkdownImagePlacement(form.markdown, resizeImageIndex)}
          onClose={() => setResizeImageIndex(null)}
          onConfirm={({ size, placement }) => handleConfirmResize(size, placement)}
          onReplaceUpload={() => replaceUploadInputRef.current?.click()}
          onReplaceFromLibrary={() => {
            setMediaPickerMode("replace");
            setIsMediaModalOpen(true);
          }}
        />
      ) : null}

      {isMediaModalOpen && (
        <MediaSelectModal
          isOpen={isMediaModalOpen}
          selectionMode={mediaPickerMode === "replace" ? "single" : "multiple"}
          onClose={() => setIsMediaModalOpen(false)}
          onSelect={handleLibrarySelect}
        />
      )}
    </div>
  );
}
