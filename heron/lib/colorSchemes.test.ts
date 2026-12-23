import { describe, expect, it } from "vitest";
import {
    COLOR_SCHEME_IDS,
    COLOR_SCHEMES,
    DEFAULT_COLOR_SCHEME_ID,
    buildColorSchemeCss,
    parseColorSchemeId,
    parseColorSchemeTokens,
    slugifyColorSchemeId,
} from "./colorSchemes";

const HEX = /^#[0-9a-fA-F]{6}$/;

describe("parseColorSchemeId", () => {
    it("returns desert when the value is missing or invalid", () => {
        expect(parseColorSchemeId(null)).toBe(DEFAULT_COLOR_SCHEME_ID);
        expect(parseColorSchemeId("")).toBe("desert");
        expect(parseColorSchemeId("Neon!")).toBe("desert");
        expect(parseColorSchemeId(" ocean ")).toBe("ocean");
        expect(parseColorSchemeId("custom-scheme")).toBe("custom-scheme");
    });
});

describe("COLOR_SCHEMES", () => {
    it("defines a complete hex palette for every standard template", () => {
        for (const id of COLOR_SCHEME_IDS) {
            const tokens = COLOR_SCHEMES[id].tokens;
            for (const value of Object.values(tokens)) {
                expect(value).toMatch(HEX);
            }
        }
    });
});

describe("buildColorSchemeCss", () => {
    it("scopes token overrides to the scheme id", () => {
        const css = buildColorSchemeCss(COLOR_SCHEMES.ocean);
        expect(css).toContain('html:root[data-color-scheme="ocean"]');
        expect(css).toContain(`--color-chestnut: ${COLOR_SCHEMES.ocean.tokens.chestnut};`);
        expect(css).toContain(`--color-canvas: ${COLOR_SCHEMES.ocean.tokens.canvas};`);
        expect(css).not.toContain("neon");
    });
});

describe("parseColorSchemeTokens", () => {
    it("accepts a complete hex palette and rejects incomplete values", () => {
        expect(parseColorSchemeTokens(COLOR_SCHEMES.desert.tokens)).toEqual(
            Object.fromEntries(
                Object.entries(COLOR_SCHEMES.desert.tokens).map(([key, value]) => [key, value.toLowerCase()])
            )
        );
        expect(parseColorSchemeTokens({ canvas: "#ffffff" })).toBeNull();
    });
});

describe("slugifyColorSchemeId", () => {
    it("turns a scheme name into a stable id", () => {
        expect(slugifyColorSchemeId("North Studio")).toBe("north-studio");
        expect(slugifyColorSchemeId("")).toBe("custom");
    });
});
