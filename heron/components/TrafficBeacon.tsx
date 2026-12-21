"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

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

  // Wait for the previous response so the first visit's cookie is stored
  // before the next page view is sent. fetch keeps that cookie; sendBeacon can drop Set-Cookie.
  beaconQueue = beaconQueue
    .then(() =>
      fetch("/api/traffic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        credentials: "same-origin",
        keepalive: true
      }).then(() => undefined)
    )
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
    const send = () => {
      if (sent) {
        return;
      }
      sent = true;
      sendHit(pathname);
    };

    window.addEventListener("pagehide", send);

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(send, { timeout: 1500 });
      return () => {
        window.cancelIdleCallback(idleId);
        window.removeEventListener("pagehide", send);
        send();
      };
    }

    const timer = window.setTimeout(send, 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", send);
      send();
    };
  }, [pathname]);

  return null;
}
