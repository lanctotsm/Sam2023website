import { afterEach, describe, expect, it } from "vitest";
import {
  googleTagManagerNoscriptSrc,
  isGoogleTagManagerEnabled,
  resolveGtmId
} from "./gtm";

describe("resolveGtmId", () => {
  const original = process.env.HERON_SAM_PUBLIC_GTM_ID;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.HERON_SAM_PUBLIC_GTM_ID;
    } else {
      process.env.HERON_SAM_PUBLIC_GTM_ID = original;
    }
  });

  it("disables Tag Manager when the env var is unset", () => {
    delete process.env.HERON_SAM_PUBLIC_GTM_ID;
    expect(resolveGtmId()).toBe("");
    expect(resolveGtmId(undefined)).toBe("");
    expect(isGoogleTagManagerEnabled()).toBe(false);
  });

  it("accepts a trimmed container ID", () => {
    expect(resolveGtmId("  GTM-TEST123  ")).toBe("GTM-TEST123");
    expect(resolveGtmId("GTM-ABC123")).toBe("GTM-ABC123");
  });

  it("disables Tag Manager for empty or invalid values", () => {
    expect(resolveGtmId("")).toBe("");
    expect(resolveGtmId("   ")).toBe("");
    expect(resolveGtmId("G-XXXX")).toBe("");
    expect(resolveGtmId("GTM-abc")).toBe("");
    expect(resolveGtmId("https://www.googletagmanager.com/gtm.js?id=GTM-TEST123")).toBe("");
    expect(isGoogleTagManagerEnabled("")).toBe(false);
  });

  it("builds the noscript iframe URL from the container ID", () => {
    expect(googleTagManagerNoscriptSrc("GTM-TEST123")).toBe(
      "https://www.googletagmanager.com/ns.html?id=GTM-TEST123"
    );
  });
});
