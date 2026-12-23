"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
import { trafficBrowserName, trafficDeviceName } from "@/lib/traffic-client-labels";
import { trafficCountryFlag, trafficCountryName } from "@/lib/traffic-geo";
import { trafficStateName } from "@/lib/traffic-us-state-labels";
import { trafficHref, type TrafficBreakdown } from "@/lib/traffic-links";
import type {
  TrafficBrowserRow,
  TrafficCountryRow,
  TrafficDayRow,
  TrafficDeviceRow,
  TrafficPathRow,
  TrafficRange,
  TrafficReferrerTotals,
  TrafficStateRow
} from "@/services/traffic";

type TrafficDashboardProps = {
  range: TrafficRange;
  day: string | null;
  country: string | null;
  state: string | null;
  path: string | null;
  visitorId: string | null;
  breakdown: TrafficBreakdown | null;
  series: TrafficDayRow[];
  countries: TrafficCountryRow[];
  states: TrafficStateRow[];
  devices: TrafficDeviceRow[];
  browsers: TrafficBrowserRow[];
  referrers: TrafficReferrerTotals;
  paths: TrafficPathRow[];
  showVisitors: boolean;
};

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

export default function TrafficDashboard({
  range,
  day,
  country,
  state,
  path,
  visitorId,
  breakdown,
  series,
  countries,
  states,
  devices,
  browsers,
  referrers,
  paths,
  showVisitors
}: TrafficDashboardProps) {
  const router = useRouter();
  const dark = useDarkMode();
  const [hidden, setHidden] = useState<{ views: boolean; visitors: boolean }>({
    views: false,
    visitors: false
  });

  const colors = dark
    ? { views: "#ece2c8", visitors: "#ce793a", grid: "#3a3532", text: "#ece2c8", surface: "#232120" }
    : { views: "#480903", visitors: "#ce793a", grid: "#e5e5e5", text: "#5c4d17", surface: "#ffffff" };

  const countryRows = useMemo(
    () =>
      countries.map((row) => ({
        ...row,
        label: `${trafficCountryFlag(row.country)} ${trafficCountryName(row.country)}`.trim()
      })),
    [countries]
  );

  const stateRows = useMemo(
    () =>
      states.map((row) => ({
        ...row,
        label: trafficStateName(row.state)
      })),
    [states]
  );

  const deviceRows = useMemo(
    () =>
      devices.map((row) => ({
        ...row,
        label: trafficDeviceName(row.device)
      })),
    [devices]
  );

  const browserRows = useMemo(
    () =>
      browsers.map((row) => ({
        ...row,
        label: trafficBrowserName(row.browser)
      })),
    [browsers]
  );

  function go(next: {
    day?: string | null;
    country?: string | null;
    state?: string | null;
    path?: string | null;
  }) {
    router.push(
      trafficHref({
        range,
        day: next.day === undefined ? day : next.day,
        country: next.country === undefined ? country : next.country,
        state: next.state === undefined ? state : next.state,
        path: next.path === undefined ? path : next.path,
        visitor: visitorId,
        breakdown
      }),
      { scroll: false }
    );
  }

  const empty = series.every((row) => row.views === 0);

  return (
    <div className="grid min-w-0 gap-4">
      <section className="min-w-0 rounded-xl border border-desert-tan-dark bg-surface p-4 shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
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

      {country ? null : (
        <section className="min-w-0 rounded-xl border border-desert-tan-dark bg-surface p-4 shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
          <h3 className="mt-0 text-chestnut dark:text-dark-text">Countries</h3>
          <p className="mt-1 text-sm text-olive dark:text-dark-muted">
            Click a country bar to filter the dashboard. United States opens a state or visitor breakdown.
          </p>
          {countryRows.length === 0 ? (
            <p className="mt-2 text-olive dark:text-dark-muted">No country totals yet.</p>
          ) : (
            <div className="mt-3 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg" style={{ height: Math.max(220, countryRows.length * 36) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={countryRows}
                  layout="vertical"
                  margin={{ left: 8, right: 16 }}
                  onClick={(state) => {
                    const index = typeof state.activeIndex === "number" ? state.activeIndex : Number(state.activeIndex);
                    const row = Number.isInteger(index) ? countryRows[index] : undefined;
                    if (row) {
                      go({ country: row.country, state: null });
                    }
                  }}
                >
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={140}
                    tick={{ fill: colors.text, fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }}
                  />
                  <Bar dataKey="views" name="Views" fill={colors.visitors} cursor="pointer" maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      {country === "US" && !state && breakdown !== "visitor" ? (
        <section className="min-w-0 rounded-xl border border-desert-tan-dark bg-surface p-4 shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
          <h3 className="mt-0 text-chestnut dark:text-dark-text">U.S. states</h3>
          <p className="mt-1 text-sm text-olive dark:text-dark-muted">Click a state bar to see visits from that state.</p>
          {stateRows.length === 0 ? (
            <p className="mt-2 text-olive dark:text-dark-muted">No U.S. state totals yet.</p>
          ) : (
            <div className="mt-3 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg" style={{ height: Math.max(220, stateRows.length * 36) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stateRows}
                  layout="vertical"
                  margin={{ left: 8, right: 16 }}
                  onClick={(chart) => {
                    const index = typeof chart.activeIndex === "number" ? chart.activeIndex : Number(chart.activeIndex);
                    const row = Number.isInteger(index) ? stateRows[index] : undefined;
                    if (row) {
                      go({ country: "US", state: row.state });
                    }
                  }}
                >
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={140}
                    tick={{ fill: colors.text, fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }}
                  />
                  <Bar dataKey="views" name="Views" fill={colors.visitors} cursor="pointer" maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      ) : null}

      {path ? null : (
        <section className="min-w-0 rounded-xl border border-desert-tan-dark bg-surface p-4 shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
          <h3 className="mt-0 text-chestnut dark:text-dark-text">Pages</h3>
          <p className="mt-1 text-sm text-olive dark:text-dark-muted">Click a page bar to filter the dashboard.</p>
          {paths.length === 0 ? (
            <p className="mt-2 text-olive dark:text-dark-muted">No page totals yet.</p>
          ) : (
            <div className="mt-3 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg" style={{ height: Math.max(220, paths.length * 36) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={paths}
                  layout="vertical"
                  margin={{ left: 8, right: 16 }}
                  onClick={(state) => {
                    const index = typeof state.activeIndex === "number" ? state.activeIndex : Number(state.activeIndex);
                    const row = Number.isInteger(index) ? paths[index] : undefined;
                    if (row) {
                      go({ path: row.path });
                    }
                  }}
                >
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="path"
                    width={140}
                    tick={{ fill: colors.text, fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }}
                  />
                  <Bar dataKey="views" name="Views" fill={colors.views} cursor="pointer" maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      <section className="min-w-0 rounded-xl border border-desert-tan-dark bg-surface p-4 shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Devices</h3>
        <p className="mt-1 text-sm text-olive dark:text-dark-muted">
          Desktop, mobile, and tablet totals for the current filter.
        </p>
        {deviceRows.length === 0 ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No device totals yet.</p>
        ) : (
          <div className="mt-3 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg" style={{ height: Math.max(180, deviceRows.length * 36) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deviceRows} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={140}
                  tick={{ fill: colors.text, fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }}
                />
                <Bar dataKey="views" name="Views" fill={colors.visitors} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="min-w-0 rounded-xl border border-desert-tan-dark bg-surface p-4 shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Browsers</h3>
        <p className="mt-1 text-sm text-olive dark:text-dark-muted">
          Browser family totals for the current filter. Full browser strings are not stored.
        </p>
        {browserRows.length === 0 ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No browser totals yet.</p>
        ) : (
          <div className="mt-3 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg" style={{ height: Math.max(180, browserRows.length * 36) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={browserRows} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                <XAxis type="number" allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={140}
                  tick={{ fill: colors.text, fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }}
                />
                <Bar dataKey="views" name="Views" fill={colors.views} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="min-w-0 rounded-xl border border-desert-tan-dark bg-surface p-4 shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Referrers</h3>
        {referrers.rows.length === 0 ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No visits from other sites for this filter yet.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-olive dark:text-dark-muted">{referrerSummary(referrers)}</p>
            <div className="mt-3 w-full min-w-0 rounded-lg bg-white dark:bg-dark-bg" style={{ height: Math.max(180, referrers.rows.length * 36) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={referrers.rows} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: colors.text, fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="host"
                    width={140}
                    tick={{ fill: colors.text, fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{ background: colors.surface, borderColor: colors.grid, color: colors.text }}
                  />
                  <Bar dataKey="visits" name="Visits" fill={colors.visitors} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
