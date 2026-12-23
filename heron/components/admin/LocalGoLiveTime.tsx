"use client";

import { useSyncExternalStore } from "react";
import { formatIsoDateTime } from "@/lib/post-publish";

const subscribe = () => () => {};

/** Server components only know the server's timezone, so the time is filled in by the browser. */
export default function LocalGoLiveTime({ iso }: { iso: string }) {
  const label = useSyncExternalStore(
    subscribe,
    () => formatIsoDateTime(iso),
    () => ""
  );
  return <time dateTime={iso}>{label}</time>;
}
