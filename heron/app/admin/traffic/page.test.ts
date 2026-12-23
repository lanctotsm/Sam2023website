import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getTrafficReport,
  getTrafficVisit,
  listTrafficVisits,
  type TrafficReport,
  type TrafficVisitDetail
} from "@/services/traffic";
import AdminTrafficPage from "./page";

vi.mock("@/lib/api-utils", () => ({ getAuthUser: async () => ({ id: "admin" }) }));
vi.mock("@/services/traffic", () => ({
  getTrafficReport: vi.fn(),
  getTrafficVisit: vi.fn(),
  listTrafficVisits: vi.fn()
}));
vi.mock("@/components/admin/TrafficDashboard", () => ({
  default: () => null,
  TrafficLocalTime: ({ iso }: { iso: string }) => createElement("time", null, iso)
}));

const visitorId = "12345678-1234-4234-8234-123456789abc";
const day = "2026-12-22";
const totals = { views: 1, visitors: 1 };
const report: TrafficReport = {
  range: 30,
  day: null,
  country: null,
  state: null,
  path: null,
  visitorId: null,
  ...totals,
  today: { day, ...totals },
  last7: totals,
  last30: totals,
  last90: totals,
  days: [],
  series: [],
  paths: [],
  countries: [],
  states: [],
  devices: [],
  browsers: [],
  referrers: { rows: [], totalVisits: 1, referredVisits: 0 },
  retentionDays: 90,
  countryDataMissing: false,
  stateDataMissing: false,
  browserDataMissing: false
};

const visit: TrafficVisitDetail = {
  id: 15,
  visitorId,
  country: "US",
  state: "VA",
  startedAt: `${day}T08:00:00.000Z`,
  lastSeenAt: `${day}T08:00:00.000Z`,
  landingPath: "/posts",
  referrerHost: null,
  device: "desktop",
  browser: "chrome",
  pageCount: 1,
  pages: [{ id: 1, viewedAt: `${day}T08:00:00.000Z`, path: "/posts", country: "US", state: "VA" }]
};

async function render(params: Awaited<ComponentProps<typeof AdminTrafficPage>["searchParams"]> = {}) {
  return renderToStaticMarkup(await AdminTrafficPage({ searchParams: Promise.resolve(params) }));
}

function links(html: string) {
  return [...html.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)].map(([, attrs, text]) => ({
    text,
    href: attrs.match(/href="([^"]*)"/)?.[1].replaceAll("&amp;", "&"),
    current: attrs.includes('aria-current="page"')
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getTrafficReport).mockReturnValue(report);
  vi.mocked(getTrafficVisit).mockReturnValue(null);
  vi.mocked(listTrafficVisits).mockReturnValue([]);
});

describe("admin traffic page", () => {
  it("uses the default daily range and shows recent visits without filters", async () => {
    const html = await render();
    expect(getTrafficReport).toHaveBeenCalledWith(expect.objectContaining({ range: 30 }));
    expect(html).toContain("Recent visits");
    expect(html).not.toContain("Clear filters");
    expect(html).not.toContain("By state");
    expect(listTrafficVisits).toHaveBeenCalledOnce();
  });

  it("does not query recent visits for the default U.S. state overview", async () => {
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, country: "US" });
    const html = await render({ country: "us", breakdown: "anything" });
    expect(html).not.toContain("Recent visits");
    expect(listTrafficVisits).not.toHaveBeenCalled();
    expect(links(html)).toContainEqual({ text: "By state", href: "/admin/traffic?country=US", current: true });
  });

  it.each([
    ["visitor breakdown", { breakdown: "visitor" }, {}],
    ["state filter", { state: "VA" }, { state: "VA" }],
    ["visitor filter", { visitor: visitorId }, { visitorId }],
    ["visit detail", { visit: "15" }, {}]
  ])("queries recent visits when the U.S. overview has a %s", async (_label, params, filters) => {
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, country: "US", ...filters });
    const html = await render({ country: "US", ...params });
    expect(html).toContain("No individual visits stored for this filter yet.");
    expect(listTrafficVisits).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      range: 30, country: "US", ...filters
    }));
  });

  it.each([
    { filter: "day", query: { day }, normalized: { day }, label: day },
    { filter: "country", query: { country: "US" }, normalized: { country: "US" } },
    { filter: "state", query: { state: "VA" }, normalized: { country: "US", state: "VA" } },
    { filter: "path", query: { path: "/posts" }, normalized: { path: "/posts", visitors: null } },
    { filter: "visitor", query: { visitor: visitorId }, normalized: { visitorId, visitors: null } }
  ])("keeps the $filter summary when opening a visit", async ({ query, normalized, label = "Last 30 days" }) => {
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, views: 3, ...normalized });
    vi.mocked(getTrafficVisit).mockReturnValue(visit);

    const html = await render({ ...query, visit: "15" });

    expect(html).toContain(">Visit 15</h3>");
    expect(html).toContain(`>${label}</h3>`);
    expect(html).toContain(">3</p>");
    expect(html).not.toContain(">Today</h3>");
    expect(html).not.toContain(">Last 90 days</h3>");
  });

  it("keeps sitewide summary cards and Clear filters when only a visit is open", async () => {
    vi.mocked(getTrafficVisit).mockReturnValue(visit);
    const html = await render({ visit: "15" });
    expect(html).toContain(">Visit 15</h3>");
    expect(html).toContain(">Today</h3>");
    expect(html).toContain(">Last 90 days</h3>");
    expect(links(html)).toContainEqual({ text: "Clear filters", href: "/admin/traffic", current: false });
  });

  it("explains when a selected visit is no longer stored", async () => {
    const html = await render({ visit: "15" });
    expect(html).toContain("That visit is no longer stored.");
    expect(html).not.toContain('id="visit"');
    expect(getTrafficVisit).toHaveBeenCalledExactlyOnceWith(15);
  });

  it("limits the missing state data notice to U.S. reports", async () => {
    const missingData = { countryDataMissing: true, stateDataMissing: true, browserDataMissing: true };
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, ...missingData });
    const overview = await render();
    expect(overview).toContain("Country totals start with visits recorded after country tracking was added.");
    expect(overview).toContain("Earlier visits appear as Unknown.");
    expect(overview).not.toContain("U.S. state totals start");

    vi.mocked(getTrafficReport).mockReturnValue({ ...report, ...missingData, country: "US" });
    const usReport = await render({ country: "US" });
    expect(usReport).toContain("U.S. state totals start with visits recorded after state tracking was added.");
  });

  it("uses normalized filters but clears the intended fields for each navigation link", async () => {
    const path = "/posts/example";
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, range: 7, day, country: "US", state: "VA", path, visitorId });
    vi.mocked(listTrafficVisits).mockReturnValue([{
      id: 21,
      visitorId,
      country: "US",
      state: "VA",
      startedAt: `${day}T08:00:00.000Z`,
      lastSeenAt: `${day}T08:00:00.000Z`,
      landingPath: path,
      referrerHost: null,
      device: "desktop",
      browser: "chrome",
      pageCount: 1
    }]);

    const html = await render({ range: "7", country: "us", state: "va", day, path, visitor: visitorId, visit: "15", breakdown: "visitor" });
    const currentLinks = links(html);
    const pathParam = "path=%2Fposts%2Fexample";
    const visitorParam = `visitor=${visitorId}`;
    const breakdownParam = "breakdown=visitor";
    const dayParam = `day=${day}`;

    expect(currentLinks).toEqual(expect.arrayContaining([
      { text: "Clear filters", href: "/admin/traffic", current: false },
      { text: "30 days", href: `/admin/traffic?country=US&state=VA&${pathParam}&${visitorParam}&${breakdownParam}`, current: false },
      { text: `${day} ×`, href: `/admin/traffic?range=7&country=US&state=VA&${pathParam}&${visitorParam}&${breakdownParam}`, current: false },
      { text: "🇺🇸 United States ×", href: `/admin/traffic?range=7&${dayParam}&${pathParam}&${visitorParam}`, current: false },
      { text: "Virginia ×", href: `/admin/traffic?range=7&${dayParam}&country=US&${pathParam}&${visitorParam}`, current: false },
      { text: `${path} ×`, href: `/admin/traffic?range=7&${dayParam}&country=US&state=VA&${visitorParam}&${breakdownParam}`, current: false },
      { text: "Visitor 12345678 ×", href: `/admin/traffic?range=7&${dayParam}&country=US&state=VA&${pathParam}&${breakdownParam}`, current: false },
      { text: "By state", href: `/admin/traffic?range=7&${dayParam}&country=US&${pathParam}`, current: false },
      { text: "By individual visitor", href: `/admin/traffic?range=7&${dayParam}&country=US&state=VA&${pathParam}&${breakdownParam}`, current: true }
    ]));
    const visitHref = `/admin/traffic?range=7&${dayParam}&country=US&state=VA&${pathParam}&visit=21&${visitorParam}&${breakdownParam}#visit`;
    expect(html.match(/href="[^"]*#visit"/g)?.map((href) => href.replaceAll("&amp;", "&"))).toEqual([
      `href="${visitHref}"`, `href="${visitHref}"`
    ]);
    expect(currentLinks.filter(({ text }) => text === "Visitor 12345678").map(({ href }) => href)).toEqual([
      `/admin/traffic?range=7&${visitorParam}`, `/admin/traffic?range=7&${visitorParam}`
    ]);
    expect(getTrafficVisit).toHaveBeenCalledExactlyOnceWith(15);
  });
});
