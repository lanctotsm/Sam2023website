import { test, expect, type Page } from "@playwright/test";
import { loginAsDevAdmin } from "./helpers/auth";

async function openEditor(page: Page) {
  await loginAsDevAdmin(page);
  await page.goto("/admin/posts");

  const editor = page.getByLabel("Content (Markdown)");
  const toolbar = page.getByRole("toolbar", { name: "Text formatting" });
  const preview = page.locator(".markdown-body");
  await expect(editor).toBeVisible();
  return { editor, toolbar, preview };
}

test.describe("Post editor formatting toolbar", () => {
  test("bold button formats the selection, toggles off, and supports undo", async ({ page }) => {
    const { editor, toolbar, preview } = await openEditor(page);
    const bold = toolbar.getByRole("button", { name: "Bold", exact: true });

    await editor.click();
    await page.keyboard.type("hello");
    await editor.selectText();
    await bold.click();
    await expect(editor).toHaveValue("**hello**");
    await expect(preview.locator("strong")).toHaveText("hello");
    await expect(editor).toBeFocused();

    await bold.click();
    await expect(editor).toHaveValue("hello");

    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).toHaveValue("**hello**");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).toHaveValue("hello");
  });

  test("keyboard shortcuts place the caret inside the markers", async ({ page }) => {
    const { editor, preview } = await openEditor(page);

    await editor.click();
    await page.keyboard.press("ControlOrMeta+i");
    await page.keyboard.type("slanted");
    await expect(editor).toHaveValue("*slanted*");
    await expect(preview.locator("em")).toHaveText("slanted");

    await editor.selectText();
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.type("https://example.com");
    await expect(preview.getByRole("link")).toHaveAttribute("href", "https://example.com");
  });

  test("block buttons format every selected line", async ({ page }) => {
    const { editor, toolbar, preview } = await openEditor(page);

    await editor.fill("one\ntwo");
    await editor.selectText();
    await toolbar.getByRole("button", { name: "Bulleted list" }).click();
    await expect(editor).toHaveValue("- one\n- two");
    await expect(preview.locator("ul > li")).toHaveCount(2);

    await toolbar.getByRole("button", { name: "Numbered list" }).click();
    await expect(editor).toHaveValue("1. one\n2. two");
    await expect(preview.locator("ol > li")).toHaveCount(2);
  });
});
