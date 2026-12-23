export type MarkdownFormat = "bold" | "italic" | "strikethrough" | "code" | "link" | "heading2" | "heading3" | "bulletList" | "numberedList" | "quote";

/** Replace value[from, to) with insert, then select [selectionStart, selectionEnd) in the resulting text. */
export type MarkdownEdit = { from: number; to: number; insert: string; selectionStart: number; selectionEnd: number };

type InlineFormat = "bold" | "italic" | "strikethrough" | "code";
type BlockFormat = "heading2" | "heading3" | "bulletList" | "numberedList" | "quote";
type Range = { start: number; end: number };

/** A replacement of value[from, to); its inner text sits at [innerStart, innerEnd) within insert. */
type Segment = { from: number; to: number; insert: string; innerStart: number; innerEnd: number };

/** Asterisk runs around a range: `left` and `right` count the stars on each side, `middle` is the text between them. */
type StarRuns = { from: number; to: number; left: number; right: number; middle: string };

type BlockSpec = { isActive: RegExp; strip: RegExp; prefix: (number: number) => string };

const INLINE_MARKERS: Record<InlineFormat, string> = {
  bold: "**",
  italic: "*",
  strikethrough: "~~",
  code: "`",
};

const BLOCK_SPECS: Record<BlockFormat, BlockSpec> = {
  heading2: { isActive: /^[ \t]*## /, strip: /^#{1,6} /, prefix: () => "## " },
  heading3: { isActive: /^[ \t]*### /, strip: /^#{1,6} /, prefix: () => "### " },
  bulletList: { isActive: /^[ \t]*[-*+] /, strip: /^(?:[-*+]|\d+\.) /, prefix: () => "- " },
  numberedList: { isActive: /^[ \t]*\d+\. /, strip: /^(?:[-*+]|\d+\.) /, prefix: (number) => `${number}. ` },
  quote: { isActive: /^[ \t]*> /, strip: /^> /, prefix: () => "> " },
};

const LINK_TEXT = "link text";
const LINK_URL = "url";
const URL_PATTERN = /^https?:\/\/\S+$/i;

// Indentation plus any block prefix a line may start with; wrapping starts after it.
const LINE_PREFIX = /^[ \t]*(?:(?:[-*+]|\d+\.|>|#{1,6}) )?/;

export function getMarkdownEdit(format: MarkdownFormat, value: string, selectionStart: number, selectionEnd: number): MarkdownEdit {
  const start = clampIndex(Math.min(selectionStart, selectionEnd), value.length);
  const end = clampIndex(Math.max(selectionStart, selectionEnd), value.length);
  const selection = collapseBlankSelection(value, { start, end });

  if (format === "link") {
    return getLinkEdit(value, trimRange(value, selection));
  }
  if (isBlockFormat(format)) {
    return getBlockEdit(format, value, selection);
  }
  return getInlineEdit(format, value, trimRange(value, selection));
}

export function applyMarkdownEdit(value: string, edit: MarkdownEdit): string {
  return value.slice(0, edit.from) + edit.insert + value.slice(edit.to);
}

function isBlockFormat(format: MarkdownFormat): format is BlockFormat {
  return format in BLOCK_SPECS;
}

function clampIndex(index: number, length: number): number {
  return Math.min(Math.max(index, 0), length);
}

function isSpace(char: string): boolean {
  return /\s/.test(char);
}

function isContentLine(line: string): boolean {
  return line.trim() !== "";
}

/** A whitespace-only selection behaves like a caret at its end. */
function collapseBlankSelection(value: string, range: Range): Range {
  const selected = value.slice(range.start, range.end);
  return selected.trim() === "" ? { start: range.end, end: range.end } : range;
}

function trimRange(value: string, range: Range): Range {
  let { start, end } = range;
  while (start < end && isSpace(value.charAt(start))) {
    start += 1;
  }
  while (end > start && isSpace(value.charAt(end - 1))) {
    end -= 1;
  }
  return { start, end };
}

function lineStartOf(value: string, position: number): number {
  if (position <= 0) {
    return 0;
  }
  return value.lastIndexOf("\n", position - 1) + 1;
}

function lineEndOf(value: string, position: number): number {
  const newline = value.indexOf("\n", position);
  return newline === -1 ? value.length : newline;
}

function getLinkEdit(value: string, { start, end }: Range): MarkdownEdit {
  if (start === end) {
    return {
      from: start,
      to: start,
      insert: `[${LINK_TEXT}](${LINK_URL})`,
      selectionStart: start + 1,
      selectionEnd: start + 1 + LINK_TEXT.length,
    };
  }

  const text = value.slice(start, end);
  if (URL_PATTERN.test(text)) {
    return {
      from: start,
      to: end,
      insert: `[${LINK_TEXT}](${text})`,
      selectionStart: start + 1,
      selectionEnd: start + 1 + LINK_TEXT.length,
    };
  }

  // The URL placeholder follows "[text](".
  const urlStart = start + text.length + 3;
  return {
    from: start,
    to: end,
    insert: `[${text}](${LINK_URL})`,
    selectionStart: urlStart,
    selectionEnd: urlStart + LINK_URL.length,
  };
}

function getInlineEdit(format: InlineFormat, value: string, range: Range): MarkdownEdit {
  const isMultiline = value.slice(range.start, range.end).includes("\n");
  const targets = range.start < range.end ? getLineTargets(value, range) : [range];
  if (targets.length === 0) {
    return { from: range.start, to: range.end, insert: value.slice(range.start, range.end), selectionStart: range.start, selectionEnd: range.end };
  }

  // Unwrap only when every target is already wrapped; otherwise wrap the unwrapped ones and leave the rest alone.
  const actives = targets.map((target) => isInlineActive(format, value, target));
  const unwrap = actives.every(Boolean);
  const segments = targets.map((target, index) => {
    if (!unwrap && actives[index]) {
      return keepSegment(value, target);
    }
    return getInlineSegment(format, value, target, unwrap);
  });

  return combineSegments(value, segments, isMultiline);
}

/** Non-blank content ranges of each line touched by the selection, excluding indentation and block prefixes. */
function getLineTargets(value: string, { start, end }: Range): Range[] {
  const targets: Range[] = [];
  let lineStart = lineStartOf(value, start);
  while (lineStart <= end) {
    const lineEnd = lineEndOf(value, lineStart);
    const target = getContentRange(value, lineStart, lineEnd, start, end);
    if (target) {
      targets.push(target);
    }
    lineStart = lineEnd + 1;
  }
  return targets;
}

function getContentRange(value: string, lineStart: number, lineEnd: number, selectionStart: number, selectionEnd: number): Range | null {
  const line = value.slice(lineStart, lineEnd);
  const contentStart = lineStart + (line.length - line.replace(LINE_PREFIX, "").length);
  const contentEnd = lineStart + line.trimEnd().length;
  const range = trimRange(value, {
    start: Math.max(contentStart, selectionStart),
    end: Math.min(contentEnd, selectionEnd),
  });
  return range.start < range.end ? range : null;
}

function keepSegment(value: string, { start, end }: Range): Segment {
  return { from: start, to: end, insert: value.slice(start, end), innerStart: 0, innerEnd: end - start };
}

/** Joins per-target segments into one edit; a multi-line selection stays selected whole, a single line selects its inner text. */
function combineSegments(value: string, segments: Segment[], selectWhole: boolean): MarkdownEdit {
  const first = segments[0];
  const last = segments[segments.length - 1];
  const from = first.from;
  const to = last.to;

  let insert = "";
  let cursor = from;
  for (const segment of segments) {
    insert += value.slice(cursor, segment.from) + segment.insert;
    cursor = segment.to;
  }

  if (selectWhole) {
    return { from, to, insert, selectionStart: from, selectionEnd: from + insert.length };
  }
  return { from, to, insert, selectionStart: from + first.innerStart, selectionEnd: from + first.innerEnd };
}

function isInlineActive(format: InlineFormat, value: string, range: Range): boolean {
  if (format === "bold" || format === "italic") {
    return isStarActive(format, getStarRuns(value, range));
  }
  return isPairActive(INLINE_MARKERS[format], value, range);
}

function getInlineSegment(format: InlineFormat, value: string, range: Range, unwrap: boolean): Segment {
  if (format === "bold" || format === "italic") {
    return getStarSegment(format, value, range, unwrap);
  }
  return getPairSegment(INLINE_MARKERS[format], value, range, unwrap);
}

// Bold and italic both use `*`, so they are detected by counting the star run on each side.

function countStarsBefore(value: string, position: number): number {
  let index = position;
  while (index > 0 && value.charAt(index - 1) === "*") {
    index -= 1;
  }
  return position - index;
}

function countStarsAfter(value: string, position: number): number {
  let index = position;
  while (index < value.length && value.charAt(index) === "*") {
    index += 1;
  }
  return index - position;
}

function getStarRuns(value: string, { start, end }: Range): StarRuns {
  const before = countStarsBefore(value, start);
  const after = countStarsAfter(value, end);
  const core = value.slice(start, end);

  if (core.length === 0) {
    return { from: start - before, to: end + after, left: before, right: after, middle: "" };
  }
  // A selection made only of asterisks is plain text, never formatting.
  if (/^\*+$/.test(core)) {
    return { from: start, to: end, left: 0, right: 0, middle: core };
  }

  const leading = core.length - core.replace(/^\*+/, "").length;
  const trailing = core.length - core.replace(/\*+$/, "").length;
  return {
    from: start - before,
    to: end + after,
    left: before + leading,
    right: trailing + after,
    middle: core.slice(leading, core.length - trailing),
  };
}

function isStarActive(format: "bold" | "italic", runs: StarRuns): boolean {
  if (format === "italic") {
    return runs.left % 2 === 1 && runs.right % 2 === 1;
  }
  return runs.left >= 2 && runs.right >= 2;
}

function getStarSegment(format: "bold" | "italic", value: string, range: Range, unwrap: boolean): Segment {
  const runs = getStarRuns(value, range);
  const step = format === "bold" ? 2 : 1;
  const delta = unwrap ? -step : step;
  const openCount = runs.left + delta;
  const closeCount = runs.right + delta;
  return {
    from: runs.from,
    to: runs.to,
    insert: "*".repeat(openCount) + runs.middle + "*".repeat(closeCount),
    innerStart: openCount,
    innerEnd: openCount + runs.middle.length,
  };
}

function isWrappedInside(marker: string, core: string): boolean {
  return core.length >= marker.length * 2 && core.startsWith(marker) && core.endsWith(marker);
}

function isPairActive(marker: string, value: string, { start, end }: Range): boolean {
  const core = value.slice(start, end);
  const before = start >= marker.length ? value.slice(start - marker.length, start) : "";
  const after = value.slice(end, end + marker.length);
  return isWrappedInside(marker, core) || (before === marker && after === marker);
}

function getPairSegment(marker: string, value: string, { start, end }: Range, unwrap: boolean): Segment {
  const core = value.slice(start, end);
  if (!unwrap) {
    return { from: start, to: end, insert: marker + core + marker, innerStart: marker.length, innerEnd: marker.length + core.length };
  }
  if (isWrappedInside(marker, core)) {
    const inner = core.slice(marker.length, core.length - marker.length);
    return { from: start, to: end, insert: inner, innerStart: 0, innerEnd: inner.length };
  }
  return { from: start - marker.length, to: end + marker.length, insert: core, innerStart: 0, innerEnd: core.length };
}

function getBlockEdit(format: BlockFormat, value: string, { start, end }: Range): MarkdownEdit {
  const spec = BLOCK_SPECS[format];
  const isCaret = start === end;
  // A non-empty selection that ends at a line start does not touch that line.
  const lastPosition = isCaret ? start : end - 1;
  const from = lineStartOf(value, start);
  const to = lineEndOf(value, lastPosition);
  const lines = value.slice(from, to).split("\n");
  const newLines = formatBlockLines(lines, spec);
  const insert = newLines.join("\n");

  if (!isCaret) {
    return { from, to, insert, selectionStart: from, selectionEnd: from + insert.length };
  }

  // Keep the caret in place, shifted by the prefix change, but never before the content.
  const [oldLine = ""] = lines;
  const [newLine = ""] = newLines;
  const { content } = splitBlockLine(oldLine, spec.strip);
  const contentStart = from + newLine.length - content.length;
  const caret = Math.max(start + newLine.length - oldLine.length, contentStart);
  return { from, to, insert, selectionStart: caret, selectionEnd: caret };
}

function splitBlockLine(line: string, strip: RegExp): { indent: string; content: string } {
  const indent = /^[ \t]*/.exec(line)?.[0] ?? "";
  const content = line.slice(indent.length).replace(strip, "");
  return { indent, content };
}

/** Toggles off when every non-blank line already has the prefix; otherwise sets it. Blank lines stay unchanged unless they are the only line. */
function formatBlockLines(lines: string[], spec: BlockSpec): string[] {
  const contentLines = lines.filter(isContentLine);
  const hasContent = contentLines.length > 0;
  const remove = hasContent && contentLines.every((line) => spec.isActive.test(line));
  let number = 0;

  return lines.map((line) => {
    if (hasContent && !isContentLine(line)) {
      return line;
    }
    number += 1;
    const { indent, content } = splitBlockLine(line, spec.strip);
    return remove ? indent + content : indent + spec.prefix(number) + content;
  });
}
