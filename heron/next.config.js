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

function imageHostSources() {
  // Only the official sign-in mark. A path in img-src does not allow the rest of the host.
  const sources = [
    "'self'",
    "data:",
    "blob:",
    "https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
  ];
  const raw = process.env.NEXT_PUBLIC_IMAGE_BASE_URL;
  if (!raw) {
    return sources.join(" ");
  }
  try {
    sources.push(new URL(raw).origin);
  } catch {
    // Same as remotePatterns: a bad base URL is omitted from img-src.
  }
  return sources.join(" ");
}

function securityHeaders() {
  const httpsSite = (process.env.NEXTAUTH_URL || "").startsWith("https://");
  const scriptSrc = ["'self'", "'unsafe-inline'"];
  // The dev server's React refresh runtime evaluates code. Production does not.
  if (process.env.NODE_ENV !== "production") {
    scriptSrc.push("'unsafe-eval'");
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
    "connect-src 'self'",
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
  // Keeps settings from going back to old values after a restart or deploy.
  cacheHandler: require.resolve("./lib/cache-handler.js"),
  // sharp needs its platform packages (@img/*) for native image processing;
  // compiled binaries are also required beyond what JS tracing usually picks up.
  serverExternalPackages: ["sharp", "ip3country"],
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/sharp/**/*",
      "./node_modules/@img/**/*",
      "./node_modules/ip3country/**/*",
      "./geo/**/*"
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
