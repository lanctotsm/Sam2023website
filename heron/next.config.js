/** @type {import('next').NextConfig} */

function imageRemotePatterns() {
  const patterns = [];

  const raw = process.env.NEXT_PUBLIC_IMAGE_BASE_URL;
  if (!raw) {
    return patterns;
  }

  try {
    const url = new URL(raw);
    const protocol = url.protocol.replace(":", "");
    if (protocol !== "http" && protocol !== "https") {
      return patterns;
    }
    patterns.push({
      protocol,
      hostname: url.hostname,
      ...(url.port ? { port: url.port } : {}),
      pathname: "/**"
    });
  } catch {
    // Ignore a malformed image base URL; the optimizer simply will not fetch it.
  }

  return patterns;
}

// Keep in sync with lib/gtm.ts. Unset env uses the site container; empty disables it.
function isGoogleTagManagerEnabled() {
  const raw = process.env.NEXT_PUBLIC_GTM_ID;
  if (raw == null) {
    return true;
  }
  const trimmed = String(raw).trim();
  if (!trimmed) {
    return false;
  }
  return /^GTM-[A-Z0-9]+$/.test(trimmed);
}

function imageHostSources() {
  // Only the official sign-in mark. A path in img-src does not allow the rest of the host.
  const sources = [
    "'self'",
    "data:",
    "blob:",
    "https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
  ];
  const raw = process.env.NEXT_PUBLIC_IMAGE_BASE_URL;
  if (raw) {
    try {
      sources.push(new URL(raw).origin);
    } catch {
      // Same as remotePatterns: a bad base URL is omitted from img-src.
    }
  }
  if (isGoogleTagManagerEnabled()) {
    // Google Tag Manager and GA4 measurement pixels. See:
    // https://developers.google.com/tag-platform/security/guides/csp
    sources.push(
      "https://www.googletagmanager.com",
      "https://*.google-analytics.com"
    );
  }
  return sources.join(" ");
}

function securityHeaders() {
  const httpsSite = (process.env.NEXTAUTH_URL || "").startsWith("https://");
  const gtmEnabled = isGoogleTagManagerEnabled();
  const scriptSrc = ["'self'", "'unsafe-inline'"];
  // The dev server's React refresh runtime evaluates code. Production does not.
  if (process.env.NODE_ENV !== "production") {
    scriptSrc.push("'unsafe-eval'");
  }
  if (gtmEnabled) {
    scriptSrc.push("https://www.googletagmanager.com");
  }

  const connectSrc = ["'self'"];
  if (gtmEnabled) {
    connectSrc.push(
      "https://www.googletagmanager.com",
      "https://*.google-analytics.com",
      "https://*.google.com"
    );
  }

  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imageHostSources()}`,
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    gtmEnabled ? "frame-src 'self' https://www.googletagmanager.com" : null,
    httpsSite ? "upgrade-insecure-requests" : null
  ]
    .filter(Boolean)
    .join("; ");

  const headers = [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
  ];

  if (httpsSite) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains"
    });
  }

  return headers;
}

const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  agentRules: false,
  // Lightsail nano_3_0 has 512MB, shared with the OS, Apache, and this one
  // Node process. The option caps each of the two production memory caches
  // (prerendered routes and images, and `use cache`). Next's default is
  // 50MB per cache. This is a ceiling, not memory reserved up front.
  // `next dev` ignores it.
  cacheMaxMemorySize: 16 * 1024 * 1024,
  // sharp needs its platform packages (@img/*) for native image processing;
  // compiled binaries are also required beyond what JS tracing usually picks up.
  serverExternalPackages: ["sharp"],
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/sharp/**/*",
      "./node_modules/@img/**/*"
    ]
  },
  experimental: {
    // No Server Actions currently accept file uploads (uploads go through the
    // app/api/images/upload route handler, which enforces MAX_UPLOAD_BYTES),
    // but keep this in sync with the 25MB default in lib/upload-limits.ts.
    serverActions: {
      bodySizeLimit: "25mb"
    }
  },
  images: {
    remotePatterns: imageRemotePatterns()
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders()
      }
    ];
  }
};

module.exports = nextConfig;
