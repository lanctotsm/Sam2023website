import { test, expect, type Page } from "@playwright/test";
import { loginAsDevAdmin } from "./helpers/auth";

async function fillPostBasics(page: Page, title: string, slug: string) {
  await page.getByPlaceholder("Post title").fill(title);
  await page.getByPlaceholder("post-url-slug").fill(slug);
  await page.getByLabel("Content (Markdown)").fill("Publish UI body");
}

test.describe("Post now vs post in the future", () => {
  test("schedules a future post, hides it publicly, then publishes it now", async ({ page, request }) => {
    await loginAsDevAdmin(page);
    await page.goto("/admin/posts");

    await expect(page.getByText("When should this post go live?")).toBeVisible();
    await expect(page.getByRole("radio", { name: /Post now/ })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Post in the future/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save draft" })).toBeVisible();

    const slug = `e2e-publish-ui-${Date.now()}`;
    const title = `E2E publish UI ${slug}`;
    await fillPostBasics(page, title, slug);

    await page.getByRole("radio", { name: /Post in the future/ }).check();
    await expect(page.getByLabel("Go-live date and time")).toBeVisible();
    await expect(page.getByRole("button", { name: "Schedule post" })).toBeVisible();
    await expect(page.getByText(/This post stays hidden until /)).toBeVisible();

    const createResponse = page.waitForResponse(
      (response) => response.url().includes("/api/posts") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Schedule post" }).click();
    const created = await createResponse;
    expect(created.status()).toBe(201);
    const createdBody = (await created.json()) as { id?: number; status?: string; published_at?: string | null };
    expect(createdBody.status).toBe("published");
    expect(createdBody.published_at).toBeTruthy();
    expect(Date.parse(createdBody.published_at || "")).toBeGreaterThan(Date.now());

    try {
      const scheduledCard = page.locator("article").filter({ hasText: title });
      await expect(scheduledCard.getByText("scheduled", { exact: true })).toBeVisible();
      await expect(scheduledCard.getByText(/Goes live /)).toBeVisible();

      const publicList = await request.get("/api/posts");
      expect(publicList.ok()).toBeTruthy();
      const publicPosts = (await publicList.json()) as { slug: string }[];
      expect(publicPosts.some((post) => post.slug === slug)).toBe(false);

      await scheduledCard.getByRole("button", { name: "Edit" }).click();
      await expect(page.getByRole("radio", { name: /Post in the future/ })).toBeChecked();
      await page.getByRole("radio", { name: /Post now/ }).check();
      await expect(page.getByRole("button", { name: "Post now" })).toBeVisible();

      const updateResponse = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${createdBody.id}`) && response.request().method() === "PUT"
      );
      await page.getByRole("button", { name: "Post now" }).click();
      const updated = await updateResponse;
      expect(updated.ok()).toBeTruthy();

      const liveCard = page.locator("article").filter({ hasText: title });
      await expect(liveCard.getByText("published", { exact: true })).toBeVisible();

      const publicAfter = await request.get("/api/posts");
      const publicAfterPosts = (await publicAfter.json()) as { slug: string }[];
      expect(publicAfterPosts.some((post) => post.slug === slug)).toBe(true);
    } finally {
      if (createdBody.id) {
        await page.request.delete(`/api/posts/${createdBody.id}`);
      }
    }
  });

  test("posts immediately when Post now is selected", async ({ page, request }) => {
    await loginAsDevAdmin(page);
    await page.goto("/admin/posts");

    const slug = `e2e-post-now-${Date.now()}`;
    const title = `E2E post now ${slug}`;
    await fillPostBasics(page, title, slug);
    await page.getByRole("radio", { name: /Post now/ }).check();
    await expect(page.getByText("This post goes live immediately when you save.")).toBeVisible();

    const createResponse = page.waitForResponse(
      (response) => response.url().includes("/api/posts") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Post now" }).click();
    const created = await createResponse;
    expect(created.status()).toBe(201);
    const createdBody = (await created.json()) as { id?: number };

    try {
      const publicList = await request.get("/api/posts");
      const publicPosts = (await publicList.json()) as { slug: string }[];
      expect(publicPosts.some((post) => post.slug === slug)).toBe(true);
      await expect(page.locator("article").filter({ hasText: title }).getByText("published", { exact: true })).toBeVisible();
    } finally {
      if (createdBody.id) {
        await page.request.delete(`/api/posts/${createdBody.id}`);
      }
    }
  });
});
