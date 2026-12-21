"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

let lastSentPath = "";
let lastSentAt = 0;

function shouldSkip(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/upload" ||
    pathname.startsWith("/upload/")
  );
}

function sendHit(pathname: string) {
  const now = Date.now();
  if (pathname === lastSentPath && now - lastSentAt < 2000) {
    return;
  }
  lastSentPath = pathname;
  lastSentAt = now;

  const body = JSON.stringify({
    path: pathname,
    referrer: document.referrer || null
  });

  // fetch keeps the anonymous visitor cookie; sendBeacon can drop Set-Cookie.
  void fetch("/api/traffic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    credentials: "same-origin",
    keepalive: true
  }).catch(() => {
    // Traffic counts are optional; a failed beacon must not affect the page.
  });
}

export default function TrafficBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || shouldSkip(pathname)) {
      return;
    }

    const send = () => sendHit(pathname);
    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(send, { timeout: 1500 });
      return () => window.cancelIdleCallback(idleId);
    }

    const timer = window.setTimeout(send, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
