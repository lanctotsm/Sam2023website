"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { adminCardClass } from "@/lib/admin-ui";
import { trafficBrowserName, trafficDeviceName } from "@/lib/traffic-client-labels";
import { trafficCountryFlag, trafficCountryName } from "@/lib/traffic-geo";
import { trafficStateName } from "@/lib/traffic-us-state-labels";
import { trafficHref, type TrafficLinkQuery } from "@/lib/traffic-links";
import type {
  TrafficBrowserRow,
  TrafficCountryRow,
  TrafficDayRow,
  TrafficDeviceRow,
  TrafficPathRow,
  TrafficReferrerTotals,
  TrafficStateRow
} from "@/services/traffic";

// A selected visit never carries over to another filter.
export type TrafficFilters = Required<Omit<TrafficLinkQuery, "visit">>;

type TrafficDashboardProps = {
  filters: TrafficFilters;
  series: TrafficDayRow[];
  countries: TrafficCountryRow[];
  states: TrafficStateRow[];
  devices: TrafficDeviceRow[];
  browsers: TrafficBrowserRow[];
  referrers: TrafficReferrerTotals;
  paths: TrafficPathRow[];
  showVisitors: boolean;
};

type ChartColors = { views: string; visitors: string; grid: string; text: string; surface: string };

function useDarkMode(): boolean {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return dark;
}

function referrerSummary({ referredVisits, totalVisits }: TrafficReferrerTotals): string {
  const visits = totalVisits === 1 ? "1 visit" : `${totalVisits} visits`;
  return `${referredVisits} of ${visits} came from another site. Visits without a referrer are not charted.`;
}

function formatLocalTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

export function TrafficLocalTime({ iso }: { iso: string }) {
  const label = useSyncExternalStore(
    () => () => {},
    () => formatLocalTime(iso),
    () => iso
  );

  return <time dateTime={iso}>{label}</time>;
}

function BreakdownChart<Row>({
  title,
  description,
  emptyText,
  rows,
  label,
  count,
  minHeight,
  colors,
  fill,
  onSelect
}: {
  title: string;
  description?: string;
  emptyText: string;
  rows: Row[];
  label: (row: Row) => string;
  count: "views" | "visits";
  minHeight: number;
  colors: ChartColors;
  fill: string;
  onSelect?: (row: Row) => void;
}) {
  return (
    <section className={`${adminCardClass} min-w-0`}>
      <h3 className="mt-0 text-chestnut dark:text-dark-text">{title}</h3>
      {description && <p className="mt-1 text-sm text-olive dark:text-dark-muted">{description}</p>}
      {rows.length === 0 ? (
        <p className="mt-2 text-olive dark:text-dark-muted">{emptyText}</p>
      ) : (
        <div
          className="mt-3 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg"
          style={{ height: Math.max(minHeight, rows.length * 36) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              layout="vertical"
              margin={{ left: 8, right: 16 }}
              onClick={onSelect && ((chart) => {
                const index = Number(chart.activeIndex);
                const row = Number.isInteger(index) ? rows[index] : undefined;
                if (row) {
                  onSelect(row);
                }
              })}
            >
              <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
              <XAxis type="number" allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
              <YAxis type="category" dataKey={label} width={140} tick={{ fill: colors.text, fontSize: 12 }} />
              <Tooltip contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }} />
              <Bar
                dataKey={count}
                name={count === "views" ? "Views" : "Visits"}
                fill={fill}
                cursor={onSelect ? "pointer" : undefined}
                maxBarSize={22}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default function TrafficDashboard({
  filters,
  series,
  countries,
  states,
  devices,
  browsers,
  referrers,
  paths,
  showVisitors
}: TrafficDashboardProps) {
  const { day, country, state, path, breakdown } = filters;
  const router = useRouter();
  const dark = useDarkMode();
  const [hidden, setHidden] = useState<{ views: boolean; visitors: boolean }>({
    views: false,
    visitors: false
  });

  const colors: ChartColors = dark
    ? { views: "#ece2c8", visitors: "#ce793a", grid: "#3a3532", text: "#ece2c8", surface: "#232120" }
    : { views: "#480903", visitors: "#ce793a", grid: "#e5e5e5", text: "#5c4d17", surface: "#ffffff" };

  function go(next: Partial<Pick<TrafficFilters, "day" | "country" | "state" | "path">>) {
    router.push(trafficHref({ ...filters, ...next }), { scroll: false });
  }

  const empty = series.every((row) => row.views === 0);

  return (
    <div className="grid min-w-0 gap-4">
      <section className={`${adminCardClass} min-w-0`}>
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Views by day</h3>
        <p className="mt-1 text-sm text-olive dark:text-dark-muted">
          Click a day to filter. Drag the brush to zoom the chart. Click the legend to hide a series.
        </p>
        {empty ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No visits recorded yet.</p>
        ) : (
          <div className="mt-3 h-72 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={series}
                onClick={(state) => {
                  if (typeof state.activeLabel === "string") {
                    go({ day: state.activeLabel === day ? null : state.activeLabel });
                  }
                }}
              >
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  tick={{ fill: colors.text, fontSize: 12 }}
                  tickFormatter={(value: string) => value.slice(5)}
                  minTickGap={16}
                />
                <YAxis allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }}
                />
                <Legend
                  onClick={(entry) => {
                    const key = entry.dataKey === "visitors" ? "visitors" : "views";
                    setHidden((current) => ({ ...current, [key]: !current[key] }));
                  }}
                />
                <Bar
                  dataKey="views"
                  name="Views"
                  fill={colors.views}
                  hide={hidden.views}
                  cursor="pointer"
                  maxBarSize={28}
                />
                {showVisitors ? (
                  <Line
                    type="monotone"
                    dataKey="visitors"
                    name="Visitors"
                    stroke={colors.visitors}
                    strokeWidth={2}
                    dot={false}
                    hide={hidden.visitors}
                  />
                ) : null}
                {series.length > 2 ? <Brush dataKey="day" height={22} stroke={colors.visitors} travellerWidth={8} /> : null}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {!country && (
        <BreakdownChart
          title="Countries"
          description="Click a country bar to filter the dashboard. United States opens a state or visitor breakdown."
          emptyText="No country totals yet."
          rows={countries}
          label={(row) => `${trafficCountryFlag(row.country)} ${trafficCountryName(row.country)}`.trim()}
          count="views"
          minHeight={220}
          colors={colors}
          fill={colors.visitors}
          onSelect={(row) => go({ country: row.country, state: null })}
        />
      )}

      {country === "US" && !state && breakdown !== "visitor" && (
        <BreakdownChart
          title="U.S. states"
          description="Click a state bar to see visits from that state."
          emptyText="No U.S. state totals yet."
          rows={states}
          label={(row) => trafficStateName(row.state)}
          count="views"
          minHeight={220}
          colors={colors}
          fill={colors.visitors}
          onSelect={(row) => go({ country: "US", state: row.state })}
        />
      )}

      {!path && (
        <BreakdownChart
          title="Pages"
          description="Click a page bar to filter the dashboard."
          emptyText="No page totals yet."
          rows={paths}
          label={(row) => row.path}
          count="views"
          minHeight={220}
          colors={colors}
          fill={colors.views}
          onSelect={(row) => go({ path: row.path })}
        />
      )}

      <BreakdownChart
        title="Devices"
        description="Desktop, mobile, and tablet totals for the current filter."
        emptyText="No device totals yet."
        rows={devices}
        label={(row) => trafficDeviceName(row.device)}
        count="views"
        minHeight={180}
        colors={colors}
        fill={colors.visitors}
      />

      <BreakdownChart
        title="Browsers"
        description="Browser family totals for the current filter. Full browser strings are not stored."
        emptyText="No browser totals yet."
        rows={browsers}
        label={(row) => trafficBrowserName(row.browser)}
        count="views"
        minHeight={180}
        colors={colors}
        fill={colors.views}
      />

      <BreakdownChart
        title="Referrers"
        description={referrers.rows.length > 0 ? referrerSummary(referrers) : undefined}
        emptyText="No visits from other sites for this filter yet."
        rows={referrers.rows}
        label={(row) => row.host}
        count="visits"
        minHeight={180}
        colors={colors}
        fill={colors.visitors}
      />
    </div>
  );
}
