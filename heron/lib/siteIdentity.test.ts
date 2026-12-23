import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/settings", () => ({
  getSettings: vi.fn(),
}));

const { getSettings } = await import("@/services/settings");
const { getSiteIdentity } = await import("./siteIdentity");

describe("getSiteIdentity", () => {
  it("falls back to neutral defaults when settings are empty", async () => {
    vi.mocked(getSettings).mockResolvedValue({});
    await expect(getSiteIdentity()).resolves.toEqual({
      name: "Heron",
      title: "Heron",
      description: "A personal site for writing, photography, and projects.",
    });
  });

  it("prefers saved site name, title, and description", async () => {
    vi.mocked(getSettings).mockResolvedValue({
      site_name: "North Studio",
      site_title: "North Studio — Portfolio",
      site_description: "Work and writing from North Studio.",
    });
    await expect(getSiteIdentity()).resolves.toEqual({
      name: "North Studio",
      title: "North Studio — Portfolio",
      description: "Work and writing from North Studio.",
    });
  });

  it("uses the site name as the title when no title is saved", async () => {
    vi.mocked(getSettings).mockResolvedValue({
      site_name: "North Studio",
    });
    await expect(getSiteIdentity()).resolves.toMatchObject({
      name: "North Studio",
      title: "North Studio",
    });
  });
});
