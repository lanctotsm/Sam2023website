import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getTrafficPageView,
  getTrafficReport,
  listTrafficPageViews,
  type TrafficPageViewDetail,
  type TrafficReport
} from "@/services/traffic";
import AdminTrafficPage from "./page";

vi.mock("@/lib/api-utils", () => ({ getAuthUser: async () => ({ id: "admin" }) }));
vi.mock("@/services/traffic", () => ({
  getTrafficReport: vi.fn(),
  getTrafficPageView: vi.fn(),
  listTrafficPageViews: vi.fn()
}));
vi.mock("@/components/admin/TrafficDashboard", () => ({
  default: () => null,
  TrafficLocalTime: ({ iso }: { iso: string }) => createElement("time", null, iso)
}));

const day = "2026-12-22";
const ipHash = "a".repeat(128);
const totals = { views: 1, uniqueIps: 1 };
const report: TrafficReport = {
  range: 30,
  day: null,
  country: null,
  state: null,
  path: null,
  ip: null,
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
  referrers: { rows: [], totalViews: 1, referredViews: 0 },
  retentionDays: 90,
  countryDataMissing: false,
  stateDataMissing: false,
  browserDataMissing: false
};

const pageView: TrafficPageViewDetail = {
  id: 15,
  ipHash,
  country: "US",
  state: "VA",
  viewedAt: `${day}T08:00:00.000Z`,
  path: "/posts",
  referrerHost: null,
  device: "desktop",
  browser: "chrome",
  pages: [{
    id: 15,
    viewedAt: `${day}T08:00:00.000Z`,
    ipHash,
    path: "/posts",
    country: "US",
    state: "VA",
    device: "desktop",
    browser: "chrome",
    referrerHost: null
  }]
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
  vi.mocked(getTrafficPageView).mockReturnValue(null);
  vi.mocked(listTrafficPageViews).mockReturnValue([]);
});

describe("admin traffic page", () => {
  it("uses the default daily range and shows recent page views without filters", async () => {
    const html = await render();
    expect(getTrafficReport).toHaveBeenCalledWith(expect.objectContaining({ range: 30 }));
    expect(html).toContain("Recent page views");
    expect(html).toContain("1 unique IP");
    expect(html).toContain("1 daily unique IP");
    expect(html).not.toContain("Clear filters");
    expect(html).not.toContain("By individual visitor");
    expect(listTrafficPageViews).toHaveBeenCalledOnce();
  });

  it("does not query recent page views for the default U.S. state overview", async () => {
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, country: "US" });
    const html = await render({ country: "us", breakdown: "anything" });
    expect(html).not.toContain("Recent page views");
    expect(listTrafficPageViews).not.toHaveBeenCalled();
    expect(html).not.toContain("By individual visitor");
  });

  it.each([
    ["state filter", { state: "VA" }, { state: "VA" }],
    ["page view detail", { view: "15" }, {}],
    ["unique IP filter", { ip: ipHash }, { ip: ipHash }]
  ])("queries recent page views when the U.S. overview has a %s", async (_label, params, filters) => {
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, country: "US", ...filters });
    const html = await render({ country: "US", ...params });
    expect(html).toContain("No page views stored for this filter yet.");
    expect(listTrafficPageViews).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      range: 30, country: "US", ...filters
    }));
  });

  it.each([
    { filter: "day", query: { day }, normalized: { day }, label: day },
    { filter: "country", query: { country: "US" }, normalized: { country: "US" } },
    { filter: "state", query: { state: "VA" }, normalized: { country: "US", state: "VA" } },
    { filter: "path", query: { path: "/posts" }, normalized: { path: "/posts", uniqueIps: null } }
  ])("keeps the $filter summary when opening a page view", async ({ query, normalized, label = "Last 30 days" }) => {
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, views: 3, ...normalized });
    vi.mocked(getTrafficPageView).mockReturnValue(pageView);

    const html = await render({ ...query, view: "15" });

    expect(html).toContain(">Page view 15</h3>");
    expect(html).toContain(`>${label}</h3>`);
    expect(html).toContain(">3</p>");
    if (normalized.uniqueIps !== null) {
      expect(html).toContain(normalized.day ? "1 unique IP" : "1 daily unique IP");
    }
    expect(html).not.toContain(">Today</h3>");
    expect(html).not.toContain(">Last 90 days</h3>");
  });

  it("keeps sitewide summary cards and Clear filters when only a page view is open", async () => {
    vi.mocked(getTrafficPageView).mockReturnValue(pageView);
    const html = await render({ view: "15" });
    expect(html).toContain(">Page view 15</h3>");
    expect(html).toContain(">Today</h3>");
    expect(html).toContain(">Last 90 days</h3>");
    expect(html).toContain("1 unique IP");
    expect(html).toContain("1 daily unique IP");
    expect(links(html)).toContainEqual({ text: "Clear filters", href: "/admin/traffic", current: false });
  });

  it("explains when a selected page view is no longer stored", async () => {
    const html = await render({ view: "15" });
    expect(html).toContain("That page view is no longer stored.");
    expect(html).not.toContain('id="view"');
    expect(getTrafficPageView).toHaveBeenCalledExactlyOnceWith(15);
  });

  it("limits the missing state data notice to U.S. reports", async () => {
    const missingData = { countryDataMissing: true, stateDataMissing: true, browserDataMissing: true };
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, ...missingData });
    const overview = await render();
    expect(overview).toContain("Country totals start with page views recorded after country tracking was added.");
    expect(overview).toContain("Earlier page views appear as Unknown.");
    expect(overview).not.toContain("U.S. state totals start");

    vi.mocked(getTrafficReport).mockReturnValue({ ...report, ...missingData, country: "US" });
    const usReport = await render({ country: "US" });
    expect(usReport).toContain("U.S. state totals start with page views recorded after state tracking was added.");
  });

  it("uses normalized filters but clears the intended fields for each navigation link", async () => {
    const path = "/posts/example";
    vi.mocked(getTrafficReport).mockReturnValue({ ...report, range: 7, day, country: "US", state: "VA", path });
    vi.mocked(listTrafficPageViews).mockReturnValue([{
      id: 21,
      ipHash,
      country: "US",
      state: "VA",
      viewedAt: `${day}T08:00:00.000Z`,
      path,
      referrerHost: null,
      device: "desktop",
      browser: "chrome"
    }]);

    const html = await render({ range: "7", country: "us", state: "va", day, path, view: "15" });
    const currentLinks = links(html);
    const pathParam = "path=%2Fposts%2Fexample";
    const dayParam = `day=${day}`;

    expect(currentLinks).toEqual(expect.arrayContaining([
      { text: "Clear filters", href: "/admin/traffic", current: false },
      { text: "30 days", href: `/admin/traffic?country=US&state=VA&${pathParam}`, current: false },
      { text: `${day} ×`, href: `/admin/traffic?range=7&country=US&state=VA&${pathParam}`, current: false },
      { text: "🇺🇸 United States ×", href: `/admin/traffic?range=7&${dayParam}&${pathParam}`, current: false },
      { text: "Virginia ×", href: `/admin/traffic?range=7&${dayParam}&country=US&${pathParam}`, current: false },
      { text: `${path} ×`, href: `/admin/traffic?range=7&${dayParam}&country=US&state=VA`, current: false }
    ]));
    const viewHref = `/admin/traffic?range=7&${dayParam}&country=US&state=VA&${pathParam}&view=21#view`;
    expect(html.match(/href="[^"]*#view"/g)?.map((href) => href.replaceAll("&amp;", "&"))).toEqual([
      `href="${viewHref}"`, `href="${viewHref}"`
    ]);
    expect(html).toContain(`IP ${ipHash.slice(0, 8)}`);
    expect(html).not.toContain("visitor=");
    expect(getTrafficPageView).toHaveBeenCalledExactlyOnceWith(15);
  });

  it("shows the same-day sequence for a unique IP", async () => {
    vi.mocked(getTrafficPageView).mockReturnValue({
      ...pageView,
      pages: [
        { ...pageView.pages[0]!, id: 14, path: "/", viewedAt: `${day}T07:50:00.000Z` },
        pageView.pages[0]!
      ]
    });
    const html = await render({ view: "15" });
    expect(html).toContain("2 pages from this unique IP that UTC day");
    expect(html).toContain(">/</span>");
    expect(html).toContain(">/posts</span>");
    expect(html).toContain("· first");
    expect(html).toContain("· selected");
  });
});
