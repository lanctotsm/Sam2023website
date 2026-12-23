import type { TrafficRange } from "@/services/traffic";

export type TrafficBreakdown = "state";

export type TrafficLinkQuery = {
  range?: TrafficRange;
  day?: string | null;
  country?: string | null;
  state?: string | null;
  path?: string | null;
  ip?: string | null;
  view?: number | null;
  breakdown?: TrafficBreakdown | null;
};

export function trafficHref(query: TrafficLinkQuery): string {
  const params = new URLSearchParams();
  if (query.range && query.range !== 30) {
    params.set("range", String(query.range));
  }
  if (query.day) {
    params.set("day", query.day);
  }
  if (query.country) {
    params.set("country", query.country);
  }
  if (query.state) {
    params.set("state", query.state);
  }
  if (query.path) {
    params.set("path", query.path);
  }
  if (query.ip) {
    params.set("ip", query.ip);
  }
  if (query.view) {
    params.set("view", String(query.view));
  }
  const encoded = params.toString();
  return encoded ? `/admin/traffic?${encoded}` : "/admin/traffic";
}
