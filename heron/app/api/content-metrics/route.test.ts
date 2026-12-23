import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { resetRateLimits } from "@/lib/rate-limit";

vi.mock("@/services/content-metrics", () => ({
  recordImageView: vi.fn(),
  recordPostReadTime: vi.fn()
}));

const { recordImageView, recordPostReadTime } = await import("@/services/content-metrics");

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/content-metrics", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "user-agent": "Mozilla/5.0",
      "x-forwarded-for": "203.0.113.10",
      ...headers
    },
    body: JSON.stringify(body)
  });
}

describe("POST /api/content-metrics", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.mocked(recordImageView).mockReset();
    vi.mocked(recordPostReadTime).mockReset();
  });

  it("records an image view", async () => {
    const res = await POST(post({ type: "image_view", imageId: 7 }));
    expect(res.status).toBe(204);
    expect(recordImageView).toHaveBeenCalledWith(7);
  });

  it("records reading time", async () => {
    const res = await POST(post({ type: "post_read", postId: 3, seconds: 42 }));
    expect(res.status).toBe(204);
    expect(recordPostReadTime).toHaveBeenCalledWith(3, 42);
  });

  it.each([
    null,
    {},
    { type: "other" },
    { type: "image_view", imageId: "7" },
    { type: "image_view", imageId: -1 },
    { type: "post_read", postId: 3 },
    { type: "post_read", postId: 3, seconds: -5 },
    { type: "post_read", postId: 3, seconds: 1.5 }
  ])("rejects %j", async (body) => {
    const res = await POST(post(body));
    expect(res.status).toBe(400);
    expect(recordImageView).not.toHaveBeenCalled();
    expect(recordPostReadTime).not.toHaveBeenCalled();
  });

  it("ignores crawlers", async () => {
    const res = await POST(post({ type: "image_view", imageId: 7 }, { "user-agent": "Googlebot/2.1" }));
    expect(res.status).toBe(204);
    expect(recordImageView).not.toHaveBeenCalled();
  });

  it("rejects an oversized body", async () => {
    const res = await POST(post({ type: "image_view", imageId: 7, pad: "a".repeat(300) }));
    expect(res.status).toBe(413);
  });

  it("limits how often one address can report", async () => {
    for (let i = 0; i < 90; i += 1) {
      expect((await POST(post({ type: "image_view", imageId: 7 }))).status).toBe(204);
    }
    expect((await POST(post({ type: "image_view", imageId: 7 }))).status).toBe(429);
  });
});
