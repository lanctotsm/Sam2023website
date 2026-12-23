export type ImageDisplaySize =
  | { unit: "px"; value: number }
  | { unit: "%"; value: number };

export type ImagePlacement = "block" | "inline";

export type MarkdownImageMatch = {
  start: number;
  end: number;
  raw: string;
  alt: string;
  url: string;
  title: string | null;
  size: ImageDisplaySize | null;
};

export type InsertedImageMarkdown = {
  alt: string;
  url: string;
  size: ImageDisplaySize | null;
};

const MIN_PX = 16;
const MAX_PX = 4000;
const MIN_PERCENT = 5;
const MAX_PERCENT = 100;

/** Encoded in the markdown image title so ReactMarkdown can keep a normal image node. */
export const RENDER_SIZE_PREFIX = "heron-w:";
export const RENDER_INDEX_PREFIX = "heron-i:";

export const IMAGE_SIZE_PRESETS: {
  id: string;
  label: string;
  size: ImageDisplaySize | null;
}[] = [
  { id: "full", label: "Full width", size: null },
  { id: "large", label: "Large (640px)", size: { unit: "px", value: 640 } },
  { id: "medium", label: "Medium (400px)", size: { unit: "px", value: 400 } },
  { id: "small", label: "Small (240px)", size: { unit: "px", value: 240 } }
];

// ![alt](url)
// ![alt](url "title")
// ![alt](url =400)
// ![alt](url =50%)
// ![alt](url =400 "title")

export function clampImageDisplaySize(size: ImageDisplaySize): ImageDisplaySize | null {
  if (!Number.isFinite(size.value)) return null;
  if (size.unit === "%") {
    const value = Math.round(size.value);
    if (value < MIN_PERCENT || value > MAX_PERCENT) return null;
    return { unit: "%", value };
  }
  const value = Math.round(size.value);
  if (value < MIN_PX || value > MAX_PX) return null;
  return { unit: "px", value };
}

export function parseImageDisplaySize(raw: string | null | undefined): ImageDisplaySize | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d+(?:\.\d+)?)(%|px)?$/i);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2] === "%" ? "%" : "px";
  return clampImageDisplaySize({ unit, value });
}

export function formatImageDisplaySize(size: ImageDisplaySize | null): string {
  if (!size) return "";
  return size.unit === "%" ? `${size.value}%` : String(size.value);
}

export function sizesEqual(a: ImageDisplaySize | null, b: ImageDisplaySize | null): boolean {
  if (a === null || b === null) return a === b;
  return a.unit === b.unit && a.value === b.value;
}

export function escapeMarkdownAlt(alt: string): string {
  return alt.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();
}

export function formatMarkdownImage(image: {
  alt: string;
  url: string;
  title?: string | null;
  size?: ImageDisplaySize | null;
}): string {
  const alt = escapeMarkdownAlt(image.alt);
  const size = image.size ? clampImageDisplaySize(image.size) : null;
  const sizePart = size ? ` =${formatImageDisplaySize(size)}` : "";
  const title = image.title?.trim();
  const titlePart = title ? ` "${title.replace(/"/g, "")}"` : "";
  return `![${alt}](${image.url}${sizePart}${titlePart})`;
}

type TextRange = { start: number; end: number };

function isEscaped(markdown: string, index: number): boolean {
  let slashes = 0;
  for (let cursor = index - 1; cursor >= 0 && markdown[cursor] === "\\"; cursor -= 1) {
    slashes += 1;
  }
  return slashes % 2 === 1;
}

function collectProtectedRanges(markdown: string): TextRange[] {
  const ranges: TextRange[] = [];
  const lines = markdown.split("\n");
  let offset = 0;
  let fence: { marker: string; length: number; start: number } | null = null;

  for (const line of lines) {
    const lineStart = offset;
    const lineEnd = offset + line.length;
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      const closing = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (
        closing &&
        closing[1][0] === fence.marker &&
        closing[1].length >= fence.length
      ) {
        ranges.push({ start: fence.start, end: lineEnd });
        fence = null;
      }
    } else if (fenceMatch && !fenceMatch[2].includes(fenceMatch[1][0])) {
      fence = {
        marker: fenceMatch[1][0],
        length: fenceMatch[1].length,
        start: lineStart
      };
    }
    offset = lineEnd + 1;
  }
  if (fence) ranges.push({ start: fence.start, end: markdown.length });

  let cursor = 0;
  while (cursor < markdown.length) {
    if (ranges.some((range) => cursor >= range.start && cursor < range.end)) {
      cursor += 1;
      continue;
    }
    if (markdown[cursor] !== "`" || isEscaped(markdown, cursor)) {
      cursor += 1;
      continue;
    }
    let ticks = 0;
    while (markdown[cursor + ticks] === "`") ticks += 1;
    let close = cursor + ticks;
    let found = -1;
    while (close < markdown.length) {
      if (ranges.some((range) => close >= range.start && close < range.end)) {
        close += 1;
        continue;
      }
      if (markdown[close] !== "`") {
        close += 1;
        continue;
      }
      let closeTicks = 0;
      while (markdown[close + closeTicks] === "`") closeTicks += 1;
      if (closeTicks === ticks) {
        found = close + closeTicks;
        break;
      }
      close += closeTicks;
    }
    if (found === -1) {
      cursor += ticks;
      continue;
    }
    ranges.push({ start: cursor, end: found });
    cursor = found;
  }

  return ranges;
}

function isProtected(index: number, ranges: TextRange[]): boolean {
  return ranges.some((range) => index >= range.start && index < range.end);
}

function skipSpaces(markdown: string, index: number): number {
  let cursor = index;
  while (cursor < markdown.length && (markdown[cursor] === " " || markdown[cursor] === "\t")) {
    cursor += 1;
  }
  return cursor;
}

function parseImageAt(markdown: string, start: number): MarkdownImageMatch | null {
  if (!markdown.startsWith("![", start)) return null;

  let cursor = start + 2;
  let alt = "";
  while (cursor < markdown.length && markdown[cursor] !== "]") {
    if (markdown[cursor] === "\n") return null;
    alt += markdown[cursor];
    cursor += 1;
  }
  if (markdown[cursor] !== "]" || markdown[cursor + 1] !== "(") return null;
  cursor = skipSpaces(markdown, cursor + 2);

  let url = "";
  if (markdown[cursor] === "<") {
    cursor += 1;
    while (cursor < markdown.length && markdown[cursor] !== ">") {
      if (markdown[cursor] === "\n") return null;
      url += markdown[cursor];
      cursor += 1;
    }
    if (markdown[cursor] !== ">") return null;
    cursor += 1;
  } else {
    let depth = 0;
    while (cursor < markdown.length) {
      const char = markdown[cursor];
      if (char === "\n" || char === " " || char === "\t") break;
      if (char === "(") {
        depth += 1;
        url += char;
        cursor += 1;
        continue;
      }
      if (char === ")") {
        if (depth === 0) break;
        depth -= 1;
        url += char;
        cursor += 1;
        continue;
      }
      url += char;
      cursor += 1;
    }
  }
  if (!url) return null;

  cursor = skipSpaces(markdown, cursor);
  let size: ImageDisplaySize | null = null;
  if (markdown[cursor] === "=") {
    const sizeMatch = markdown.slice(cursor).match(/^=(\d+(?:\.\d+)?)(%?)/);
    if (!sizeMatch) return null;
    size = clampImageDisplaySize({
      unit: sizeMatch[2] === "%" ? "%" : "px",
      value: Number(sizeMatch[1])
    });
    cursor += sizeMatch[0].length;
    cursor = skipSpaces(markdown, cursor);
  }

  let title: string | null = null;
  if (markdown[cursor] === "\"") {
    const titleEnd = markdown.indexOf("\"", cursor + 1);
    if (titleEnd === -1) return null;
    title = markdown.slice(cursor + 1, titleEnd);
    cursor = skipSpaces(markdown, titleEnd + 1);
  }

  if (markdown[cursor] !== ")") return null;
  const end = cursor + 1;
  return {
    start,
    end,
    raw: markdown.slice(start, end),
    alt,
    url,
    title,
    size
  };
}

export function findMarkdownImages(markdown: string): MarkdownImageMatch[] {
  const matches: MarkdownImageMatch[] = [];
  const protectedRanges = collectProtectedRanges(markdown);
  let cursor = 0;
  while (cursor < markdown.length) {
    const start = markdown.indexOf("![", cursor);
    if (start === -1) break;
    if (isProtected(start, protectedRanges) || isEscaped(markdown, start)) {
      cursor = start + 2;
      continue;
    }
    const image = parseImageAt(markdown, start);
    if (!image) {
      cursor = start + 2;
      continue;
    }
    matches.push(image);
    cursor = image.end;
  }
  return matches;
}

export function findMarkdownImageIndex(
  markdown: string,
  src: string,
  occurrence: number
): number {
  const images = findMarkdownImages(markdown);
  let seen = 0;
  for (let index = 0; index < images.length; index++) {
    if (images[index].url !== src) continue;
    if (seen === occurrence) return index;
    seen += 1;
  }
  return -1;
}

export function findMarkdownImageIndexAtCursor(markdown: string, cursor: number): number {
  const images = findMarkdownImages(markdown);
  const inside = images.findIndex((image) => cursor >= image.start && cursor <= image.end);
  if (inside !== -1) return inside;

  let nearest = -1;
  let nearestDistance = Number.POSITIVE_INFINITY;
  images.forEach((image, index) => {
    const distance = cursor < image.start ? image.start - cursor : cursor - image.end;
    if (distance < nearestDistance) {
      nearest = index;
      nearestDistance = distance;
    }
  });
  return nearestDistance <= 2 ? nearest : images.length === 1 ? 0 : -1;
}

export function replaceMarkdownImage(
  markdown: string,
  index: number,
  next: {
    alt?: string;
    url?: string;
    title?: string | null;
    size?: ImageDisplaySize | null;
  }
): string {
  const images = findMarkdownImages(markdown);
  const current = images[index];
  if (!current) return markdown;
  const formatted = formatMarkdownImage({
    alt: next.alt ?? current.alt,
    url: next.url ?? current.url,
    title: next.title === undefined ? current.title : next.title,
    size: next.size === undefined ? current.size : next.size
  });
  return markdown.slice(0, current.start) + formatted + markdown.slice(current.end);
}

export function encodeRenderTitle(
  size: ImageDisplaySize | null,
  title: string | null,
  index?: number
): string | undefined {
  const parts: string[] = [];
  if (index !== undefined) parts.push(`${RENDER_INDEX_PREFIX}${index}`);
  if (size) parts.push(`${RENDER_SIZE_PREFIX}${formatImageDisplaySize(size)}`);
  if (title) parts.push(title);
  return parts.length > 0 ? parts.join(" ") : undefined;
}

export function decodeRenderTitle(title: string | null | undefined): {
  index: number | null;
  size: ImageDisplaySize | null;
  caption: string | null;
} {
  if (!title) return { index: null, size: null, caption: null };

  let rest = title;
  let index: number | null = null;
  if (rest.startsWith(RENDER_INDEX_PREFIX)) {
    const space = rest.indexOf(" ");
    const rawIndex = space === -1
      ? rest.slice(RENDER_INDEX_PREFIX.length)
      : rest.slice(RENDER_INDEX_PREFIX.length, space);
    const parsedIndex = Number(rawIndex);
    index = Number.isInteger(parsedIndex) && parsedIndex >= 0 ? parsedIndex : null;
    rest = space === -1 ? "" : rest.slice(space + 1);
  }

  if (!rest) return { index, size: null, caption: null };
  if (!rest.startsWith(RENDER_SIZE_PREFIX)) {
    return { index, size: null, caption: rest };
  }

  const sizeRest = rest.slice(RENDER_SIZE_PREFIX.length);
  const space = sizeRest.indexOf(" ");
  const sizeRaw = space === -1 ? sizeRest : sizeRest.slice(0, space);
  const caption = space === -1 ? null : sizeRest.slice(space + 1).trim() || null;
  return { index, size: parseImageDisplaySize(sizeRaw), caption };
}

export function rewriteMarkdownImagesForRender(markdown: string): string {
  const images = findMarkdownImages(markdown);
  if (images.length === 0) return markdown;

  let output = "";
  let lastIndex = 0;
  images.forEach((image, index) => {
    output += markdown.slice(lastIndex, image.start);
    const title = encodeRenderTitle(image.size, image.title, index);
    const titlePart = title ? ` "${title.replace(/"/g, "")}"` : "";
    output += `![${image.alt}](${image.url}${titlePart})`;
    lastIndex = image.end;
  });
  output += markdown.slice(lastIndex);
  return output;
}

export function buildInsertedImageMarkdown(
  images: InsertedImageMarkdown[],
  placement: ImagePlacement = "block"
): string {
  return images
    .map((image) =>
      formatMarkdownImage({
        alt: image.alt,
        url: image.url,
        size: image.size
      })
    )
    .join(placement === "inline" ? " " : "\n\n");
}

function padInlineSnippet(before: string, snippet: string, after: string): string {
  const left = before.length > 0 && !/\s$/.test(before) ? " " : "";
  const right = after.length > 0 && !/^\s/.test(after) ? " " : "";
  return `${left}${snippet}${right}`;
}

function wrapBlockSnippet(before: string, snippet: string, after: string): string {
  let prefix = "";
  if (before.length > 0) {
    if (before.endsWith("\n\n")) prefix = "";
    else if (before.endsWith("\n")) prefix = "\n";
    else prefix = "\n\n";
  }

  let suffix = "";
  if (after.length === 0) suffix = "\n";
  else if (after.startsWith("\n\n")) suffix = "";
  else if (after.startsWith("\n")) suffix = "\n";
  else suffix = "\n\n";

  return `${prefix}${snippet}${suffix}`;
}

export function insertImageMarkdown(
  markdown: string,
  start: number,
  end: number,
  snippet: string,
  placement: ImagePlacement
): { value: string; cursor: number } {
  const from = Math.max(0, Math.min(start, end, markdown.length));
  const to = Math.max(0, Math.min(Math.max(start, end), markdown.length));
  const rawBefore = markdown.slice(0, from);
  const rawAfter = markdown.slice(to);
  const before = placement === "block" ? rawBefore.replace(/[ \t]+$/, "") : rawBefore;
  const after = placement === "block" ? rawAfter.replace(/^[ \t]+/, "") : rawAfter;
  const insert = placement === "inline"
    ? padInlineSnippet(before, snippet, after)
    : wrapBlockSnippet(before, snippet, after);
  const value = `${before}${insert}${after}`;
  return { value, cursor: before.length + insert.length };
}

export function imageDisplayCssWidth(size: ImageDisplaySize | null): string | undefined {
  if (!size) return undefined;
  return size.unit === "%" ? `${size.value}%` : `${size.value}px`;
}

type MarkdownNode = {
  type?: string;
  value?: string;
  children?: MarkdownNode[];
  data?: { hProperties?: Record<string, string> };
};

/** Marks images that share a paragraph with text so CSS can keep them inline. */
export function remarkPostImageLayout() {
  return (tree: MarkdownNode) => {
    markImageLayout(tree);
  };
}

function paragraphHasInlineContent(node: MarkdownNode): boolean {
  if (node.type === "image") return false;
  if (node.type === "text") return Boolean(node.value?.trim());
  if (!node.children?.length) return node.type !== "paragraph";
  if (node.type === "link" || node.type === "emphasis" || node.type === "strong" || node.type === "delete") {
    return node.children.some((child) => child.type !== "image" && paragraphHasInlineContent(child));
  }
  return node.children.some(paragraphHasInlineContent) || node.type !== "paragraph";
}

function markDescendantImages(node: MarkdownNode, layout: "inline" | "block") {
  if (node.type === "image") {
    node.data ??= {};
    node.data.hProperties ??= {};
    node.data.hProperties["data-layout"] = layout;
  }
  node.children?.forEach((child) => markDescendantImages(child, layout));
}

function markImageLayout(node: MarkdownNode) {
  if (node.type === "paragraph" && node.children) {
    const sharesLine = node.children.some(paragraphHasInlineContent);
    markDescendantImages(node, sharesLine ? "inline" : "block");
    return;
  }
  node.children?.forEach(markImageLayout);
}

function paragraphBounds(markdown: string, index: number): { start: number; end: number } {
  const breakBefore = markdown.lastIndexOf("\n\n", index);
  const start = breakBefore === -1 ? 0 : breakBefore + 2;
  const breakAfter = markdown.indexOf("\n\n", index);
  const end = breakAfter === -1 ? markdown.length : breakAfter;
  return { start, end };
}

function isBlockBoundaryLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^(```|~~~)/.test(trimmed)) return true;
  if (/^#{1,6}(\s|$)/.test(trimmed)) return true;
  if (/^>/.test(trimmed)) return true;
  if (/^([-*+]|\d{1,9}[.)])\s/.test(trimmed)) return true;
  if (/^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/.test(trimmed)) return true;
  return findMarkdownImages(trimmed).length === 1 && findMarkdownImages(trimmed)[0].raw === trimmed;
}

function attachableParagraph(text: string): string | null {
  const trimmed = text.replace(/\s+$/, "");
  if (!trimmed) return null;
  const lastLine = trimmed.slice(trimmed.lastIndexOf("\n") + 1);
  if (isBlockBoundaryLine(lastLine)) return null;
  return trimmed;
}

export function detectMarkdownImagePlacement(markdown: string, index: number): ImagePlacement {
  const image = findMarkdownImages(markdown)[index];
  if (!image) return "block";
  const bounds = paragraphBounds(markdown, image.start);
  const paragraph = markdown.slice(bounds.start, bounds.end);
  const withoutImage =
    paragraph.slice(0, image.start - bounds.start) + paragraph.slice(image.end - bounds.start);
  return withoutImage.trim() ? "inline" : "block";
}

export function setMarkdownImagePlacement(
  markdown: string,
  index: number,
  placement: ImagePlacement
): string {
  const image = findMarkdownImages(markdown)[index];
  if (!image || detectMarkdownImagePlacement(markdown, index) === placement) return markdown;

  const before = markdown.slice(0, image.start);
  const after = markdown.slice(image.end);
  if (placement === "block") {
    const trimmedBefore = before.replace(/[ \t]+$/, "");
    const trimmedAfter = after.replace(/^[ \t]+/, "");
    return `${trimmedBefore}${wrapBlockSnippet(trimmedBefore, image.raw, trimmedAfter)}${trimmedAfter}`;
  }

  // Attach the image to a neighboring paragraph only. A fence, heading, or
  // other block boundary stays intact, and the paragraph on the other side
  // stays separate.
  const previous = attachableParagraph(before);
  const following = after.replace(/^\s+/, "");
  const followingLine = following.slice(0, following.indexOf("\n") === -1 ? following.length : following.indexOf("\n"));
  if (previous) {
    const rest = following ? `\n\n${following}` : "";
    const trailingNewline = following && after.endsWith("\n") ? "\n" : "";
    return `${previous} ${image.raw}${rest}${trailingNewline}`;
  }
  if (following && !isBlockBoundaryLine(followingLine)) {
    const leading = before.replace(/\s+$/, "");
    const prefix = leading ? `${leading}\n\n` : "";
    return `${prefix}${image.raw} ${following}`;
  }
  return markdown;
}
