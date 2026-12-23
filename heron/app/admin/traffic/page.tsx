import Link from "next/link";
import TrafficDashboard, { TrafficLocalTime, type TrafficFilters } from "@/components/admin/TrafficDashboard";
import { getAuthUser } from "@/lib/api-utils";
import { adminCardClass, adminNavLinkClass } from "@/lib/admin-ui";
import { trafficBrowserName, trafficDeviceName } from "@/lib/traffic-client-labels";
import { trafficCountryFlag, trafficCountryName } from "@/lib/traffic-geo";
import { isTrafficIpHash, trafficIpLabel } from "@/lib/traffic";
import { trafficStateName } from "@/lib/traffic-us-state-labels";
import { trafficHref, type TrafficBreakdown } from "@/lib/traffic-links";
import {
  getTrafficPageView,
  getTrafficReport,
  listTrafficPageViews,
  type TrafficPageViewDetail,
  type TrafficPageViewRow,
  type TrafficRange,
  type TrafficReport
} from "@/services/traffic";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

type TrafficSearch = {
  range?: string;
  day?: string;
  country?: string;
  state?: string;
  path?: string;
  ip?: string;
  view?: string;
  breakdown?: string;
};

const trafficRanges: TrafficRange[] = [7, 30, 90];
const pageViewLinkClass = "font-medium text-copper hover:text-chestnut dark:text-caramel-light";

function parseBreakdown(country: string | null): TrafficBreakdown | null {
  if (country !== "US") {
    return null;
  }
  return "state";
}

function parseRange(value: string | undefined): TrafficRange {
  if (value === "7" || value === "90") {
    return Number(value) as TrafficRange;
  }
  return 30;
}

function parseViewId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseIpHash(value: string | undefined): string | null {
  return isTrafficIpHash(value) ? value : null;
}

function uniqueIpLabel(count: number, summedDays = false): string {
  if (summedDays) {
    return count === 1 ? "1 daily unique IP" : `${count} daily unique IPs`;
  }
  return count === 1 ? "1 unique IP" : `${count} unique IPs`;
}

function StatCard({
  label,
  views,
  uniqueIps,
  summedDays = false
}: {
  label: string;
  views: number;
  uniqueIps: number | null;
  summedDays?: boolean;
}) {
  return (
    <div className="rounded-xl border border-desert-tan-dark bg-surface p-4 text-center shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
      <h3 className="mb-2 text-sm uppercase tracking-wide text-olive-dark dark:text-dark-muted">{label}</h3>
      <p className="mb-1 text-4xl font-bold text-chestnut dark:text-dark-text">{views}</p>
      <p className="m-0 text-sm text-olive dark:text-dark-muted">
        {uniqueIps == null ? "page views" : uniqueIpLabel(uniqueIps, summedDays)}
      </p>
    </div>
  );
}

function countryText(code: string): string {
  return `${trafficCountryFlag(code)} ${trafficCountryName(code)}`.trim();
}

function locationText(country: string, state: string | null): string {
  const countryLabel = countryText(country);
  if (country === "US" && state) {
    return `${countryLabel} · ${trafficStateName(state)}`;
  }
  return countryLabel;
}

function utcDayFromIso(iso: string): string {
  return iso.slice(0, 10);
}

function TrafficFilterLinks({ filters, filtered }: { filters: TrafficFilters; filtered: boolean }) {
  const chips: { key: string; label: string | null; clear: Partial<TrafficFilters> }[] = [
    { key: "day", label: filters.day, clear: { day: null } },
    {
      key: "country",
      label: filters.country ? countryText(filters.country) : null,
      clear: { country: null, state: null, breakdown: null }
    },
    {
      key: "state",
      label: filters.state ? trafficStateName(filters.state) : null,
      clear: { country: "US", state: null, breakdown: "state" }
    },
    { key: "path", label: filters.path, clear: { path: null } },
    { key: "ip", label: filters.ip ? trafficIpLabel(filters.ip) : null, clear: { ip: null } }
  ];

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {trafficRanges.map((range) => (
          <Link
            key={range}
            href={trafficHref({ ...filters, range, day: null })}
            className={adminNavLinkClass}
          >
            {range} days
          </Link>
        ))}
      </div>
      {filtered && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <Link href="/admin/traffic" className={adminNavLinkClass}>
            Clear filters
          </Link>
          {chips.map(({ key, label, clear }) => label && (
            <Link key={key} href={trafficHref({ ...filters, ...clear })} className={adminNavLinkClass}>
              {label} ×
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function TrafficStats({ report, showFilteredStats }: { report: TrafficReport; showFilteredStats: boolean }) {
  const stats = showFilteredStats
    ? [{
        label: report.day ?? `Last ${report.range} days`,
        views: report.views,
        uniqueIps: report.uniqueIps,
        summedDays: report.day == null
      }]
    : [
        { label: "Today", ...report.today, summedDays: false },
        { label: "Last 7 days", ...report.last7, summedDays: true },
        { label: "Last 30 days", ...report.last30, summedDays: true },
        { label: "Last 90 days", ...report.last90, summedDays: true }
      ];

  return (
    <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
      {stats.map(({ label, views, uniqueIps, summedDays }) => (
        <StatCard key={label} label={label} views={views} uniqueIps={uniqueIps} summedDays={summedDays} />
      ))}
    </div>
  );
}

function TrafficDataNotices({ report }: { report: TrafficReport }) {
  const notices = [
    report.countryDataMissing && "Country totals start with page views recorded after country tracking was added.",
    report.country === "US" && report.stateDataMissing &&
      "U.S. state totals start with page views recorded after state tracking was added.",
    report.browserDataMissing &&
      "Browser totals start with page views recorded after browser tracking was added. Earlier page views appear as Unknown."
  ];

  return notices.map((notice) => notice && (
    <p key={notice} className="m-0 text-sm text-olive dark:text-dark-muted">{notice}</p>
  ));
}

function PageViewTimeLink({ filters, pageView }: { filters: TrafficFilters; pageView: TrafficPageViewRow }) {
  return (
    <Link href={`${trafficHref({ ...filters, view: pageView.id })}#view`} className={pageViewLinkClass}>
      <TrafficLocalTime iso={pageView.viewedAt} />
    </Link>
  );
}

function UniqueIpLink({ filters, pageView }: { filters: TrafficFilters; pageView: TrafficPageViewRow }) {
  return (
    <Link
      href={trafficHref({
        ...filters,
        day: utcDayFromIso(pageView.viewedAt),
        ip: pageView.ipHash
      })}
      className={pageViewLinkClass}
    >
      {trafficIpLabel(pageView.ipHash)}
    </Link>
  );
}

function PageViewTable({
  pageViews,
  filters
}: {
  pageViews: TrafficPageViewRow[];
  filters: TrafficFilters;
}) {
  if (pageViews.length === 0) {
    return <p className="mt-2 text-olive dark:text-dark-muted">No page views stored for this filter yet.</p>;
  }

  return (
    <>
      <div className="mt-3 grid gap-3 sm:hidden">
        {pageViews.map((pageView) => (
          <div
            key={pageView.id}
            className="rounded-lg border border-desert-tan-dark/70 p-3 dark:border-dark-muted/70"
          >
            <PageViewTimeLink filters={filters} pageView={pageView} />
            <p className="mt-1 text-sm text-chestnut-dark dark:text-dark-text">
              {locationText(pageView.country, pageView.state)}
            </p>
            <p className="mt-1 font-mono text-xs text-olive dark:text-dark-muted">
              {pageView.path}
              {" · "}
              <UniqueIpLink filters={filters} pageView={pageView} />
              {" · "}
              {trafficDeviceName(pageView.device)}
              {" · "}
              {trafficBrowserName(pageView.browser)}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 hidden max-w-full min-w-0 overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-desert-tan-dark text-olive-dark dark:border-dark-muted dark:text-dark-muted">
              <th className="py-2 pr-4 font-medium">Viewed</th>
              <th className="py-2 pr-4 font-medium">Location</th>
              <th className="py-2 pr-4 font-medium">Page</th>
              <th className="py-2 pr-4 font-medium">Unique IP</th>
              <th className="py-2 pr-4 font-medium">Device</th>
              <th className="py-2 font-medium">Browser</th>
            </tr>
          </thead>
          <tbody>
            {pageViews.map((pageView) => (
              <tr key={pageView.id} className="border-b border-desert-tan-dark/60 dark:border-dark-muted/60">
                <td className="py-2 pr-4">
                  <PageViewTimeLink filters={filters} pageView={pageView} />
                </td>
                <td className="py-2 pr-4">{locationText(pageView.country, pageView.state)}</td>
                <td className="py-2 pr-4 font-mono text-xs sm:text-sm">{pageView.path}</td>
                <td className="py-2 pr-4">
                  <UniqueIpLink filters={filters} pageView={pageView} />
                </td>
                <td className="py-2 pr-4">{trafficDeviceName(pageView.device)}</td>
                <td className="py-2">{trafficBrowserName(pageView.browser)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function RecentPageViews({ filters, viewId }: { filters: TrafficFilters; viewId: number | null }) {
  const { range, day, country, state, path, ip, breakdown } = filters;
  if (breakdown === "state" && !state && viewId === null && !ip) return null;

  const pageViews = listTrafficPageViews({
    range,
    day: day ?? undefined,
    country: country ?? undefined,
    state: state ?? undefined,
    path: path ?? undefined,
    ip: ip ?? undefined
  });

  return (
    <section className={`${adminCardClass} min-w-0`}>
      <h3 className="mt-0 text-chestnut dark:text-dark-text">Recent page views</h3>
      <p className="mt-1 text-sm text-olive dark:text-dark-muted">
        Open a row to see that unique IP&apos;s pages for the same UTC day. Click a unique IP to filter the dashboard.
        The latest 40 matching page views are listed.
      </p>
      <PageViewTable pageViews={pageViews} filters={filters} />
    </section>
  );
}

function SelectedPageView({ id }: { id: number }) {
  const pageView = getTrafficPageView(id);
  if (!pageView) {
    return (
      <section className={`${adminCardClass} min-w-0`}>
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Page view</h3>
        <p className="mt-2 text-olive dark:text-dark-muted">That page view is no longer stored.</p>
      </section>
    );
  }

  return <PageViewDetail pageView={pageView} />;
}

function PageViewDetail({ pageView }: { pageView: TrafficPageViewDetail }) {
  const sequence = pageView.pages.length > 1;
  return (
    <section id="view" className={`${adminCardClass} min-w-0 scroll-mt-24`}>
      <h3 className="mt-0 text-chestnut dark:text-dark-text">Page view {pageView.id}</h3>
      <p className="mt-2 break-words text-sm text-chestnut-dark dark:text-dark-text">
        {locationText(pageView.country, pageView.state)}
        {" · "}
        {trafficDeviceName(pageView.device)}
        {" · "}
        {trafficBrowserName(pageView.browser)}
        {pageView.referrerHost ? ` · from ${pageView.referrerHost}` : ""}
        {" · "}
        {trafficIpLabel(pageView.ipHash)}
      </p>
      <p className="mt-1 break-words text-sm text-olive dark:text-dark-muted">
        Viewed <TrafficLocalTime iso={pageView.viewedAt} />
        {sequence ? ` · ${pageView.pages.length} pages from this unique IP that UTC day` : ""}
      </p>
      <ol className="mt-3 grid gap-2 pl-5">
        {pageView.pages.map((page, index) => (
          <li key={page.id} className="text-sm text-chestnut-dark dark:text-dark-text">
            <span className="font-mono">{page.path}</span>
            <span className="text-olive dark:text-dark-muted">
              {" · "}
              <TrafficLocalTime iso={page.viewedAt} />
              {index === 0 && sequence ? " · first" : ""}
              {page.id === pageView.id ? " · selected" : ""}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default async function AdminTrafficPage({
  searchParams
}: {
  searchParams: Promise<TrafficSearch>;
}) {
  const user = await getAuthUser();
  if (!user) return null;

  const params = await searchParams;
  const range = parseRange(params.range);
  const viewId = parseViewId(params.view);
  const report = getTrafficReport({
    range,
    day: params.day,
    country: params.country,
    state: params.state,
    path: params.path,
    ip: parseIpHash(params.ip) ?? undefined
  });
  const breakdown = parseBreakdown(report.country);
  const filters: TrafficFilters = {
    range: report.range,
    day: report.day,
    country: report.country,
    state: report.state,
    path: report.path,
    ip: report.ip,
    breakdown
  };
  const hasReportFilters = [filters.day, filters.country, filters.state, filters.path, filters.ip].some(Boolean);

  return (
    <div className="grid min-w-0 gap-4">
      <section className={`${adminCardClass} min-w-0`}>
        <h2 className="m-0 text-chestnut dark:text-dark-text">Traffic</h2>
        <p className="mt-2 text-chestnut-dark dark:text-dark-muted">
          First-party page views for the public site. Daily unique IP counts use an HMAC-SHA3-512 hash that lasts one UTC day.
          Same-day page views from the same address share that hash, so the sequence can be opened from a page view.
          Each page view keeps the country, U.S. state, device type, browser family, and external referrer host.
          Addresses and full browser strings are not stored. No visitor cookie is set.
          Page-view detail and daily totals older than {report.retentionDays} days are deleted automatically.
        </p>
        <TrafficFilterLinks filters={filters} filtered={hasReportFilters || viewId !== null} />
      </section>

      <TrafficStats report={report} showFilteredStats={hasReportFilters} />
      <TrafficDataNotices report={report} />

      <TrafficDashboard
        filters={filters}
        series={report.series}
        countries={report.countries}
        states={report.states}
        devices={report.devices}
        browsers={report.browsers}
        referrers={report.referrers}
        paths={report.paths}
        showUniqueIps={report.uniqueIps != null}
      />

      {viewId !== null && <SelectedPageView id={viewId} />}
      <RecentPageViews filters={filters} viewId={viewId} />

      <p className="m-0 text-sm text-olive dark:text-dark-muted">
        Samuel Lanctot uses the IP2Location LITE database for{" "}
        <a href="https://www.ip2location.com" className="underline">
          IP geolocation
        </a>
        . U.S. state lookup uses{" "}
        <a href="https://db-ip.com" className="underline">
          IP Geolocation by DB-IP
        </a>
        .
      </p>
    </div>
  );
}
