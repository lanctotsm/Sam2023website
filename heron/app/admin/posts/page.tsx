"use client";

import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { Post } from "@/lib/api";
import { apiFetch, createPost, uploadImages } from "@/lib/api";
import { slugify } from "@/lib/slug";
import { POST_SEO_META_KEYS } from "@/lib/post-seo";
import { parseId } from "@/lib/parse-id";
import {
  adminCardClass as cardClass,
  adminInputClass as inputClass,
  adminLabelClass as labelClass
} from "@/lib/admin-ui";
import { buildImageUrl } from "@/lib/images";
import { MAX_UPLOAD_FILES } from "@/lib/upload-limits";
import AlbumSelectModal from "@/components/AlbumSelectModal";
import MarkdownPreview from "@/components/MarkdownPreview";
import AdminPostsList from "@/components/admin/AdminPostsList";
import MarkdownToolbar, { applyMarkdownFormat, getShortcutFormat } from "@/components/admin/MarkdownToolbar";
import PostPublishControls from "@/components/admin/PostPublishControls";
import {
  inferPublishTiming,
  isLivePost,
  publishSuccessMessage,
  resolvePublishFields,
  toDateTimeLocal,
  type PublishChoice,
  type PublishTiming
} from "@/lib/post-publish";

const emptyPost = {
  title: "",
  slug: "",
  summary: "",
  markdown: "",
  metadata: {} as Record<string, string>
};

export default function AdminPostsPage() {
  const searchParams = useSearchParams();
  const [posts, setPosts] = useState<Post[]>([]);
  const [form, setForm] = useState(emptyPost);
  const [publishTiming, setPublishTiming] = useState<PublishTiming>("now");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [existingStatus, setExistingStatus] = useState<string | null>(null);
  const [existingPublishedAt, setExistingPublishedAt] = useState<string | null>(null);
  const [ownedImageIds, setOwnedImageIds] = useState<number[] | null>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [uploadingInline, setUploadingInline] = useState(false);
  const [error, setError] = useState("");
  const [isAlbumModalOpen, setIsAlbumModalOpen] = useState(false);
  const markdownRef = useRef<HTMLTextAreaElement>(null);
  const inlineUploadInputRef = useRef<HTMLInputElement>(null);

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

  const resetEditor = () => {
    setEditingId(null);
    setForm(emptyPost);
    setPublishTiming("now");
    setScheduledLocal("");
    setExistingStatus(null);
    setExistingPublishedAt(null);
    setOwnedImageIds([]);
    setError("");
    setNewMetaKey("");
    setNewMetaValue("");
  };

  const savePost = async (choice: PublishChoice) => {
    const resolved = resolvePublishFields({
      choice,
      scheduledLocal,
      existingStatus,
      existingPublishedAt
    });
    if (!resolved.ok) {
      setError(resolved.error);
      toast.error(resolved.error);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const payload = {
        ...form,
        status: resolved.status,
        published_at: resolved.publishedAt,
        inline_image_ids: ownedImageIds || []
      };

      if (editingId) {
        const updated = await apiFetch<Post>(`/posts/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        setPosts((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
      } else {
        const created = await createPost(payload);
        setPosts((prev) => [created, ...prev]);
      }
      toast.success(publishSuccessMessage(choice, resolved.publishedAt));
      resetEditor();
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
      const timing = inferPublishTiming(fullPost.status, fullPost.published_at);
      setForm({
        title: fullPost.title,
        slug: fullPost.slug,
        summary: fullPost.summary || "",
        markdown: fullPost.markdown,
        metadata: fullPost.metadata || {}
      });
      setPublishTiming(timing);
      setScheduledLocal(timing === "future" ? toDateTimeLocal(fullPost.published_at) : "");
      setExistingStatus(fullPost.status);
      setExistingPublishedAt(fullPost.published_at || null);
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
    resetEditor();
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
      const uploadedImages: Awaited<ReturnType<typeof uploadImages>>["images"] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append("files", file);
        const uploaded = await uploadImages(formData);
        uploadedImages.push(...uploaded.images);
      }
      const markdownSnippets = uploadedImages.map((image) => {
        const alt = image.alt_text || image.caption || image.name || "Image";
        const url = buildImageUrl(image.s3_key);
        return `![${alt}](${url})`;
      });
      const combined = markdownSnippets.join("\n\n");
      insertMarkdownAtCursor(combined);
      setOwnedImageIds((prev) => {
        const base = prev || [];
        const incoming = uploadedImages.map((img) => img.id);
        return Array.from(new Set([...base, ...incoming]));
      });
      toast.success(`Inserted ${uploadedImages.length} image markdown link(s).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to upload image";
      setError(msg);
      toast.error(msg);
    } finally {
      setUploadingInline(false);
    }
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
            onClick={() => inlineUploadInputRef.current?.click()}
            className="rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
            disabled={uploadingInline || loading}
          >
            {uploadingInline ? "Uploading..." : "Upload & Insert Image"}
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
            <div className="max-h-[280px] overflow-y-auto">
              {form.markdown ? (
                <MarkdownPreview markdown={form.markdown} />
              ) : (
                <p className="text-olive dark:text-dark-muted">Preview will appear here...</p>
              )}
            </div>
          </div>
        </div>

        <PostPublishControls
          timing={publishTiming}
          scheduledLocal={scheduledLocal}
          currentlyLive={isLivePost(existingStatus || "", existingPublishedAt)}
          existingPublishedAt={existingPublishedAt}
          disabled={loading}
          onTimingChange={setPublishTiming}
          onScheduledLocalChange={setScheduledLocal}
        />

        {error && <p className="text-copper text-sm dark:text-copper-light">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-lg bg-chestnut px-4 py-2.5 text-desert-tan transition hover:bg-chestnut-dark disabled:opacity-60 dark:text-dark-text"
            disabled={loading}
            onClick={() => savePost(publishTiming)}
          >
            {loading ? "Saving..." : "Post"}
          </button>
          <button
            type="button"
            className="rounded-lg border border-chestnut bg-transparent px-4 py-2.5 text-chestnut transition hover:bg-chestnut/5 disabled:opacity-60 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
            disabled={loading}
            onClick={() => savePost("draft")}
          >
            Save as Draft
          </button>
          {editingId && existingStatus !== "archived" && (
            <button
              type="button"
              className="rounded-lg border border-desert-tan-dark bg-transparent px-4 py-2.5 text-olive transition hover:bg-desert-tan/40 disabled:opacity-60 dark:border-dark-muted dark:text-dark-muted dark:hover:bg-dark-bg"
              disabled={loading}
              onClick={() => savePost("archived")}
            >
              Archive
            </button>
          )}
          {editingId && (
            <button
              type="button"
              className="rounded-lg border border-chestnut bg-transparent px-4 py-2.5 text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg"
              onClick={handleCancel}
            >
              Cancel
            </button>
          )}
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
    </div>
  );
}
