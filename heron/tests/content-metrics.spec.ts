import { test, expect, type Page } from "@playwright/test";
import { loginAsDevAdmin } from "./helpers/auth";

type Metrics = {
  posts: Record<number, { views: number; readSeconds: number }>;
  albums: Record<number, { views: number }>;
  images: Record<number, { views: number }>;
};

async function readMetrics(page: Page): Promise<Metrics> {
  const response = await page.request.get("/api/admin/content-metrics");
  expect(response.ok()).toBe(true);
  return response.json();
}

test.describe("Content metrics", () => {
  test("are not public", async ({ request }) => {
    expect((await request.get("/api/admin/content-metrics")).status()).toBe(401);
  });

  test("count a post view and its reading time, and show them to the admin", async ({ page }) => {
    await loginAsDevAdmin(page);
    const slug = `metrics-${Date.now()}`;
    const created = await page.request.post("/api/posts", {
      data: { title: `Metrics ${slug}`, slug, markdown: "Some words to read.", status: "published" }
    });
    expect(created.status()).toBe(201);
    const { id } = (await created.json()) as { id: number };

    try {
      await page.goto(`/posts/${slug}`);
      await expect(page.getByRole("heading", { name: `Metrics ${slug}` })).toBeVisible();
      await expect.poll(async () => (await readMetrics(page)).posts[id]?.views).toBe(1);

      // Reading time is only sent once enough of it has passed to report.
      await page.waitForTimeout(3000);
      await page.goto("/admin/posts");
      await expect.poll(async () => (await readMetrics(page)).posts[id]?.readSeconds ?? 0).toBeGreaterThanOrEqual(2);

      await page.reload();
      const row = page.locator("article", { hasText: `/${slug}` });
      await expect(row).toContainText("1 view · <1 minute read");
    } finally {
      await page.request.delete(`/api/posts/${id}`);
    }
  });

  test("count an album view and each photo opened, once per page load", async ({ page }) => {
    await loginAsDevAdmin(page);
    const albums = (await (await page.request.get("/api/albums")).json()) as {
      id: number;
      slug: string;
      photo_count: number;
    }[];
    const album = albums.find((item) => item.photo_count >= 3);
    test.skip(!album, "Needs an album with at least three photos");
    const images = (await (await page.request.get(`/api/albums/${album!.id}/images`)).json()) as { id: number }[];
    const before = await readMetrics(page);
    const imageViews = (metrics: Metrics) => images.slice(0, 3).map(({ id }) => metrics.images[id]?.views ?? 0);
    const [first, second, third] = imageViews(before);

    await page.goto(`/albums/${album!.slug}`);
    await page.locator("article > div > div.relative > button").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect.poll(async () => imageViews(await readMetrics(page))).toEqual([first + 1, second, third]);

    // The second photo is only passed over on the way to the third.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => imageViews(await readMetrics(page))).toEqual([first + 1, second, third + 1]);

    await page.keyboard.press("Home");
    await page.waitForTimeout(1500);
    const after = await readMetrics(page);
    expect(imageViews(after)).toEqual([first + 1, second, third + 1]);
    expect(after.albums[album!.id].views).toBe((before.albums[album!.id]?.views ?? 0) + 1);
  });

  test("show view counts to visitors only while the setting is on", async ({ page, browser }) => {
    await loginAsDevAdmin(page);
    const slug = `public-views-${Date.now()}`;
    const albums = (await (await page.request.get("/api/albums")).json()) as {
      id: number;
      slug: string;
      photo_count: number;
    }[];
    const album = albums.find((item) => item.photo_count >= 1);
    test.skip(!album, "Needs an album with a photo");
    const [image] = (await (await page.request.get(`/api/albums/${album!.id}/images`)).json()) as { id: number }[];
    const created = await page.request.post("/api/posts", {
      data: { title: slug, slug, markdown: `Words.\n\n[[album:${album!.slug}]]`, status: "published" }
    });
    expect(created.status()).toBe(201);
    const { id } = (await created.json()) as { id: number };
    await page.request.post("/api/content-metrics", { data: { type: "image_view", imageId: image.id } });

    const visitor = await (await browser.newContext()).newPage();
    const setPublic = async (value: "true" | "false") => {
      await page.goto("/admin/settings");
      const toggle = page.getByRole("switch", { name: "Show view counts to visitors" });
      await expect(toggle).toBeVisible();
      if ((await toggle.getAttribute("aria-checked")) !== value) await toggle.click();
      await page.locator("#settings-save-btn").click();
      await expect(page.getByText(/Settings saved at/)).toBeVisible();
    };
    const views = visitor.locator("main").getByText(/^[\d,]+ views?$/);
    const photo = visitor.getByRole("dialog").getByText(/^[\d,]+ views?$/);
    const thumbnail = visitor.locator("article > div > div.relative > button").first();

    try {
      await setPublic("false");
      await visitor.goto(`/posts/${slug}`);
      await expect.poll(async () => (await readMetrics(page)).posts[id]?.views).toBe(1);
      await visitor.reload();
      await expect(visitor.getByText("1 min read")).toBeVisible();
      await expect(views).toHaveCount(0);
      await visitor.goto(`/albums/${album!.slug}`);
      await thumbnail.click();
      await expect(visitor.getByRole("dialog")).toBeVisible();
      await expect(photo).toHaveCount(0);

      await setPublic("true");
      await visitor.goto(`/posts/${slug}`);
      await expect(views.first()).toBeVisible();
      await thumbnail.click();
      await expect(photo).toBeVisible();
      await visitor.goto(`/albums/${album!.slug}`);
      await expect(views.first()).toBeVisible();
      await thumbnail.click();
      await expect(photo).toBeVisible();

      await setPublic("false");
      await visitor.goto(`/albums/${album!.slug}`);
      await expect(visitor.getByText(/^\d+ photos?$/)).toBeVisible();
      await expect(views).toHaveCount(0);
    } finally {
      await page.request.put("/api/settings", { data: { key: "public_view_counts", value: "false" } });
      await page.request.delete(`/api/posts/${id}`);
      await visitor.context().close();
    }
  });
});
