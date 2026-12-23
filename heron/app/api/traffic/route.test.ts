import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { resetRateLimits } from "@/lib/rate-limit";

vi.mock("@/services/traffic", () => ({
  recordTrafficHit: vi.fn(() => ({ visitorId: "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10" }))
}));

const { recordTrafficHit } = await import("@/services/traffic");

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/traffic", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "user-agent": "Mozilla/5.0",
      "x-forwarded-for": "203.0.113.10",
      host: "localhost:3000",
      ...headers
    },
    body: JSON.stringify(body)
  });
}

describe("POST /api/traffic", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.mocked(recordTrafficHit).mockReset();
    vi.mocked(recordTrafficHit).mockReturnValue({ visitorId: "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10" });
  });

  it("records a public path and sets a visitor cookie", async () => {
    const res = await POST(
      post(
        { path: "/posts/hello?x=1", referrer: "https://www.google.com/search?q=sam" },
        { cookie: "heron_vid=2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10" }
      )
    );
    expect(res.status).toBe(204);
    expect(recordTrafficHit).toHaveBeenCalledWith({
      path: "/posts/hello?x=1",
      address: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      country: "XX",
      state: null,
      visitorId: "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10",
      referrerHost: "www.google.com"
    });
    expect(res.headers.get("set-cookie")).toContain("heron_vid=2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10");
    expect(res.headers.get("set-cookie")).not.toContain("Secure");
  });

  it("uses the beacon visitor id when the cookie is not stored yet", async () => {
    const visitorId = "7c2e1a90-4b6d-4f18-9a31-2d8c5e7b1a04";
    const res = await POST(post({ path: "/posts", visitorId }));
    expect(res.status).toBe(204);
    expect(recordTrafficHit).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/posts",
        visitorId
      })
    );
  });

  it("prefers the visitor cookie over a different beacon visitor id", async () => {
    const res = await POST(
      post(
        { path: "/", visitorId: "7c2e1a90-4b6d-4f18-9a31-2d8c5e7b1a04" },
        { cookie: "heron_vid=2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10" }
      )
    );
    expect(res.status).toBe(204);
    expect(recordTrafficHit).toHaveBeenCalledWith(
      expect.objectContaining({
        visitorId: "2f1c0a6e-4b7d-4c91-9a2e-7d5f1b8c3a10"
      })
    );
  });

  it("sets a Secure visitor cookie on the public HTTPS site behind the proxy", async () => {
    const previous = process.env.NEXTAUTH_URL;
    process.env.NEXTAUTH_URL = "https://samlanctot.com";
    try {
      const res = await POST(
        new Request("http://samlanctot.com/api/traffic", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "user-agent": "Mozilla/5.0",
            "x-forwarded-for": "203.0.113.10",
            host: "samlanctot.com"
          },
          body: JSON.stringify({ path: "/" })
        })
      );
      expect(res.status).toBe(204);
      expect(res.headers.get("set-cookie")).toContain("Secure");
    } finally {
      if (previous === undefined) {
        delete process.env.NEXTAUTH_URL;
      } else {
        process.env.NEXTAUTH_URL = previous;
      }
    }
  });

  it("ignores admin paths and crawlers", async () => {
    expect((await POST(post({ path: "/admin/traffic" }))).status).toBe(204);
    expect(
      (
        await POST(
          post({ path: "/" }, { "user-agent": "Googlebot/2.1", "x-forwarded-for": "203.0.113.11" })
        )
      ).status
    ).toBe(204);
    expect(recordTrafficHit).not.toHaveBeenCalled();
  });

  it("rejects an oversized body", async () => {
    const res = await POST(
      new Request("http://localhost:3000/api/traffic", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "content-length": "1200",
          "user-agent": "Mozilla/5.0",
          "x-forwarded-for": "203.0.113.12"
        },
        body: JSON.stringify({ path: `/${"a".repeat(1200)}` })
      })
    );
    expect(res.status).toBe(413);
    expect(recordTrafficHit).not.toHaveBeenCalled();
  });
});
