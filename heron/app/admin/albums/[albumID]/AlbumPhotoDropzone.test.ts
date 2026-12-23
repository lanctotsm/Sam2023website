import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AlbumPhotoDropzone from "./AlbumPhotoDropzone";

function render(extracting: boolean) {
  return renderToStaticMarkup(
    createElement(AlbumPhotoDropzone, {
      extracting,
      onDrop: () => {},
      onDragOver: () => {},
      onFileChange: () => {}
    })
  );
}

describe("AlbumPhotoDropzone", () => {
  it("invites a drag-and-drop or browse selection", () => {
    const html = render(false);
    expect(html).toContain("Drag and drop images or zip here, or click to browse");
    expect(html).toContain('aria-label="Select photos or zip file"');
    expect(html).toContain('accept="image/*,.zip"');
    expect(html).toContain("multiple");
  });

  it("shows zip extraction status", () => {
    const html = render(true);
    expect(html).toContain("Extracting images from zip...");
    expect(html).not.toContain("Drag and drop images or zip here, or click to browse");
  });
});
