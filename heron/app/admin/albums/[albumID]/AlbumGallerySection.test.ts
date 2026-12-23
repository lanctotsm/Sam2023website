import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SortableImage } from "@/components/SortableImageGrid";
import AlbumGallerySection from "./AlbumGallerySection";

vi.mock("@/components/SortableImageGrid", () => ({
  default: ({ images }: { images: SortableImage[] }) =>
    createElement("div", null, `grid:${images.length}`)
}));

const image: SortableImage = {
  id: 21,
  s3_key: "uploads/gallery.jpg",
  created_at: "2026-12-23T00:00:00.000Z"
};

function render(overrides: Partial<Parameters<typeof AlbumGallerySection>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(AlbumGallerySection, {
      images: [],
      metrics: null,
      pendingCount: 0,
      uploadingCount: 0,
      selectedIds: new Set<number>(),
      selectionEpoch: 0,
      bulkDeleting: false,
      onSelectAll: () => {},
      onClearSelection: () => {},
      onBulkDelete: () => {},
      onReorder: () => {},
      onEdit: () => {},
      onSelectionChange: () => {},
      onOpenUpload: () => {},
      ...overrides
    })
  );
}

describe("AlbumGallerySection", () => {
  it("shows the empty state when the album has no photos or uploads", () => {
    const html = render();
    expect(html).toContain("No images in this album yet.");
    expect(html).toContain("Upload your first photo");
    expect(html).not.toContain("grid:");
  });

  it("keeps the gallery visible while photos are pending or uploading", () => {
    expect(render({ pendingCount: 2 })).toContain("grid:0");
    expect(render({ uploadingCount: 1 })).toContain("grid:0");
    expect(render({ pendingCount: 2 })).not.toContain("No images in this album yet.");
  });

  it("renders the sortable grid and selection actions", () => {
    const html = render({
      images: [image],
      selectedIds: new Set([21])
    });
    expect(html).toContain("Gallery Arrangement (1)");
    expect(html).toContain("grid:1");
    expect(html).toContain("Select all");
    expect(html).toContain("Clear");
    expect(html).toContain("1 selected");
    expect(html).toContain("Delete 1");
  });

  it("shows the bulk deleting state", () => {
    const html = render({
      images: [image],
      selectedIds: new Set([21]),
      bulkDeleting: true
    });
    expect(html).toContain("Deleting…");
    expect(html).toContain('disabled=""');
  });
});
