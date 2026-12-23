import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { MOCK_AUTH_USER } from "@/app/api/__tests__/helpers";

vi.mock("@/lib/api-utils", () => ({
  getAuthUser: vi.fn(),
  errorResponse: (msg: string, status: number) => new Response(JSON.stringify({ error: msg }), { status })
}));

vi.mock("@/services/content-metrics", () => ({ getContentMetrics: vi.fn() }));

const { getAuthUser } = await import("@/lib/api-utils");
const { getContentMetrics } = await import("@/services/content-metrics");

describe("GET /api/admin/content-metrics", () => {
  beforeEach(() => {
    vi.mocked(getAuthUser).mockResolvedValue(null);
    vi.mocked(getContentMetrics).mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    expect((await GET()).status).toBe(401);
    expect(getContentMetrics).not.toHaveBeenCalled();
  });

  it("returns counters to an admin", async () => {
    const metrics = { posts: { 1: { views: 2, readSeconds: 90 } }, albums: {}, images: {} };
    vi.mocked(getAuthUser).mockResolvedValue(MOCK_AUTH_USER);
    vi.mocked(getContentMetrics).mockReturnValue(metrics);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(metrics);
  });
});
