"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { ContentMetrics } from "@/lib/content-metrics";

/** Admin-only counters. Null until they load, and if they cannot be loaded. */
export function useContentMetrics(): ContentMetrics | null {
  const [metrics, setMetrics] = useState<ContentMetrics | null>(null);

  useEffect(() => {
    let mounted = true;
    apiFetch<ContentMetrics>("/admin/content-metrics")
      .then((data) => {
        if (mounted) setMetrics(data);
      })
      .catch(() => {
        // The page still works without its counters.
      });
    return () => {
      mounted = false;
    };
  }, []);

  return metrics;
}
