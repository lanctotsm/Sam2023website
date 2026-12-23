import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";
import { jsonRequest, MOCK_AUTH_USER } from "../../__tests__/helpers";

vi.mock("@/lib/api-utils", () => ({
  getAuthUser: vi.fn(),
  errorResponse: (message: string, status: number) =>
    new Response(JSON.stringify({ error: message }), { status })
}));
vi.mock("@/lib/serializers", () => ({ serializeImage: (image: unknown) => image }));
vi.mock("@/lib/revalidate-public", () => ({ revalidatePublicContent: vi.fn() }));
vi.mock("@/lib/s3", () => ({ deleteObjects: vi.fn() }));
vi.mock("@/services/images", () => ({
  getUnlinkedImages: vi.fn(),
  deleteUnlinkedImage: vi.fn(),
  listImageObjectKeys: vi.fn()
}));

const { getAuthUser } = await import("@/lib/api-utils");
const { deleteObjects } = await import("@/lib/s3");
const { revalidatePublicContent } = await import("@/lib/revalidate-public");
const { getUnlinkedImages, deleteUnlinkedImage, listImageObjectKeys } = await import("@/services/images");

describe("IMAGES /api/images/unlinked", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuthUser).mockResolvedValue(MOCK_AUTH_USER as never);
    vi.mocked(getUnlinkedImages).mockResolvedValue([]);
    vi.mocked(listImageObjectKeys).mockReturnValue([]);
    vi.mocked(deleteObjects).mockResolvedValue(undefined);
  });

  it("GET returns 401 when unauthenticated", async () => {
    vi.mocked(getAuthUser).mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(getUnlinkedImages).not.toHaveBeenCalled();
  });

  it("GET returns unlinked images", async () => {
    vi.mocked(getUnlinkedImages).mockResolvedValue([{ id: 4, s3Key: "uploads/loose/large.jpg" }] as never);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: 4, s3Key: "uploads/loose/large.jpg" }]);
  });

  it("POST rejects a missing or oversized selection", async () => {
    const missing = await POST(jsonRequest("POST", "http://x", {}));
    const oversized = await POST(jsonRequest("POST", "http://x", { ids: Array.from({ length: 201 }, (_, i) => i + 1) }));
    expect(missing.status).toBe(400);
    expect(oversized.status).toBe(400);
    expect(deleteUnlinkedImage).not.toHaveBeenCalled();
  });

  it("POST deletes unlinked images, skips images that are in use, and keeps shared files", async () => {
    vi.mocked(deleteUnlinkedImage).mockImplementation((id: number) => {
      if (id === 1) return ["uploads/loose/large.jpg", "uploads/shared/large.jpg"];
      return null;
    });
    vi.mocked(listImageObjectKeys).mockReturnValue([{ s3Key: "uploads/shared/large.jpg" }]);

    const res = await POST(jsonRequest("POST", "http://x", { ids: [1, 2, 1] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: [1], skipped: [2], storage_failed: [] });
    expect(deleteObjects).toHaveBeenCalledExactlyOnceWith(["uploads/loose/large.jpg"]);
    expect(revalidatePublicContent).toHaveBeenCalledOnce();
  });
});
