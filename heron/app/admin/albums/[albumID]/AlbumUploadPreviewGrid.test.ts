import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AlbumUploadPreviewGrid from "./AlbumUploadPreviewGrid";
import type { PendingFile, UploadingFile } from "./album-upload-types";

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) =>
    createElement("img", { src, alt })
}));

const pendingFile: PendingFile = {
  id: "pending-1",
  file: new File(["one"], "one.jpg", { type: "image/jpeg" }),
  preview: "blob:preview-1"
};

const uploadingFiles: UploadingFile[] = [
  {
    id: "upload-1",
    file: new File(["one"], "one.jpg", { type: "image/jpeg" }),
    progress: 100
  },
  {
    id: "upload-2",
    file: new File(["two"], "two.jpg", { type: "image/jpeg" }),
    progress: 40
  }
];

describe("AlbumUploadPreviewGrid", () => {
  it("renders nothing when there are no pending or uploading files", () => {
    const html = renderToStaticMarkup(
      createElement(AlbumUploadPreviewGrid, {
        pendingFiles: [],
        uploadingFiles: [],
        onRemovePending: () => {}
      })
    );
    expect(html).toBe("");
  });

  it("shows pending previews with a remove control", () => {
    const html = renderToStaticMarkup(
      createElement(AlbumUploadPreviewGrid, {
        pendingFiles: [pendingFile],
        uploadingFiles: [],
        onRemovePending: () => {}
      })
    );
    expect(html).toContain('src="blob:preview-1"');
    expect(html).toContain('aria-label="Remove"');
  });

  it("shows a progress card for each uploading photo", () => {
    const html = renderToStaticMarkup(
      createElement(AlbumUploadPreviewGrid, {
        pendingFiles: [],
        uploadingFiles,
        onRemovePending: () => {}
      })
    );
    expect(html).toContain("100%");
    expect(html).toContain("40%");
    expect(html).toContain('aria-label="Photo upload progress, 100%"');
    expect(html).toContain('aria-label="Photo upload progress, 40%"');
    expect(html).toContain("width:40%");
  });
});
