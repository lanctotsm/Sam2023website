import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Image as ImageMeta } from "@/lib/api";
import AlbumLinkExistingSection from "./AlbumLinkExistingSection";

const images: ImageMeta[] = [
  {
    id: 11,
    s3_key: "uploads/named.jpg",
    name: "Named photo",
    created_at: "2026-12-23T00:00:00.000Z"
  },
  {
    id: 12,
    s3_key: "uploads/captioned.jpg",
    caption: "Captioned photo",
    created_at: "2026-12-23T00:00:00.000Z"
  },
  {
    id: 13,
    s3_key: "uploads/fallback.jpg",
    created_at: "2026-12-23T00:00:00.000Z"
  }
];

function render(overrides: Partial<Parameters<typeof AlbumLinkExistingSection>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(AlbumLinkExistingSection, {
      open: true,
      onToggle: () => {},
      allImages: images,
      selectedImage: null,
      sortOrder: 0,
      linking: false,
      onSelectImage: () => {},
      onSortOrderChange: () => {},
      onLink: () => {},
      ...overrides
    })
  );
}

describe("AlbumLinkExistingSection", () => {
  it("hides the picker until the section is opened", () => {
    const html = render({ open: false });
    expect(html).toContain("Link Existing Assets");
    expect(html).toContain('aria-label="Show Gallery Picker"');
    expect(html).not.toContain("Choose an image from vault...");
  });

  it("labels images by name, then caption, then storage key", () => {
    const html = render();
    expect(html).toContain("Named photo");
    expect(html).toContain("Captioned photo");
    expect(html).toContain("uploads/fallback.jpg");
    expect(html).toContain("Link Image to Album");
  });

  it("disables linking until an image is selected", () => {
    expect(render({ selectedImage: null })).toContain('disabled=""');
    expect(render({ selectedImage: 11 })).not.toContain('disabled=""');
  });

  it("shows the linking state", () => {
    const html = render({ selectedImage: 11, linking: true });
    expect(html).toContain("Linking...");
    expect(html).toContain('disabled=""');
  });
});
