"use client";

import { useEffect } from "react";
import { sendPostReadTime } from "@/lib/content-metrics-client";
import { createReadClock } from "@/lib/read-clock";

const TICK_MS = 1_000;
const REPORT_EVERY_SECONDS = 60;
const ACTIVITY_EVENTS = ["scroll", "pointermove", "pointerdown", "touchstart", "keydown"] as const;

/** Measures how long a post is on screen and in use, and reports it. */
export default function PostReadTracker({ postId }: { postId: number }) {
  useEffect(() => {
    const clock = createReadClock(performance.now());

    const report = () => {
      const seconds = clock.take();
      if (seconds > 0) {
        sendPostReadTime(postId, seconds);
      }
    };

    const handleActivity = () => clock.activity(performance.now());

    const handleVisibility = () => {
      const now = performance.now();
      const isHidden = document.visibilityState === "hidden";
      // The time up to this event belongs to the state the page is leaving.
      clock.tick(now, isHidden);
      if (isHidden) {
        // Mobile browsers may never fire another event for this page.
        report();
      } else {
        clock.activity(now);
      }
    };

    const timer = window.setInterval(() => {
      clock.tick(performance.now(), document.visibilityState === "visible");
      if (clock.pendingSeconds() >= REPORT_EVERY_SECONDS) {
        report();
      }
    }, TICK_MS);

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, handleActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", report);

    return () => {
      window.clearInterval(timer);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, handleActivity);
      }
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", report);
      report();
    };
  }, [postId]);

  return null;
}
