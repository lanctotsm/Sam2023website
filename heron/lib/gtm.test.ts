import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_GTM_ID,
  googleTagManagerNoscriptSrc,
  isGoogleTagManagerEnabled,
  resolveGtmId
} from "./gtm";

describe("resolveGtmId", () => {
  const original = process.env.NEXT_PUBLIC_GTM_ID;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_GTM_ID;
    } else {
      process.env.NEXT_PUBLIC_GTM_ID = original;
    }
  });

  it("uses the site container when the env var is unset", () => {
    delete process.env.NEXT_PUBLIC_GTM_ID;
    expect(resolveGtmId()).toBe(DEFAULT_GTM_ID);
    expect(resolveGtmId(undefined)).toBe("GTM-W3F65BVG");
  });

  it("accepts a trimmed container ID", () => {
    expect(resolveGtmId("  GTM-W3F65BVG  ")).toBe("GTM-W3F65BVG");
    expect(resolveGtmId("GTM-ABC123")).toBe("GTM-ABC123");
  });

  it("disables Tag Manager for empty or invalid values", () => {
    expect(resolveGtmId("")).toBe("");
    expect(resolveGtmId("   ")).toBe("");
    expect(resolveGtmId("G-XXXX")).toBe("");
    expect(resolveGtmId("GTM-abc")).toBe("");
    expect(resolveGtmId("https://www.googletagmanager.com/gtm.js?id=GTM-W3F65BVG")).toBe("");
    expect(isGoogleTagManagerEnabled("")).toBe(false);
  });

  it("builds the noscript iframe URL from the container ID", () => {
    expect(googleTagManagerNoscriptSrc("GTM-W3F65BVG")).toBe(
      "https://www.googletagmanager.com/ns.html?id=GTM-W3F65BVG"
    );
  });
});
