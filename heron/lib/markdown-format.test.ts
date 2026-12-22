import { describe, expect, it } from "vitest";
import { applyMarkdownEdit, getMarkdownEdit, type MarkdownFormat } from "./markdown-format";

/**
 * Notation: `‹` and `›` mark a selection, `|` marks a caret.
 * Input and output use the same notation.
 */
function parseInput(input: string): { value: string; start: number; end: number } {
  const open = input.indexOf("‹");
  const close = input.indexOf("›");
  if (open !== -1 && close !== -1) {
    return { value: input.replace("‹", "").replace("›", ""), start: open, end: close - 1 };
  }
  const caret = input.indexOf("|");
  return { value: input.replace("|", ""), start: caret, end: caret };
}

function render(value: string, start: number, end: number): string {
  if (start === end) {
    return value.slice(0, start) + "|" + value.slice(start);
  }
  return value.slice(0, start) + "‹" + value.slice(start, end) + "›" + value.slice(end);
}

function run(format: MarkdownFormat, input: string): string {
  const { value, start, end } = parseInput(input);
  const edit = getMarkdownEdit(format, value, start, end);
  return render(applyMarkdownEdit(value, edit), edit.selectionStart, edit.selectionEnd);
}

describe("inline formats", () => {
  describe("empty selection", () => {
    it("inserts a bold pair with the caret between", () => {
      expect(run("bold", "hel|lo")).toBe("hel**|**lo");
    });

    it("removes a bold pair the caret sits between", () => {
      expect(run("bold", "**|**")).toBe("|");
    });

    it("inserts a strikethrough and code pair", () => {
      expect(run("strikethrough", "a|b")).toBe("a~~|~~b");
      expect(run("code", "a|b")).toBe("a`|`b");
    });

    it("removes a code pair the caret sits between", () => {
      expect(run("code", "a`|`b")).toBe("a|b");
    });

    it("inserts an italic pair when the caret sits in a bold pair", () => {
      expect(run("italic", "**|**")).toBe("***|***");
    });

    it("removes an italic pair the caret sits between", () => {
      expect(run("italic", "*|*")).toBe("|");
    });

    it("keeps the caret when a bold pair is at the document end", () => {
      expect(run("bold", "hello|")).toBe("hello**|**");
    });
  });

  describe("selection", () => {
    it("wraps the selection and keeps the inner text selected", () => {
      expect(run("bold", "‹hello›")).toBe("**‹hello›**");
    });

    it("wraps after the block prefix when a single whole line is selected", () => {
      expect(run("bold", "‹- item›")).toBe("- **‹item›**");
      expect(run("italic", "‹## Title\n›next")).toBe("## *‹Title›*\nnext");
      expect(run("bold", "‹- **item**›")).toBe("- ‹item›");
    });

    it("leaves a selection inside the block prefix unchanged", () => {
      expect(run("bold", "‹-› item")).toBe("‹-› item");
    });

    it("toggles bold off when the markers sit outside the selection", () => {
      expect(run("bold", "**‹hello›**")).toBe("‹hello›");
    });

    it("toggles bold off when the selection includes the markers", () => {
      expect(run("bold", "‹**hello**›")).toBe("‹hello›");
    });

    it("round trips bold on and off", () => {
      const wrapped = run("bold", "‹hello›");
      expect(run("bold", wrapped)).toBe("‹hello›");
    });

    it("wraps strikethrough and toggles it off", () => {
      expect(run("strikethrough", "‹x›")).toBe("~~‹x›~~");
      expect(run("strikethrough", "~~‹x›~~")).toBe("‹x›");
    });

    it("toggles code off when the selection includes the markers", () => {
      expect(run("code", "‹`x`›")).toBe("‹x›");
    });

    it("wraps code outside a selection that is not already wrapped", () => {
      expect(run("code", "‹x›")).toBe("`‹x›`");
    });

    it("keeps whitespace outside the markers", () => {
      expect(run("bold", "‹  hello  ›")).toBe("  **‹hello›**  ");
    });

    it("unwraps trimmed inner markers and keeps whitespace outside", () => {
      expect(run("bold", " ‹ **x** › ")).toBe("  ‹x›  ");
      expect(run("bold", "‹ **x** ›")).toBe(" ‹x› ");
    });

    it("treats a whitespace-only selection as a caret at its end", () => {
      expect(run("bold", "a‹ ›b")).toBe("a **|**b");
    });

    it("wraps a selection made only of asterisks without treating it as formatted", () => {
      expect(run("italic", "‹**›")).toBe("*‹**›*");
    });
  });

  describe("bold and italic nesting", () => {
    it("adds italic inside bold", () => {
      expect(run("italic", "**‹hello›**")).toBe("***‹hello›***");
    });

    it("removes bold from italic inside bold", () => {
      expect(run("bold", "***‹hello›***")).toBe("*‹hello›*");
    });

    it("adds bold inside italic", () => {
      expect(run("bold", "*‹hello›*")).toBe("***‹hello›***");
    });

    it("removes italic from bold and italic", () => {
      expect(run("italic", "***‹hello›***")).toBe("**‹hello›**");
    });

    it("does not mistake bold for italic when toggling italic off", () => {
      expect(run("italic", "**‹hello›**")).not.toBe("‹hello›");
    });

    it("removes italic when the markers sit outside a one-star run", () => {
      expect(run("italic", "*‹hello›*")).toBe("‹hello›");
    });
  });
});

describe("multi-line inline formats", () => {
  it("wraps each line separately", () => {
    expect(run("bold", "‹a\nb›")).toBe("‹**a**\n**b**›");
  });

  it("wraps after list prefixes so the list stays intact", () => {
    expect(run("bold", "‹- a\n- b›")).toBe("- ‹**a**\n- **b**›");
  });

  it("does not match a bullet inside bold text", () => {
    expect(run("bold", "‹**bold**›")).toBe("‹bold›");
  });

  it("leaves blank lines unchanged", () => {
    expect(run("italic", "‹a\n\nb›")).toBe("‹*a*\n\n*b*›");
  });

  it("only affects the selected portion of a partial first line", () => {
    expect(run("bold", "a ‹b\nc›")).toBe("a ‹**b**\n**c**›");
  });

  it("does not double wrap a line that is already wrapped", () => {
    expect(run("bold", "‹**a**\nb›")).toBe("‹**a**\n**b**›");
  });

  it("unwraps every line when all are already wrapped", () => {
    expect(run("bold", "‹**a**\n**b**›")).toBe("‹a\nb›");
  });

  it("ignores a trailing newline so the next line is not included", () => {
    expect(run("bold", "‹a\n›b")).toBe("**‹a›**\nb");
  });

  it("does not wrap the line a multi-line selection ends at the start of", () => {
    expect(run("strikethrough", "‹a\nb\n›c")).toBe("‹~~a~~\n~~b~~›\nc");
  });
});

describe("link", () => {
  it("wraps the selection and selects the url placeholder", () => {
    expect(run("link", "‹hello›")).toBe("[hello](‹url›)");
  });

  it("uses an http URL selection as the link target and selects the text", () => {
    expect(run("link", "‹https://example.com›")).toBe("[‹link text›](https://example.com)");
  });

  it("does not treat a URL with whitespace as a link target", () => {
    expect(run("link", "‹https://a b›")).toBe("[https://a b](‹url›)");
  });

  it("inserts a link with the text selected when the selection is empty", () => {
    expect(run("link", "a|b")).toBe("a[‹link text›](url)b");
  });

  it("keeps whitespace outside the link", () => {
    expect(run("link", "‹ hi ›")).toBe(" [hi](‹url›) ");
  });
});

describe("heading and block formats", () => {
  it("adds and removes heading2", () => {
    expect(run("heading2", "‹hi›")).toBe("‹## hi›");
    expect(run("heading2", "‹## hi›")).toBe("‹hi›");
  });

  it("replaces an existing heading level", () => {
    expect(run("heading3", "‹## hi›")).toBe("‹### hi›");
    expect(run("heading2", "‹### hi›")).toBe("‹## hi›");
  });

  it("applies a heading to every non-blank line and keeps blank lines", () => {
    expect(run("heading2", "‹a\n\nb›")).toBe("‹## a\n\n## b›");
  });

  it("does not include a line the selection ends at the start of", () => {
    expect(run("heading2", "‹a\n›b")).toBe("‹## a›\nb");
  });

  it("puts the caret after the prefix on an empty line", () => {
    expect(run("heading2", "|")).toBe("## |");
  });

  it("shifts the caret by the prefix length change", () => {
    expect(run("heading2", "hi|")).toBe("## hi|");
    expect(run("heading2", "## hi|")).toBe("hi|");
  });
});

describe("list and quote formats", () => {
  it("adds and removes a bullet list", () => {
    expect(run("bulletList", "‹a\nb›")).toBe("‹- a\n- b›");
    expect(run("bulletList", "‹- a\n- b›")).toBe("‹a\nb›");
  });

  it("recognises * and + bullets when toggling off", () => {
    expect(run("bulletList", "‹* a\n+ b›")).toBe("‹a\nb›");
  });

  it("leaves blank lines unchanged for bullets", () => {
    expect(run("bulletList", "‹a\n\nb›")).toBe("‹- a\n\n- b›");
  });

  it("numbers non-blank lines only", () => {
    expect(run("numberedList", "‹a\n\nb›")).toBe("‹1. a\n\n2. b›");
  });

  it("toggles a numbered list off", () => {
    expect(run("numberedList", "‹1. a\n2. b›")).toBe("‹a\nb›");
  });

  it("replaces a numbered list with a bullet list", () => {
    expect(run("bulletList", "‹1. a\n2. b›")).toBe("‹- a\n- b›");
  });

  it("replaces a bullet list with a numbered list", () => {
    expect(run("numberedList", "‹- a›")).toBe("‹1. a›");
  });

  it("preserves leading indentation for lists", () => {
    expect(run("bulletList", "‹  a\n  b›")).toBe("‹  - a\n  - b›");
  });

  it("adds and removes a quote", () => {
    expect(run("quote", "‹a\nb›")).toBe("‹> a\n> b›");
    expect(run("quote", "‹> a\n> b›")).toBe("‹a\nb›");
  });

  it("does not match bold text as a bullet", () => {
    expect(run("bulletList", "‹**bold**›")).toBe("‹- **bold**›");
  });

  it("moves the caret with the prefix when adding a bullet", () => {
    expect(run("bulletList", "hel|lo")).toBe("- hel|lo");
  });

  it("moves the caret back when removing a bullet", () => {
    expect(run("bulletList", "- hel|lo")).toBe("hel|lo");
  });

  it("keeps the caret after the prefix on an empty line", () => {
    expect(run("bulletList", "|")).toBe("- |");
    expect(run("numberedList", "|")).toBe("1. |");
  });

  it("keeps the caret at the document end", () => {
    expect(run("quote", "hi|")).toBe("> hi|");
  });
});

describe("empty document", () => {
  it("inserts inline markers with the caret between", () => {
    expect(run("bold", "|")).toBe("**|**");
  });

  it("inserts a link with the text selected", () => {
    expect(run("link", "|")).toBe("[‹link text›](url)");
  });

  it("inserts a list prefix with the caret after it", () => {
    expect(run("bulletList", "|")).toBe("- |");
  });
});
