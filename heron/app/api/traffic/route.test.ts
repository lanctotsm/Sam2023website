import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { resetRateLimits } from "@/lib/rate-limit";

vi.mock("@/services/traffic", () => ({
  recordTrafficHit: vi.fn()
}));

const { recordTrafficHit } = await import("@/services/traffic");

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/traffic", {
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

describe("POST /api/traffic", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.mocked(recordTrafficHit).mockReset();
  });

  it("records a public path", async () => {
    const res = await POST(post({ path: "/posts/hello?x=1" }));
    expect(res.status).toBe(204);
    expect(recordTrafficHit).toHaveBeenCalledWith({
      path: "/posts/hello",
      address: "203.0.113.10",
      userAgent: "Mozilla/5.0",
      country: "XX"
    });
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
          "content-length": "800",
          "user-agent": "Mozilla/5.0",
          "x-forwarded-for": "203.0.113.12"
        },
        body: JSON.stringify({ path: `/${"a".repeat(800)}` })
      })
    );
    expect(res.status).toBe(413);
    expect(recordTrafficHit).not.toHaveBeenCalled();
  });
});
