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
const MARKDOWN_IMAGE_RE =
  /!\[([^\]]*)\]\(\s*<?([^\s>]+)>?(?:\s+=(\d+(?:\.\d+)?)(%?))?(?:\s+"([^"]*)")?\s*\)/g;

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
  return alt.replace(/[[\]]/g, "").replace(/\s+/g, " ").trim() || "Image";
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

export function findMarkdownImages(markdown: string): MarkdownImageMatch[] {
  const matches: MarkdownImageMatch[] = [];
  MARKDOWN_IMAGE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MARKDOWN_IMAGE_RE.exec(markdown)) !== null) {
    const size = match[3]
      ? clampImageDisplaySize({
          unit: match[4] === "%" ? "%" : "px",
          value: Number(match[3])
        })
      : null;
    matches.push({
      start: match.index,
      end: match.index + match[0].length,
      raw: match[0],
      alt: match[1],
      url: match[2],
      title: match[5] ?? null,
      size
    });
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

export function buildInsertedImageMarkdown(images: InsertedImageMarkdown[]): string {
  return images
    .map((image) =>
      formatMarkdownImage({
        alt: image.alt,
        url: image.url,
        size: image.size
      })
    )
    .join("\n\n");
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

function markImageLayout(node: MarkdownNode) {
  if (node.type === "paragraph" && node.children) {
    const sharesLine = node.children.some((child) => {
      if (child.type === "image") return false;
      if (child.type === "text") return Boolean(child.value?.trim());
      return true;
    });
    for (const child of node.children) {
      if (child.type !== "image") continue;
      child.data ??= {};
      child.data.hProperties ??= {};
      child.data.hProperties["data-layout"] = sharesLine ? "inline" : "block";
    }
  }
  node.children?.forEach(markImageLayout);
}

export function detectMarkdownImagePlacement(markdown: string, index: number): ImagePlacement {
  const image = findMarkdownImages(markdown)[index];
  if (!image) return "block";
  const before = markdown.slice(0, image.start);
  const after = markdown.slice(image.end);
  const lineStart = before.lastIndexOf("\n") + 1;
  const lineEnd = after.indexOf("\n");
  const lineBefore = before.slice(lineStart).trim();
  const lineAfter = (lineEnd === -1 ? after : after.slice(0, lineEnd)).trim();
  return lineBefore || lineAfter ? "inline" : "block";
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

  // Attach the image to the previous paragraph when there is one, and keep the
  // following paragraph separate. Collapsing both sides would merge the post.
  const previous = before.replace(/\s+$/, "");
  const following = after.replace(/^\s+/, "");
  if (previous) {
    const rest = following ? `\n\n${following}` : "";
    const trailingNewline = following && after.endsWith("\n") ? "\n" : "";
    return `${previous} ${image.raw}${rest}${trailingNewline}`;
  }
  if (following) return `${image.raw} ${following}`;
  return image.raw;
}
