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
