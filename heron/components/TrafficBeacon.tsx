"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const VISITOR_STORAGE_KEY = "heron_traffic_vid";

let lastSentPath = "";
let lastSentAt = 0;
let beaconQueue = Promise.resolve();

function shouldSkip(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/upload" ||
    pathname.startsWith("/upload/")
  );
}

function forgetStoredVisitorId() {
  try {
    sessionStorage.removeItem(VISITOR_STORAGE_KEY);
  } catch {
    // Storage can be blocked; there is no visitor id to keep.
  }
}

function postHit(pathname: string) {
  return fetch("/api/traffic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: pathname,
      referrer: document.referrer || null
    }),
    credentials: "same-origin",
    keepalive: true
  }).then(() => undefined);
}

function sendHit(pathname: string, immediate = false) {
  const now = Date.now();
  if (pathname === lastSentPath && now - lastSentAt < 2000) {
    return;
  }
  lastSentPath = pathname;
  lastSentAt = now;

  // Ordinary navigation waits for the previous response. A leave flush starts
  // immediately so keepalive can finish the request after the document is gone.
  if (immediate) {
    void postHit(pathname).catch(() => {
      // Traffic counts are optional; a failed beacon must not affect the page.
    });
    return;
  }

  beaconQueue = beaconQueue
    .then(() => postHit(pathname))
    .catch(() => {
      // Traffic counts are optional; a failed beacon must not affect the page.
    });
}

export default function TrafficBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    forgetStoredVisitorId();

    if (!pathname || shouldSkip(pathname)) {
      return;
    }

    let sent = false;
    const send = (immediate = false) => {
      if (sent) {
        return;
      }
      sent = true;
      sendHit(pathname, immediate);
    };

    const flush = () => send(true);
    window.addEventListener("pagehide", flush);

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(() => send(), { timeout: 1500 });
      return () => {
        window.cancelIdleCallback(idleId);
        window.removeEventListener("pagehide", flush);
        flush();
      };
    }

    const timer = window.setTimeout(() => send(), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [pathname]);

  return null;
}
