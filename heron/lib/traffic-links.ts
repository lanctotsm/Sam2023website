import type { TrafficRange } from "@/services/traffic";

export type TrafficBreakdown = "state" | "visitor";

export type TrafficLinkQuery = {
  range?: TrafficRange;
  day?: string | null;
  country?: string | null;
  state?: string | null;
  path?: string | null;
  visit?: number | null;
  visitor?: string | null;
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
  if (query.visit) {
    params.set("visit", String(query.visit));
  }
  if (query.visitor) {
    params.set("visitor", query.visitor);
  }
  if (query.breakdown === "visitor") {
    params.set("breakdown", "visitor");
  }
  const encoded = params.toString();
  return encoded ? `/admin/traffic?${encoded}` : "/admin/traffic";
}

export function trafficVisitorLabel(visitorId: string): string {
  return `Visitor ${visitorId.slice(0, 8)}`;
}
