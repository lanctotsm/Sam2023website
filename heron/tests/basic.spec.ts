import { test, expect } from "@playwright/test";

test("has title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Samuel Lanctot/);
});

test("loads Google Tag Manager only when a container ID is configured", async ({ page }) => {
  const gtmId = (process.env.HERON_SAM_PUBLIC_GTM_ID || "").trim();
  const response = await page.goto("/");
  const csp = response?.headers()["content-security-policy"] ?? "";

  if (!/^GTM-[A-Z0-9]+$/.test(gtmId)) {
    expect(csp).not.toContain("googletagmanager.com");
    await expect(page.locator('script[src*="googletagmanager.com/gtm.js"]')).toHaveCount(0);
    return;
  }

  expect(csp).toContain("https://www.googletagmanager.com");
  expect(csp).toContain("https://*.google-analytics.com");
  await expect(
    page.locator(`script[src="https://www.googletagmanager.com/gtm.js?id=${gtmId}"]`)
  ).toHaveCount(1);
});

test("public pages have distinct metadata and a working share image", async ({ page, request }) => {
  for (const [path, title] of [["/", "Samuel Lanctot"], ["/posts", "Posts"], ["/albums", "Photography"]]) {
    await page.goto(path);
    await expect(page).toHaveTitle(new RegExp(title));
    await expect(page.locator('meta[name="description"]')).not.toHaveAttribute("content", "Modern SQLite CMS");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new URL(path, "http://localhost:3000").href.replace(/\/$/, ""));
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/social-image$/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  }
  const image = await request.get("/social-image");
  expect(image.ok()).toBeTruthy();
  expect(image.headers()["content-type"]).toContain("image/png");
  expect((await image.body()).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});

test("navigation links are present", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation").first();
  await expect(nav).toBeVisible();
  await expect(page.getByRole("link", { name: /About/i }).first()).toBeVisible();
});
