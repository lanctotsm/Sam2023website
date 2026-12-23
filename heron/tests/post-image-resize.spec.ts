import { test, expect, type Page } from "@playwright/test";
import { loginAsDevAdmin } from "./helpers/auth";

const PIXEL = "/apple-touch-icon.png";

async function openEditor(page: Page) {
  await loginAsDevAdmin(page);
  await page.goto("/admin/posts");
  const editor = page.getByLabel("Content (Markdown)");
  const preview = page.locator(".markdown-body");
  await expect(editor).toBeVisible();
  return { editor, preview };
}

test.describe("Post image size and inline placement", () => {
  test("resizes an image from the preview and keeps the size in markdown", async ({ page }) => {
    const { editor, preview } = await openEditor(page);

    await editor.fill(`![Pixel](${PIXEL})`);
    const image = preview.locator("img");
    await expect(image).toBeVisible();

    await image.click();
    const dialog = page.getByRole("dialog", { name: "Resize image" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Small (240px)" }).click();
    await dialog.getByRole("button", { name: "Apply size" }).click();

    await expect(editor).toHaveValue(`![Pixel](${PIXEL} =240)`);
    await expect(image).toHaveCSS("width", "240px");
  });

  test("validates custom size and moves only the image at the cursor", async ({ page }) => {
    const { editor } = await openEditor(page);
    const first = `![First](${PIXEL})`;
    const second = `![Second](${PIXEL} "A caption")`;
    const markdown = `${first}\n\nLook here\n\n${second}`;
    await editor.fill(markdown);
    await editor.evaluate((textarea: HTMLTextAreaElement) => {
      const cursor = textarea.value.indexOf("![Second]") + 2;
      textarea.setSelectionRange(cursor, cursor);
    });
    await page.getByRole("button", { name: "Resize Image", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "Resize image" });
    await expect(dialog.getByRole("img", { name: "Second" })).toBeVisible();
    await expect(dialog.getByRole("radio", { name: /Own line/ })).toBeChecked();
    await dialog.getByRole("button", { name: "Custom" }).click();
    const width = dialog.getByLabel("Width", { exact: true });
    await expect(width).toHaveValue("320");
    await expect(width).toHaveAttribute("min", "16");
    await expect(width).toHaveAttribute("max", "4000");
    await width.fill("2");
    await expect(dialog.getByText("Enter a width from 16px to 4000px.")).toBeVisible();
    await expect(dialog.getByText("The image will use the full content width.")).toBeHidden();
    await dialog.getByLabel("Unit").selectOption("%");
    await expect(width).toHaveAttribute("min", "5");
    await expect(width).toHaveAttribute("max", "100");
    const percentError = dialog.getByText("Enter a width from 5% to 100%.");
    await expect(percentError).toBeVisible();
    await expect(dialog.getByText("The image will use the full content width.")).toBeHidden();
    const apply = dialog.getByRole("button", { name: "Apply size" });
    await apply.click();
    await expect(dialog).toBeVisible();
    await expect(editor).toHaveValue(markdown);

    await dialog.getByRole("button", { name: "Full width" }).click();
    await expect(dialog.getByText("The image will use the full content width.")).toBeVisible();
    await dialog.getByRole("radio", { name: /Inline with text/ }).check();
    await expect(dialog.getByText("The image will display at 240px wide.")).toBeVisible();
    await dialog.getByRole("button", { name: "Custom" }).click();
    await expect(width).toHaveValue("2");
    await expect(percentError).toBeHidden();
    await expect(dialog.getByText("The image will use the full content width.")).toBeHidden();
    await width.fill("42");
    await expect(dialog.getByText("The image will display at 42% wide.")).toBeVisible();
    await apply.click();

    await expect(editor).toHaveValue(`${first}\n\nLook here ![Second](${PIXEL} =42% "A caption")`);
  });

  test("inserts a sized image inline with surrounding text", async ({ page }) => {
    const { editor, preview } = await openEditor(page);

    await editor.fill(`Look ![Pixel](${PIXEL} =80) here`);
    await expect(preview.locator("img")).toHaveCSS("width", "80px");
    await expect(preview.locator("img")).toHaveCSS("display", "inline");
    await expect(preview.locator("p")).toContainText("Look");
    await expect(preview.locator("p")).toContainText("here");
    await expect(preview.locator("p img")).toHaveCount(1);
  });
});
