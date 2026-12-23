"use client";

import { useMemo, useRef, useState, type ChangeEvent, type RefObject } from "react";
import { toast } from "sonner";
import { uploadImages, type Image as ImageMeta } from "@/lib/api";
import { buildImageUrl, buildThumbUrl } from "@/lib/images";
import {
  buildInsertedImageMarkdown,
  detectMarkdownImagePlacement,
  findMarkdownImageIndexAtCursor,
  findMarkdownImages,
  insertImageMarkdown,
  replaceMarkdownImage,
  setMarkdownImagePlacement,
  type MarkdownImageMatch
} from "@/lib/markdown-images";
import { MAX_UPLOAD_FILES } from "@/lib/upload-limits";
import type { MarkdownImageSelection } from "@/components/MarkdownPreview";
import MediaSelectModal from "@/components/admin/MediaSelectModal";
import PostImageOptionsModal, { type PostImageOptionsValue } from "@/components/admin/PostImageOptionsModal";

type PendingInsertImage = {
  id: number;
  url: string;
  alt: string;
  previewUrl: string;
};

type ResizeSelection = {
  index: number;
  markdown: string;
  image: MarkdownImageMatch;
};

type PostEditorImagesOptions = {
  markdown: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  updateMarkdown: (update: (markdown: string) => string) => void;
  attachImages: (imageIds: number[]) => void;
  onError: (message: string) => void;
};

function toPendingInsertImage(image: ImageMeta): PendingInsertImage {
  return {
    id: image.id,
    url: buildImageUrl(image.s3_key),
    alt: image.alt_text || image.caption || image.name || "Image",
    previewUrl: buildThumbUrl(image)
  };
}

async function uploadImageFile(file: File): Promise<ImageMeta[]> {
  const formData = new FormData();
  formData.append("files", file);
  return (await uploadImages(formData)).images;
}

export function usePostEditorImages({
  markdown,
  textareaRef,
  updateMarkdown,
  attachImages,
  onError
}: PostEditorImagesOptions) {
  const [uploading, setUploading] = useState(false);
  const [pendingInsert, setPendingInsert] = useState<PendingInsertImage[]>([]);
  const [resizeSelection, setResizeSelection] = useState<ResizeSelection | null>(null);
  const [pickerMode, setPickerMode] = useState<"insert" | "replace" | null>(null);
  const inlineInput = useRef<HTMLInputElement>(null);
  const replacementInput = useRef<HTMLInputElement>(null);
  const savedSelection = useRef({ start: 0, end: 0 });

  const resizeDialog = useMemo(() => {
    if (!resizeSelection) return null;
    const image = markdown === resizeSelection.markdown
      ? resizeSelection.image
      : findMarkdownImages(markdown)[resizeSelection.index];
    return { image, initialPlacement: detectMarkdownImagePlacement(markdown, image) };
  }, [markdown, resizeSelection]);

  const rememberSelection = () => {
    const textarea = textareaRef.current;
    savedSelection.current = {
      start: textarea?.selectionStart ?? markdown.length,
      end: textarea?.selectionEnd ?? markdown.length
    };
  };

  const reportUploadError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    onError(message);
    toast.error(message);
  };

  const uploadAndInsert = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    setUploading(true);
    try {
      if (files.length > MAX_UPLOAD_FILES) {
        throw new Error(`Too many files selected. Upload ${MAX_UPLOAD_FILES} images or fewer at a time.`);
      }
      const uploadedImages: ImageMeta[] = [];
      for (const file of files) {
        const images = await uploadImageFile(file);
        uploadedImages.push(...images);
      }
      setPendingInsert(uploadedImages.map(toPendingInsertImage));
    } catch (error) {
      reportUploadError(error, "Failed to upload image");
    } finally {
      setUploading(false);
    }
  };

  const replaceImage = (image: ImageMeta) => {
    if (!resizeSelection) return;
    const url = buildImageUrl(image.s3_key);
    updateMarkdown((current) => replaceMarkdownImage(current, resizeSelection.index, { url }));
    attachImages([image.id]);
    toast.success("Image replaced.");
  };

  const uploadReplacement = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !resizeSelection) return;

    setUploading(true);
    try {
      const [image] = await uploadImageFile(file);
      if (!image) throw new Error("Upload did not return an image");
      replaceImage(image);
    } catch (error) {
      reportUploadError(error, "Failed to replace image");
    } finally {
      setUploading(false);
    }
  };

  const selectFromLibrary = (images: ImageMeta[]) => {
    setPickerMode(null);
    if (pickerMode === "replace") {
      if (images.length !== 1) {
        toast.error("Choose one image to replace the current picture.");
        return;
      }
      replaceImage(images[0]);
      return;
    }
    setPendingInsert(images.map(toPendingInsertImage));
  };

  const confirmInsert = ({ size, placement }: PostImageOptionsValue) => {
    if (pendingInsert.length === 0) return;
    const snippet = buildInsertedImageMarkdown(
      pendingInsert.map((image) => ({ alt: image.alt, url: image.url, size })),
      placement
    );
    const { start, end } = savedSelection.current;
    updateMarkdown((current) => {
      const inserted = insertImageMarkdown(current, start, end, snippet, placement);
      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.focus();
        textarea.selectionStart = inserted.cursor;
        textarea.selectionEnd = inserted.cursor;
      });
      return inserted.value;
    });
    attachImages(pendingInsert.map((image) => image.id));
    toast.success(
      pendingInsert.length === 1
        ? "Inserted image."
        : `Inserted ${pendingInsert.length} images.`
    );
    setPendingInsert([]);
  };

  const selectPreviewImage = ({ src, index }: MarkdownImageSelection) => {
    const images = findMarkdownImages(markdown);
    const target = index !== null && images[index]
      ? index
      : images.findIndex((image) => image.url === src);
    if (target === -1) {
      toast.error("Could not find that image in the markdown.");
      return;
    }
    setResizeSelection({ index: target, markdown, image: images[target] });
  };

  const resizeAtCursor = () => {
    rememberSelection();
    const images = findMarkdownImages(markdown);
    const index = findMarkdownImageIndexAtCursor(markdown, savedSelection.current.start, images);
    if (index === -1) {
      toast.error("Place the cursor on an image, or click one in the preview.");
      return;
    }
    setResizeSelection({ index, markdown, image: images[index] });
  };

  const confirmResize = ({ size, placement }: PostImageOptionsValue) => {
    if (!resizeSelection) return;
    updateMarkdown((current) => {
      const resized = replaceMarkdownImage(current, resizeSelection.index, { size });
      return setMarkdownImagePlacement(resized, resizeSelection.index, placement);
    });
    setResizeSelection(null);
    toast.success("Image updated.");
  };

  const openInlineUpload = () => {
    rememberSelection();
    inlineInput.current?.click();
  };

  const openInsertLibrary = () => {
    rememberSelection();
    setPickerMode("insert");
  };

  return {
    selectPreviewImage,
    actions: { uploading, openInlineUpload, openInsertLibrary, resizeAtCursor },
    dialogs: {
      uploading,
      pendingInsert,
      resize: resizeDialog,
      pickerMode,
      inlineInput,
      replacementInput,
      uploadAndInsert,
      uploadReplacement,
      selectFromLibrary,
      confirmInsert,
      confirmResize,
      closeInsert: () => setPendingInsert([]),
      closeResize: () => setResizeSelection(null),
      closeLibrary: () => setPickerMode(null),
      openReplacementUpload: () => replacementInput.current?.click(),
      openReplacementLibrary: () => setPickerMode("replace")
    }
  };
}

type EditorImages = ReturnType<typeof usePostEditorImages>;

const imageActionClass = "rounded-lg border border-chestnut bg-transparent px-3 py-1.5 text-sm text-chestnut transition hover:bg-chestnut/5 dark:border-dark-text dark:text-dark-text dark:hover:bg-dark-bg";

export function PostEditorImageActions({
  actions,
  disabled
}: {
  actions: EditorImages["actions"];
  disabled: boolean;
}) {
  return (
    <>
      <button
        type="button"
        onClick={actions.openInlineUpload}
        className={imageActionClass}
        disabled={actions.uploading || disabled}
      >
        {actions.uploading ? "Uploading..." : "Upload & Insert Image"}
      </button>
      <button type="button" onClick={actions.openInsertLibrary} className={imageActionClass} disabled={disabled}>
        Insert Image
      </button>
      <button type="button" onClick={actions.resizeAtCursor} className={imageActionClass} disabled={disabled}>
        Resize Image
      </button>
    </>
  );
}

export function PostEditorImageDialogs({
  dialogs,
  disabled
}: {
  dialogs: EditorImages["dialogs"];
  disabled: boolean;
}) {
  const { inlineInput, replacementInput } = dialogs;
  const firstInsert = dialogs.pendingInsert[0];
  const fileInputsDisabled = dialogs.uploading || disabled;

  return (
    <>
      <input
        ref={inlineInput}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={dialogs.uploadAndInsert}
        disabled={fileInputsDisabled}
      />
      <input
        ref={replacementInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={dialogs.uploadReplacement}
        disabled={fileInputsDisabled}
      />

      {firstInsert && (
        <PostImageOptionsModal
          isOpen
          mode="insert"
          previewUrl={firstInsert.previewUrl}
          previewAlt={firstInsert.alt}
          imageCount={dialogs.pendingInsert.length}
          onClose={dialogs.closeInsert}
          onConfirm={dialogs.confirmInsert}
        />
      )}
      {dialogs.resize && (
        <PostImageOptionsModal
          isOpen
          mode="resize"
          previewUrl={dialogs.resize.image?.url}
          previewAlt={dialogs.resize.image?.alt}
          initialSize={dialogs.resize.image?.size}
          initialPlacement={dialogs.resize.initialPlacement}
          onClose={dialogs.closeResize}
          onConfirm={dialogs.confirmResize}
          onReplaceUpload={dialogs.openReplacementUpload}
          onReplaceFromLibrary={dialogs.openReplacementLibrary}
        />
      )}
      {dialogs.pickerMode && (
        <MediaSelectModal
          isOpen
          selectionMode={dialogs.pickerMode === "replace" ? "single" : "multiple"}
          onClose={dialogs.closeLibrary}
          onSelect={dialogs.selectFromLibrary}
        />
      )}
    </>
  );
}
