import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TrafficDashboard, { type TrafficFilters } from "@/components/admin/TrafficDashboard";

const { barChart, bar, yAxis, push } = vi.hoisted(() => ({
  barChart: vi.fn(),
  bar: vi.fn(),
  yAxis: vi.fn(),
  push: vi.fn()
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => children,
  BarChart: ({ children, ...props }: { children: ReactNode }) => {
    barChart(props);
    return children;
  },
  Bar: (props: unknown) => { bar(props); return null; },
  YAxis: (props: unknown) => { yAxis(props); return null; },
  XAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null
}));

const day = "2026-12-22";
const filters: TrafficFilters = {
  range: 7, day, country: null, state: null, path: null, ip: null, breakdown: null
};
const totals = { views: 2, uniqueIps: 1 };
const data: Omit<ComponentProps<typeof TrafficDashboard>, "filters"> = {
  series: [],
  countries: [{ country: "US", ...totals }],
  states: [{ state: "VA", ...totals }],
  paths: Array.from({ length: 7 }, (_, index) => ({ path: `/posts/${index}`, views: 2 })),
  devices: [{ device: "mobile", ...totals }],
  browsers: [{ browser: "chrome", ...totals }],
  referrers: { rows: [{ host: "example.com", views: 1, uniqueIps: 1 }], totalViews: 2, referredViews: 1 },
  showUniqueIps: true
};

function render(overrides: Partial<TrafficFilters> = {}, rows = data) {
  return renderToStaticMarkup(createElement(TrafficDashboard, { ...rows, filters: { ...filters, ...overrides } }));
}

beforeEach(() => vi.clearAllMocks());

describe("traffic dashboard breakdowns", () => {
  it("uses the expected labels, counts, sizing and click affordances for each breakdown", () => {
    const html = render();
    expect(html).toContain("Countries");
    expect(html).not.toContain("U.S. states</h3>");
    expect(html).toContain("1 of 2 page views came from another site.");
    expect(html.match(/height:\d+px/g)).toEqual([
      "height:220px", "height:252px", "height:180px", "height:180px", "height:180px"
    ]);

    expect(barChart.mock.calls.map(([{ data: rows }], index) => yAxis.mock.calls[index][0].dataKey(rows[0])))
      .toEqual(["🇺🇸 United States", "/posts/0", "Mobile", "Chrome", "example.com"]);
    expect(bar.mock.calls.map(([{ dataKey, name, cursor, fill }]) => [dataKey, name, cursor, fill])).toEqual([
      ["views", "Views", "pointer", "#ce793a"],
      ["views", "Views", "pointer", "#480903"],
      ["views", "Views", undefined, "#ce793a"],
      ["views", "Views", undefined, "#480903"],
      ["views", "Views", undefined, "#ce793a"]
    ]);
    expect(barChart.mock.calls.map(([{ onClick }]) => typeof onClick)).toEqual([
      "function", "function", "undefined", "undefined", "undefined"
    ]);
  });

  it("ignores invalid indexes and navigates to the selected country, page or state without dropping other filters", () => {
    render();
    const [{ onClick: selectCountry }] = barChart.mock.calls[0];
    selectCountry({ activeIndex: undefined });
    selectCountry({ activeIndex: 2 });
    expect(push).not.toHaveBeenCalled();
    selectCountry({ activeIndex: "0" });
    expect(push).toHaveBeenLastCalledWith(`/admin/traffic?range=7&day=${day}&country=US`, { scroll: false });

    barChart.mock.calls[1][0].onClick({ activeIndex: 1 });
    expect(push).toHaveBeenLastCalledWith(`/admin/traffic?range=7&day=${day}&path=%2Fposts%2F1`, { scroll: false });

    vi.clearAllMocks();
    const html = render({ country: "US", breakdown: "state", path: "/posts" });
    expect(html).not.toContain("Countries</h3>");
    expect(html).not.toContain("Pages</h3>");
    expect(html).toContain("U.S. states</h3>");
    expect(yAxis.mock.calls[0][0].dataKey(data.states[0])).toBe("Virginia");
    barChart.mock.calls[0][0].onClick({ activeIndex: "0" });
    expect(push).toHaveBeenLastCalledWith(`/admin/traffic?range=7&day=${day}&country=US&state=VA&path=%2Fposts`, { scroll: false });
  });

  it("hides the state chart when a state is selected", () => {
    expect(render({ country: "US", breakdown: "state", state: "VA" })).not.toContain("U.S. states</h3>");
  });

  it("renders the referrer empty message without the populated summary", () => {
    const html = render({}, { ...data, referrers: { rows: [], totalViews: 1, referredViews: 0 } });
    expect(html).toContain("No page views from other sites for this filter yet.");
    expect(html).not.toContain("Page views without a referrer are not charted.");
  });
});
