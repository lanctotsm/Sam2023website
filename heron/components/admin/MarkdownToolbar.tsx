"use client";

import type { ReactNode, RefObject } from "react";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  Link,
  List,
  ListOrdered,
  Strikethrough,
  TextQuote,
  type LucideIcon
} from "lucide-react";
import { applyMarkdownEdit, getMarkdownEdit, type MarkdownFormat } from "@/lib/markdown-format";

type ShortcutEvent = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

/**
 * Replaces the textarea selection with the formatted text.
 *
 * execCommand("insertText") is deprecated, but it is the only way to edit a
 * textarea while keeping the browser's native undo stack (Ctrl+Z) intact.
 * Direct value assignment would wipe that history.
 */
export function applyMarkdownFormat(textarea: HTMLTextAreaElement, format: MarkdownFormat): void {
  const edit = getMarkdownEdit(format, textarea.value, textarea.selectionStart, textarea.selectionEnd);
  const hasReplacement = edit.from !== edit.to;
  const hasInsert = edit.insert.length > 0;
  if (!hasReplacement && !hasInsert) return;

  const nextValue = applyMarkdownEdit(textarea.value, edit);

  textarea.focus();
  textarea.setSelectionRange(edit.from, edit.to);

  let handled = false;
  if (hasInsert) {
    handled = document.execCommand("insertText", false, edit.insert);
  } else {
    handled = document.execCommand("delete", false);
  }

  if (!handled) {
    // setRangeText changes the DOM value without going through React's tracked
    // setter. React still compares its last-seen value with the DOM on the
    // input event, so onChange fires with the new value.
    textarea.setRangeText(edit.insert, edit.from, edit.to, "end");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }

  textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
  requestAnimationFrame(() => {
    if (!textarea.isConnected || textarea.value !== nextValue) return;
    textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
  });
}

export function getShortcutFormat(event: ShortcutEvent): MarkdownFormat | null {
  if (!(event.ctrlKey || event.metaKey)) return null;
  if (event.altKey || event.shiftKey) return null;

  switch (event.key.toLowerCase()) {
    case "b":
      return "bold";
    case "i":
      return "italic";
    case "k":
      return "link";
    default:
      return null;
  }
}

type ToolbarButtonConfig = {
  format: MarkdownFormat;
  label: string;
  icon: LucideIcon;
  title?: string;
  keyShortcuts?: string;
};

const TOOLBAR_GROUPS: ToolbarButtonConfig[][] = [
  [
    {
      format: "bold",
      label: "Bold",
      icon: Bold,
      title: "Bold (Ctrl/Cmd+B)",
      keyShortcuts: "Control+B Meta+B"
    },
    {
      format: "italic",
      label: "Italic",
      icon: Italic,
      title: "Italic (Ctrl/Cmd+I)",
      keyShortcuts: "Control+I Meta+I"
    },
    { format: "strikethrough", label: "Strikethrough", icon: Strikethrough }
  ],
  [
    { format: "heading2", label: "Heading 2", icon: Heading2 },
    { format: "heading3", label: "Heading 3", icon: Heading3 }
  ],
  [
    { format: "bulletList", label: "Bulleted list", icon: List },
    { format: "numberedList", label: "Numbered list", icon: ListOrdered },
    { format: "quote", label: "Quote", icon: TextQuote }
  ],
  [
    {
      format: "link",
      label: "Link",
      icon: Link,
      title: "Link (Ctrl/Cmd+K)",
      keyShortcuts: "Control+K Meta+K"
    },
    { format: "code", label: "Inline code", icon: Code }
  ]
];

const BUTTON_CLASS =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-chestnut transition hover:border-chestnut/20 hover:bg-chestnut/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-transparent disabled:hover:bg-transparent dark:text-dark-text dark:hover:bg-dark-surface dark:focus-visible:ring-caramel/70 dark:focus-visible:ring-offset-dark-bg";

type MarkdownToolbarProps = {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
  children?: ReactNode;
};

export default function MarkdownToolbar({ textareaRef, disabled = false, children }: MarkdownToolbarProps) {
  const handleFormat = (format: MarkdownFormat) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    applyMarkdownFormat(textarea, format);
  };

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className="flex flex-wrap items-center gap-1 rounded-lg border border-desert-tan-dark bg-white p-1 dark:border-dark-muted dark:bg-dark-bg"
    >
      {TOOLBAR_GROUPS.map((group, groupIndex) => (
        <div key={groupIndex} className="flex items-center gap-1">
          {groupIndex > 0 && (
            <span aria-hidden="true" className="mx-1 h-6 w-px bg-desert-tan-dark dark:bg-dark-muted" />
          )}
          {group.map(({ format, label, icon: Icon, title, keyShortcuts }) => (
            <button
              key={format}
              type="button"
              aria-label={label}
              title={title ?? label}
              aria-keyshortcuts={keyShortcuts}
              disabled={disabled}
              className={BUTTON_CLASS}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleFormat(format)}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={2} />
            </button>
          ))}
        </div>
      ))}
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
