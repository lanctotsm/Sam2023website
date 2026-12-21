import { createRequire } from "module";
import { afterEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const nextConfig = require("../next.config.js") as {
  headers: () => Promise<Array<{ headers: Array<{ key: string; value: string }> }>>;
};

async function contentSecurityPolicy(): Promise<string> {
  const rules = await nextConfig.headers();
  const header = rules[0]?.headers.find((item) => item.key === "Content-Security-Policy");
  return header?.value ?? "";
}

describe("Google Tag Manager CSP", () => {
  const originalGtmId = process.env.HERON_SAM_PUBLIC_GTM_ID;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalGtmId === undefined) {
      delete process.env.HERON_SAM_PUBLIC_GTM_ID;
    } else {
      process.env.HERON_SAM_PUBLIC_GTM_ID = originalGtmId;
    }
    process.env.NODE_ENV = originalNodeEnv;
  });

  it("allows the Tag Manager and GA4 hosts when the container is enabled", async () => {
    process.env.HERON_SAM_PUBLIC_GTM_ID = "GTM-TEST123";
    process.env.NODE_ENV = "production";

    const csp = await contentSecurityPolicy();
    expect(csp).toContain("script-src 'self' 'unsafe-inline' https://www.googletagmanager.com");
    expect(csp).toContain("https://*.google-analytics.com");
    expect(csp).toContain("connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com");
    expect(csp).toContain("frame-src 'self' https://www.googletagmanager.com");
  });

  it("leaves the original policy unchanged when Tag Manager is disabled", async () => {
    delete process.env.HERON_SAM_PUBLIC_GTM_ID;
    process.env.NODE_ENV = "production";

    const csp = await contentSecurityPolicy();
    expect(csp).not.toContain("googletagmanager.com");
    expect(csp).not.toContain("google-analytics.com");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain("frame-src");
  });
});
