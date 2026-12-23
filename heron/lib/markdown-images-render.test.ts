import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parseShortcodes } from "./shortcodes-parser";

function renderMarkdown(markdown: string) {
  return renderToStaticMarkup(
    createElement("div", null, parseShortcodes(markdown, () => null))
  );
}

describe("markdown image rendering", () => {
  it("renders a sized image with the requested width", () => {
    const html = renderMarkdown("![Heron](https://cdn.example/heron.jpg =240)");
    expect(html).toContain('src="https://cdn.example/heron.jpg"');
    expect(html).toContain('alt="Heron"');
    expect(html).toContain("width:240px");
    expect(html).not.toContain("heron-w:");
    expect(html).not.toContain("heron-i:");
    expect(html).not.toContain("=240");
  });

  it("renders a percent width", () => {
    const html = renderMarkdown("![Heron](https://cdn.example/heron.jpg =40%)");
    expect(html).toContain("width:40%");
  });

  it("keeps unsized images unchanged", () => {
    const html = renderMarkdown("![Heron](https://cdn.example/heron.jpg)");
    expect(html).toContain('src="https://cdn.example/heron.jpg"');
    expect(html).not.toContain("width:");
  });

  it("renders an inline image inside a sentence", () => {
    const html = renderMarkdown("Look ![Heron](https://cdn.example/heron.jpg =80) here");
    expect(html).toContain("Look");
    expect(html).toContain("here");
    expect(html).toContain("width:80px");
    expect(html).toContain('data-layout="inline"');
    expect(html).toMatch(/<p>Look /);
  });

  it("marks a standalone image as a block", () => {
    const html = renderMarkdown("![Heron](https://cdn.example/heron.jpg)");
    expect(html).toContain('data-layout="block"');
  });
});
