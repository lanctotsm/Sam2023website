import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AlbumDetailsSection from "./AlbumDetailsSection";

const form = {
  title: "Sample Album",
  slug: "sample-album",
  description: "Starter album for local testing."
};

describe("AlbumDetailsSection", () => {
  it("renders the album fields", () => {
    const html = renderToStaticMarkup(
      createElement(AlbumDetailsSection, {
        form,
        saving: false,
        error: "",
        onFormChange: () => {},
        onSave: () => {}
      })
    );
    expect(html).toContain("Album Details");
    expect(html).toContain('value="Sample Album"');
    expect(html).toContain('value="sample-album"');
    expect(html).toContain("Starter album for local testing.");
    expect(html).toContain("Save details");
  });

  it("shows the saving state and an error", () => {
    const html = renderToStaticMarkup(
      createElement(AlbumDetailsSection, {
        form,
        saving: true,
        error: "Failed to save album",
        onFormChange: () => {},
        onSave: () => {}
      })
    );
    expect(html).toContain("Saving...");
    expect(html).toContain('disabled=""');
    expect(html).toContain("Failed to save album");
  });
});
