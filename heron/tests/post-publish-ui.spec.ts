import { test, expect, type Page } from "@playwright/test";
import { loginAsDevAdmin } from "./helpers/auth";

async function fillPostBasics(page: Page, title: string, slug: string) {
  await page.getByPlaceholder("Post title").fill(title);
  await page.getByPlaceholder("post-url-slug").fill(slug);
  await page.getByLabel("Content (Markdown)").fill("Publish UI body");
}

test.describe("Post publish actions", () => {
  test("schedules a future post, hides it publicly, then publishes it now", async ({ page, request }) => {
    await loginAsDevAdmin(page);
    await page.goto("/admin/posts");

    await expect(page.getByRole("button", { name: "Post Now" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save as Draft" })).toBeVisible();

    const slug = `e2e-publish-ui-${Date.now()}`;
    const title = `E2E publish UI ${slug}`;
    await fillPostBasics(page, title, slug);

    const goLive = page.getByLabel("Go live on");
    await expect(goLive).toHaveCount(0);
    await page.getByRole("button", { name: "Schedule", exact: true }).click();
    await expect(goLive).toBeVisible();
    await expect(goLive).toHaveAttribute("required", "");
    await expect(page.getByRole("button", { name: "Post Now" })).toHaveCount(0);

    const missingDateError = page.locator("#main-content").getByText("Pick a date and time for this post to go live.");
    await goLive.fill("");
    await page.getByRole("button", { name: "Schedule Post" }).click();
    await expect(missingDateError).toBeVisible();
    await page.getByRole("button", { name: "Don't Schedule" }).click();
    await expect(missingDateError).toHaveCount(0);
    await expect(goLive).toHaveCount(0);
    await page.getByRole("button", { name: "Schedule", exact: true }).click();
    await expect(goLive).not.toHaveValue("");

    const createResponse = page.waitForResponse(
      (response) => response.url().includes("/api/posts") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Schedule Post" }).click();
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
      await expect(goLive).not.toHaveValue("");
      await expect(page.getByRole("button", { name: "Revert to Draft" })).toBeVisible();
      await page.getByRole("button", { name: "Don't Schedule" }).click();

      const updateResponse = page.waitForResponse(
        (response) =>
          response.url().includes(`/api/posts/${createdBody.id}`) && response.request().method() === "PUT"
      );
      await page.getByRole("button", { name: "Post Now" }).click();
      const updated = await updateResponse;
      expect(updated.ok()).toBeTruthy();

      const liveCard = page.locator("article").filter({ hasText: title });
      await expect(liveCard.getByText("published", { exact: true })).toBeVisible();

      const publicAfter = await request.get("/api/posts");
      const publicAfterPosts = (await publicAfter.json()) as { slug: string }[];
      expect(publicAfterPosts.some((post) => post.slug === slug)).toBe(true);

      await liveCard.getByRole("button", { name: "Edit" }).click();
      await expect(page.getByRole("button", { name: "Update Post" })).toBeVisible();
    } finally {
      if (createdBody.id) {
        await page.request.delete(`/api/posts/${createdBody.id}`);
      }
    }
  });

  test("posts immediately with one click on Post Now", async ({ page, request }) => {
    await loginAsDevAdmin(page);
    await page.goto("/admin/posts");

    const slug = `e2e-post-now-${Date.now()}`;
    const title = `E2E post now ${slug}`;
    await fillPostBasics(page, title, slug);

    const createResponse = page.waitForResponse(
      (response) => response.url().includes("/api/posts") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Post Now" }).click();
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

  test("saves a draft from the Save as Draft button", async ({ page, request }) => {
    await loginAsDevAdmin(page);
    await page.goto("/admin/posts");

    const slug = `e2e-save-draft-${Date.now()}`;
    const title = `E2E save draft ${slug}`;
    await fillPostBasics(page, title, slug);
    await page.getByRole("button", { name: "Schedule", exact: true }).click();

    const createResponse = page.waitForResponse(
      (response) => response.url().includes("/api/posts") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Save as Draft" }).click();
    const created = await createResponse;
    expect(created.status()).toBe(201);
    const createdBody = (await created.json()) as { id?: number; status?: string };

    try {
      expect(createdBody.status).toBe("draft");
      const publicList = await request.get("/api/posts");
      const publicPosts = (await publicList.json()) as { slug: string }[];
      expect(publicPosts.some((post) => post.slug === slug)).toBe(false);
      await expect(page.locator("article").filter({ hasText: title }).getByText("draft", { exact: true })).toBeVisible();
    } finally {
      if (createdBody.id) {
        await page.request.delete(`/api/posts/${createdBody.id}`);
      }
    }
  });

  test("posts as live immediately when the browser clock is ahead", async ({ page, request }) => {
    await loginAsDevAdmin(page);
    await page.clock.setFixedTime(Date.now() + 10 * 60_000);
    await page.goto("/admin/posts");
    const slug = `e2e-clock-ahead-${Date.now()}`;
    await fillPostBasics(page, `E2E clock ahead ${slug}`, slug);

    const createResponse = page.waitForResponse(
      (response) => response.url().includes("/api/posts") && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Post Now" }).click();
    const { id } = (await (await createResponse).json()) as { id: number };
    try {
      const publicPosts = (await (await request.get("/api/posts")).json()) as { slug: string }[];
      expect(publicPosts.some((post) => post.slug === slug)).toBe(true);
    } finally {
      await page.request.delete(`/api/posts/${id}`);
    }
  });

  test("keeps an archived post archived when its edits are saved", async ({ page }) => {
    await loginAsDevAdmin(page);
    const slug = `e2e-archived-${Date.now()}`;
    const title = `E2E archived ${slug}`;
    const created = await page.request.post("/api/posts", {
      data: { title, slug, markdown: "Body", status: "archived" }
    });
    const { id } = (await created.json()) as { id: number };
    try {
      await page.goto("/admin/posts");
      const card = page.locator("article").filter({ hasText: title });
      await card.getByRole("button", { name: "Edit" }).click();
      await page.getByRole("button", { name: "Save as Archived" }).waitFor();
      await page.getByPlaceholder("Brief summary of the post").fill("Edited summary");
      await page.getByRole("button", { name: "Save as Archived" }).click();
      await expect(card.getByText("Edited summary")).toBeVisible();
      await expect(card.getByText("archived", { exact: true })).toBeVisible();
    } finally {
      await page.request.delete(`/api/posts/${id}`);
    }
  });

  test.describe("in another timezone", () => {
    test.use({ timezoneId: "Asia/Tokyo" });

    test("shows the dashboard go-live time in the browser's timezone", async ({ page }) => {
      await loginAsDevAdmin(page);
      const slug = `e2e-timezone-${Date.now()}`;
      const title = `E2E timezone ${slug}`;
      const created = await page.request.post("/api/posts", {
        data: { title, slug, markdown: "Body", status: "published", published_at: "2099-01-01T20:00:00.000Z" }
      });
      const { id } = (await created.json()) as { id: number };
      try {
        await page.goto("/admin/dashboard");
        await expect(page.locator(`time[datetime="2099-01-01T20:00:00.000Z"]`)).toHaveText(
          "Friday, January 2, 2099 at 5:00 AM"
        );
      } finally {
        await page.request.delete(`/api/posts/${id}`);
      }
    });
  });
});
