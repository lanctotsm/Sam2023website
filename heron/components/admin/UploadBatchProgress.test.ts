import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import UploadBatchProgress from "./UploadBatchProgress";

function render(props: {
  completed: number;
  total: number;
  currentPercent: number;
  itemLabel?: string;
}) {
  return renderToStaticMarkup(createElement(UploadBatchProgress, props));
}

describe("UploadBatchProgress", () => {
  it("hides the batch bar for a single file", () => {
    expect(render({ completed: 0, total: 1, currentPercent: 40 })).toBe("");
    expect(render({ completed: 0, total: 0, currentPercent: 0 })).toBe("");
  });

  it("shows overall progress for the current file in a batch", () => {
    const html = render({ completed: 0, total: 3, currentPercent: 50 });
    expect(html).toContain("Uploading 1 of 3 photos...");
    expect(html).toContain("17%");
    expect(html).toContain('aria-label="Batch upload progress, 17%"');
    expect(html).toContain('aria-valuenow="17"');
    expect(html).toContain("width:17%");
  });

  it("keeps climbing after earlier files finish", () => {
    const html = render({ completed: 1, total: 3, currentPercent: 0 });
    expect(html).toContain("Uploading 2 of 3 photos...");
    expect(html).toContain("33%");
    expect(html).toContain('aria-valuenow="33"');
  });

  it("caps the label at the last file when the batch is complete", () => {
    const html = render({ completed: 3, total: 3, currentPercent: 0 });
    expect(html).toContain("Uploading 3 of 3 photos...");
    expect(html).toContain("100%");
  });

  it("uses a custom item label", () => {
    const html = render({
      completed: 0,
      total: 2,
      currentPercent: 0,
      itemLabel: "image"
    });
    expect(html).toContain("Uploading 1 of 2 images...");
  });
});
