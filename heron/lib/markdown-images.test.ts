import { describe, expect, it } from "vitest";
import {
  buildInsertedImageMarkdown,
  decodeRenderTitle,
  detectMarkdownImagePlacement,
  findMarkdownImageIndex,
  findMarkdownImageIndexAtCursor,
  findMarkdownImages,
  formatMarkdownImage,
  insertImageMarkdown,
  parseImageDisplaySize,
  replaceMarkdownImage,
  rewriteMarkdownImagesForRender,
  setMarkdownImagePlacement
} from "./markdown-images";

describe("parseImageDisplaySize", () => {
  it("accepts pixel and percent widths", () => {
    expect(parseImageDisplaySize("400")).toEqual({ unit: "px", value: 400 });
    expect(parseImageDisplaySize("400px")).toEqual({ unit: "px", value: 400 });
    expect(parseImageDisplaySize("50%")).toEqual({ unit: "%", value: 50 });
  });

  it("rejects out-of-range values", () => {
    expect(parseImageDisplaySize("8")).toBeNull();
    expect(parseImageDisplaySize("4001")).toBeNull();
    expect(parseImageDisplaySize("2%")).toBeNull();
    expect(parseImageDisplaySize("101%")).toBeNull();
    expect(parseImageDisplaySize("wide")).toBeNull();
  });

  it("accepts inclusive bounds after rounding", () => {
    expect(parseImageDisplaySize("15.5px")).toEqual({ unit: "px", value: 16 });
    expect(parseImageDisplaySize("4000px")).toEqual({ unit: "px", value: 4000 });
    expect(parseImageDisplaySize("4.5%")).toEqual({ unit: "%", value: 5 });
    expect(parseImageDisplaySize("100%")).toEqual({ unit: "%", value: 100 });
  });
});

describe("findMarkdownImages", () => {
  it("finds plain, titled, and sized images", () => {
    const markdown = [
      "Intro",
      "![Plain](https://cdn.example/a.jpg)",
      "![Titled](https://cdn.example/b.jpg \"A caption\")",
      "![Sized](https://cdn.example/c.jpg =320)",
      "![Percent](https://cdn.example/d.jpg =40%)"
    ].join("\n\n");

    const images = findMarkdownImages(markdown);
    expect(images).toHaveLength(4);
    expect(images[0]).toMatchObject({ alt: "Plain", url: "https://cdn.example/a.jpg", size: null });
    expect(images[1]).toMatchObject({ title: "A caption", size: null });
    expect(images[2].size).toEqual({ unit: "px", value: 320 });
    expect(images[3].size).toEqual({ unit: "%", value: 40 });
  });

  it("keeps adjacent images and linked images as separate matches", () => {
    const adjacent = findMarkdownImages("![A](/a.png)![B](/b.png)");
    expect(adjacent.map((image) => image.url)).toEqual(["/a.png", "/b.png"]);

    const linked = findMarkdownImages("[![Photo](/photo.jpg)](/target)");
    expect(linked).toHaveLength(1);
    expect(linked[0]).toMatchObject({ alt: "Photo", url: "/photo.jpg" });
  });

  it("ignores image syntax inside code and escaped markdown", () => {
    const markdown = [
      "Use `![Code](/code.png)` here",
      "```",
      "![Fence](/fence.png)",
      "```",
      "\\![Escaped](/escaped.png)",
      "![Real](/real.png)"
    ].join("\n");
    expect(findMarkdownImages(markdown).map((image) => image.url)).toEqual(["/real.png"]);
  });

  it("preserves nested destination parentheses, legacy options, and exact offsets", () => {
    const before = "📷 Before ";
    const raw = '![Photo](\t/images/a(b(c)d).png\t=32.5% "A (nested) title" \t)';
    expect(findMarkdownImages(`${before}${raw}) after`)).toEqual([
      {
        start: before.length,
        end: before.length + raw.length,
        raw,
        alt: "Photo",
        url: "/images/a(b(c)d).png",
        title: "A (nested) title",
        size: { unit: "%", value: 33 }
      }
    ]);
  });

  it("leaves malformed destinations and options as literal text", () => {
    const literal = '![Broken](</missing.png) ![Bad size](/a.png =wide) ![Unclosed title](/a.png "oops)';
    const markdown = literal + "\n![Real](/real.png)";
    expect(rewriteMarkdownImagesForRender(markdown)).toBe(
      `${literal}\n![Real](/real.png "heron-i:0")`
    );
  });

  it("requires matching fence markers and skips fenced backticks when closing inline code", () => {
    const markdown = [
      "Unmatched `![Before fence](/before.png)",
      "  ~~~~ markdown",
      "~~~",
      "`![Short fence](/short.png)",
      "````",
      "![Wrong marker](/wrong.png)",
      "  ~~~~~  ",
      "![After fence](/after.png)",
      "~~~",
      "![Unclosed fence](/unclosed.png)"
    ].join("\n");
    expect(findMarkdownImages(markdown).map((image) => image.url)).toEqual(["/before.png", "/after.png"]);
  });

  it("closes inline code only at an equal-length backtick run", () => {
    const markdown = "`` ![Code](/code.png) ` ![Still code](/still.png) `` \\`![Real](/real.png)";
    expect(findMarkdownImages(markdown).map((image) => image.url)).toEqual(["/real.png"]);
  });
});

describe("rewriteMarkdownImagesForRender", () => {
  it("moves size into a render title and leaves unsized images alone", () => {
    const rewritten = rewriteMarkdownImagesForRender(
      'See ![Heron](https://cdn.example/heron.jpg =240) and ![Full](https://cdn.example/full.jpg "Lake")'
    );
    expect(rewritten).toContain('![Heron](https://cdn.example/heron.jpg "heron-i:0 heron-w:240")');
    expect(rewritten).toContain('![Full](https://cdn.example/full.jpg "heron-i:1 Lake")');
    expect(rewritten).not.toContain("=240");
  });

  it("leaves image examples in code unchanged", () => {
    const markdown = "Example: `![A](/a.png =240)`";
    expect(rewriteMarkdownImagesForRender(markdown)).toBe(markdown);
  });
});

describe("decodeRenderTitle", () => {
  it("reads encoded sizes and leftover captions", () => {
    expect(decodeRenderTitle("heron-i:0 heron-w:240")).toEqual({
      index: 0,
      size: { unit: "px", value: 240 },
      caption: null
    });
    expect(decodeRenderTitle("heron-w:50% Lake")).toEqual({
      index: null,
      size: { unit: "%", value: 50 },
      caption: "Lake"
    });
    expect(decodeRenderTitle("Lake")).toEqual({ index: null, size: null, caption: "Lake" });
  });
});

describe("replaceMarkdownImage", () => {
  it("updates the size of one image", () => {
    const markdown = "A ![One](https://cdn.example/one.jpg) B ![Two](https://cdn.example/two.jpg =200)";
    const next = replaceMarkdownImage(markdown, 0, { size: { unit: "px", value: 400 } });
    expect(next).toBe(
      "A ![One](https://cdn.example/one.jpg =400) B ![Two](https://cdn.example/two.jpg =200)"
    );
  });

  it("clears size when switching back to full width", () => {
    const markdown = "![One](https://cdn.example/one.jpg =400)";
    expect(replaceMarkdownImage(markdown, 0, { size: null })).toBe(
      "![One](https://cdn.example/one.jpg)"
    );
  });

  it("preserves empty alt text", () => {
    expect(replaceMarkdownImage("![](https://cdn.example/one.jpg)", 0, { size: { unit: "px", value: 240 } })).toBe(
      "![](https://cdn.example/one.jpg =240)"
    );
  });
});

describe("findMarkdownImageIndex", () => {
  it("matches by url occurrence", () => {
    const markdown = "![A](https://cdn.example/x.jpg) ![B](https://cdn.example/x.jpg =120)";
    expect(findMarkdownImageIndex(markdown, "https://cdn.example/x.jpg", 0)).toBe(0);
    expect(findMarkdownImageIndex(markdown, "https://cdn.example/x.jpg", 1)).toBe(1);
  });

  it("finds the image at the cursor", () => {
    const markdown = "Hello ![A](https://cdn.example/x.jpg =120) world";
    const start = markdown.indexOf("![A]");
    expect(findMarkdownImageIndexAtCursor(markdown, start + 2)).toBe(0);
  });
});

describe("insertImageMarkdown", () => {
  it("puts block images in their own paragraph", () => {
    const result = insertImageMarkdown("Hello world", 5, 5, "![A](https://cdn.example/a.jpg)", "block");
    expect(result.value).toBe("Hello\n\n![A](https://cdn.example/a.jpg)\n\nworld");
  });

  it("pads inline images so they sit beside nearby words", () => {
    const result = insertImageMarkdown("Hello world", 5, 5, "![A](https://cdn.example/a.jpg =80)", "inline");
    expect(result.value).toBe("Hello ![A](https://cdn.example/a.jpg =80) world");
  });
});

describe("formatMarkdownImage and buildInsertedImageMarkdown", () => {
  it("writes size suffixes", () => {
    expect(
      formatMarkdownImage({
        alt: "Heron [photo]",
        url: "https://cdn.example/a.jpg",
        size: { unit: "%", value: 50 }
      })
    ).toBe("![Heron photo](https://cdn.example/a.jpg =50%)");

    expect(
      buildInsertedImageMarkdown([
        { alt: "One", url: "https://cdn.example/1.jpg", size: { unit: "px", value: 240 } },
        { alt: "Two", url: "https://cdn.example/2.jpg", size: null }
      ])
    ).toBe("![One](https://cdn.example/1.jpg =240)\n\n![Two](https://cdn.example/2.jpg)");

    expect(
      buildInsertedImageMarkdown(
        [
          { alt: "One", url: "https://cdn.example/1.jpg", size: { unit: "px", value: 80 } },
          { alt: "Two", url: "https://cdn.example/2.jpg", size: { unit: "px", value: 80 } }
        ],
        "inline"
      )
    ).toBe("![One](https://cdn.example/1.jpg =80) ![Two](https://cdn.example/2.jpg =80)");
  });
});

describe("image placement", () => {
  it.each([
    ["Look ![A](https://cdn.example/a.jpg) here", "inline"],
    ["Hello\n\n![A](https://cdn.example/a.jpg)\n\nWorld", "block"],
    ["Hello\n![A](https://cdn.example/a.jpg)\nWorld", "inline"],
    ["No image", "block"]
  ])("detects placement using the selected match in %j", (markdown, placement) => {
    const [image] = findMarkdownImages(markdown);
    expect(detectMarkdownImagePlacement(markdown, image)).toBe(placement);
  });

  it("uses the second image's offsets and preserves its legacy Markdown when moving it", () => {
    const before = [
      "📷 ![First](</photo (copy).png>) beside text",
      "```md\n![Code](</photo (copy).png>)\n```",
      "## Heading"
    ].join("\n\n");
    const raw = '![Second](</photo (copy).png> =42% "Legacy title")';
    const markdown = `${before}\n\n${raw}\n\nFollowing text`;
    const [first, second] = findMarkdownImages(markdown);

    expect(second).toMatchObject({
      start: markdown.indexOf(raw),
      end: markdown.indexOf(raw) + raw.length,
      url: first.url,
      alt: "Second",
      size: { unit: "%", value: 42 }
    });
    expect(detectMarkdownImagePlacement(markdown, first)).toBe("inline");
    expect(detectMarkdownImagePlacement(markdown, second)).toBe("block");
    expect(setMarkdownImagePlacement(markdown, 1, "inline")).toBe(
      `${before}\n\n${raw} Following text`
    );
  });

  it("moves a soft-wrapped image onto its own paragraph", () => {
    const markdown = "Hello\n![A](https://cdn.example/a.jpg)\nWorld";
    expect(setMarkdownImagePlacement(markdown, 0, "block")).toBe(
      "Hello\n\n![A](https://cdn.example/a.jpg)\n\nWorld"
    );
  });

  it("does not attach an inline image to a closing code fence", () => {
    const markdown = "```\ncode\n```\n\n![A](https://cdn.example/a.jpg)\n\nWorld";
    expect(setMarkdownImagePlacement(markdown, 0, "inline")).toBe(
      "```\ncode\n```\n\n![A](https://cdn.example/a.jpg) World"
    );
  });

  it("moves a block image onto the previous paragraph without merging the next one", () => {
    const markdown = "Hello\n\n![A](https://cdn.example/a.jpg)\n\nWorld";
    expect(setMarkdownImagePlacement(markdown, 0, "inline")).toBe(
      "Hello ![A](https://cdn.example/a.jpg)\n\nWorld"
    );
  });

  it("puts a leading block image inline with the following paragraph", () => {
    const markdown = "![A](https://cdn.example/a.jpg)\n\nWorld";
    expect(setMarkdownImagePlacement(markdown, 0, "inline")).toBe(
      "![A](https://cdn.example/a.jpg) World"
    );
  });

  it("moves an inline image back onto its own line", () => {
    const markdown = "Hello ![A](https://cdn.example/a.jpg)\n\nWorld";
    expect(setMarkdownImagePlacement(markdown, 0, "block")).toBe(
      "Hello\n\n![A](https://cdn.example/a.jpg)\n\nWorld"
    );
  });

  it("leaves an already standalone image unchanged", () => {
    const markdown = "![A](https://cdn.example/a.jpg =240)";
    expect(setMarkdownImagePlacement(markdown, 0, "block")).toBe(markdown);
  });
});
