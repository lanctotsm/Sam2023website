"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VISITOR_STORAGE_KEY = "heron_traffic_vid";

let lastSentPath = "";
let lastSentAt = 0;
let beaconQueue = Promise.resolve();
let memoryVisitorId = "";

function shouldSkip(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/upload" ||
    pathname.startsWith("/upload/")
  );
}

function clientVisitorId(): string | null {
  if (VISITOR_ID.test(memoryVisitorId)) {
    return memoryVisitorId;
  }

  try {
    const stored = sessionStorage.getItem(VISITOR_STORAGE_KEY);
    if (stored && VISITOR_ID.test(stored)) {
      memoryVisitorId = stored;
      return stored;
    }
  } catch {
    // Storage can be blocked; a generated id still groups this page's hits.
  }

  if (typeof crypto === "undefined" || typeof crypto.randomUUID !== "function") {
    return null;
  }

  memoryVisitorId = crypto.randomUUID();
  try {
    sessionStorage.setItem(VISITOR_STORAGE_KEY, memoryVisitorId);
  } catch {
    // The in-memory id still groups hits until this document is gone.
  }
  return memoryVisitorId;
}

function postHit(pathname: string) {
  return fetch("/api/traffic", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: pathname,
      referrer: document.referrer || null,
      visitorId: clientVisitorId()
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
  // The shared visitor id keeps those overlapping hits in one visit.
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
