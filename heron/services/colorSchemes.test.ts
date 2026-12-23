import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COLOR_SCHEMES } from "@/lib/colorSchemes";

const revalidateTag = vi.fn();

vi.mock("next/cache", () => ({
    unstable_cache: (fn: unknown) => fn,
    revalidateTag: (...args: unknown[]) => revalidateTag(...args),
}));

const tempDirs: string[] = [];
const originalDbPath = process.env.CMS_DB_PATH;

afterEach(() => {
    process.env.CMS_DB_PATH = originalDbPath;
    vi.resetModules();
    for (const dir of tempDirs.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

async function loadService() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-schemes-"));
    tempDirs.push(dir);
    process.env.CMS_DB_PATH = path.join(dir, "cms.db");
    revalidateTag.mockReset();
    vi.resetModules();
    return import("./colorSchemes");
}

describe("stored color schemes", () => {
    it("seeds the six base templates without overwriting later edits", async () => {
        const service = await loadService();
        const seeded = await service.listStoredColorSchemes();
        expect(seeded.map((scheme) => scheme.id)).toEqual([
            "desert",
            "ink",
            "forest",
            "ocean",
            "rose",
            "slate",
        ]);

        const edited = await service.updateStoredColorScheme("ocean", {
            tokens: { ...COLOR_SCHEMES.ocean.tokens, canvas: "#112233" },
        });
        expect(edited.tokens.canvas).toBe("#112233");
        expect(revalidateTag).toHaveBeenCalledWith("color-schemes", { expire: 0 });

        const again = await service.listStoredColorSchemes();
        expect(again.find((scheme) => scheme.id === "ocean")?.tokens.canvas).toBe("#112233");
    });

    it("creates, resets, and deletes schemes", async () => {
        const service = await loadService();
        const custom = await service.createCustomColorScheme({
            label: "North Studio",
            sourceId: "forest",
        });
        expect(custom.id).toBe("north-studio");
        expect(custom.builtin).toBe(false);
        expect(custom.tokens.canvas).toBe(COLOR_SCHEMES.forest.tokens.canvas);

        await service.updateStoredColorScheme("desert", {
            label: "Desert edited",
            tokens: { ...COLOR_SCHEMES.desert.tokens, canvas: "#abcdef" },
        });
        const reset = await service.resetBuiltinColorScheme("desert");
        expect(reset.label).toBe("Desert");
        expect(reset.tokens.canvas).toBe(COLOR_SCHEMES.desert.tokens.canvas);

        await service.deleteCustomColorScheme(custom.id);
        const remaining = await service.listStoredColorSchemes();
        expect(remaining.some((scheme) => scheme.id === custom.id)).toBe(false);
        await expect(service.deleteCustomColorScheme("desert")).rejects.toThrow("Base templates cannot be deleted");
    });
});
