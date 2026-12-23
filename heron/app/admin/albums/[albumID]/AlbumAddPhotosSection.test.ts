import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AlbumAddPhotosSection from "./AlbumAddPhotosSection";
import type { BatchUpload, PendingFile, UploadingFile } from "./album-upload-types";

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) =>
    createElement("img", { src, alt })
}));

const pendingFiles: PendingFile[] = [
  {
    id: "pending-1",
    file: new File(["one"], "one.jpg", { type: "image/jpeg" }),
    preview: "blob:preview-1"
  },
  {
    id: "pending-2",
    file: new File(["two"], "two.jpg", { type: "image/jpeg" }),
    preview: "blob:preview-2"
  },
  {
    id: "pending-3",
    file: new File(["three"], "three.jpg", { type: "image/jpeg" }),
    preview: "blob:preview-3"
  }
];

const uploadingFiles: UploadingFile[] = pendingFiles.map((pending, index) => ({
  id: `${pending.id}-uploading`,
  file: pending.file,
  progress: index === 0 ? 50 : 0
}));

const noop = () => {};

function render(overrides: Partial<Parameters<typeof AlbumAddPhotosSection>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(AlbumAddPhotosSection, {
      open: true,
      onToggle: noop,
      extracting: false,
      pendingFiles: [],
      uploadingFiles: [],
      batchUpload: null,
      uploadError: "",
      onDrop: noop,
      onDragOver: noop,
      onFileChange: noop,
      onRemovePending: noop,
      onUpload: noop,
      ...overrides
    })
  );
}

describe("AlbumAddPhotosSection", () => {
  it("hides the dropzone until the section is opened", () => {
    const html = render({ open: false });
    expect(html).toContain("Add Photos");
    expect(html).toContain('aria-label="Show Upload Options"');
    expect(html).not.toContain("Drag and drop images or zip here, or click to browse");
  });

  it("shows the drag-and-drop control when opened", () => {
    const html = render({ open: true });
    expect(html).toContain('aria-label="Hide"');
    expect(html).toContain("Drag and drop images or zip here, or click to browse");
  });

  it("shows the upload button for pending photos", () => {
    const html = render({ pendingFiles });
    expect(html).toContain("Upload 3 photo(s)");
    expect(html).toContain('src="blob:preview-1"');
  });

  it("shows batch progress together with per-photo progress", () => {
    const batchUpload: BatchUpload = { completed: 0, total: 3, currentPercent: 50 };
    const html = render({ uploadingFiles, batchUpload });
    expect(html).toContain("Uploading 1 of 3 photos...");
    expect(html).toContain('aria-label="Batch upload progress, 17%"');
    expect(html).toContain('aria-label="Photo upload progress, 50%"');
    expect(html).toContain('aria-label="Photo upload progress, 0%"');
  });

  it("does not show a batch bar while a single photo uploads", () => {
    const html = render({
      uploadingFiles: [uploadingFiles[0]],
      batchUpload: { completed: 0, total: 1, currentPercent: 50 }
    });
    expect(html).not.toContain("Uploading 1 of 1");
    expect(html).not.toContain("Batch upload progress");
    expect(html).toContain('aria-label="Photo upload progress, 50%"');
  });

  it("shows an upload error", () => {
    const html = render({ uploadError: "Upload failed" });
    expect(html).toContain("Upload failed");
  });
});
