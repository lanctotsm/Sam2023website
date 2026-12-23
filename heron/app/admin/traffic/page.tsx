import Link from "next/link";
import TrafficDashboard, { TrafficLocalTime, type TrafficFilters } from "@/components/admin/TrafficDashboard";
import { getAuthUser } from "@/lib/api-utils";
import { adminCardClass, adminNavLinkClass } from "@/lib/admin-ui";
import { isTrafficVisitorId } from "@/lib/traffic";
import { trafficBrowserName, trafficDeviceName } from "@/lib/traffic-client-labels";
import { trafficCountryFlag, trafficCountryName } from "@/lib/traffic-geo";
import { trafficStateName } from "@/lib/traffic-us-state-labels";
import { trafficHref, trafficVisitorLabel, type TrafficBreakdown } from "@/lib/traffic-links";
import {
  getTrafficReport,
  getTrafficVisit,
  listTrafficVisits,
  type TrafficRange,
  type TrafficReport,
  type TrafficVisitRow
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
  visit?: string;
  visitor?: string;
  breakdown?: string;
};

const trafficRanges: TrafficRange[] = [7, 30, 90];
const visitLinkClass = "font-medium text-copper hover:text-chestnut dark:text-caramel-light";

function parseBreakdown(value: string | undefined, country: string | null): TrafficBreakdown | null {
  if (country !== "US") {
    return null;
  }
  return value === "visitor" ? "visitor" : "state";
}

function breakdownLinkClass(active: boolean): string {
  if (!active) {
    return adminNavLinkClass;
  }
  return "rounded-lg border border-chestnut bg-desert-tan px-4 py-2 text-chestnut dark:border-caramel dark:bg-dark-surface dark:text-dark-text";
}

function parseRange(value: string | undefined): TrafficRange {
  if (value === "7" || value === "90") {
    return Number(value) as TrafficRange;
  }
  return 30;
}

function parseVisitId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function visitorLabel(count: number): string {
  return count === 1 ? "1 visitor" : `${count} visitors`;
}

function StatCard({ label, views, visitors }: { label: string; views: number; visitors: number | null }) {
  return (
    <div className="rounded-xl border border-desert-tan-dark bg-surface p-4 text-center shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
      <h3 className="mb-2 text-sm uppercase tracking-wide text-olive-dark dark:text-dark-muted">{label}</h3>
      <p className="mb-1 text-4xl font-bold text-chestnut dark:text-dark-text">{views}</p>
      <p className="m-0 text-sm text-olive dark:text-dark-muted">
        {visitors == null ? "page views" : visitorLabel(visitors)}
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
    { key: "visitor", label: filters.visitor ? trafficVisitorLabel(filters.visitor) : null, clear: { visitor: null } }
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

function TrafficBreakdownLinks({ filters }: { filters: TrafficFilters }) {
  if (!filters.breakdown) {
    return null;
  }

  const breakdownFilters = { ...filters, country: "US", visitor: null };
  const byState = filters.breakdown === "state" && !filters.state;
  const byVisitor = filters.breakdown === "visitor" || Boolean(filters.state);

  return (
    <div className="mt-3 flex flex-wrap gap-2 text-sm">
      <Link
        href={trafficHref({ ...breakdownFilters, state: null, breakdown: "state" })}
        className={breakdownLinkClass(byState)}
        aria-current={byState ? "page" : undefined}
      >
        By state
      </Link>
      <Link
        href={trafficHref({ ...breakdownFilters, breakdown: "visitor" })}
        className={breakdownLinkClass(byVisitor)}
        aria-current={byVisitor ? "page" : undefined}
      >
        By individual visitor
      </Link>
    </div>
  );
}

function TrafficStats({ report, showFilteredStats }: { report: TrafficReport; showFilteredStats: boolean }) {
  const stats = showFilteredStats
    ? [{ label: report.day ?? `Last ${report.range} days`, views: report.views, visitors: report.visitors }]
    : [
        { label: "Today", ...report.today },
        { label: "Last 7 days", ...report.last7 },
        { label: "Last 30 days", ...report.last30 },
        { label: "Last 90 days", ...report.last90 }
      ];

  return (
    <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
      {stats.map(({ label, views, visitors }) => (
        <StatCard key={label} label={label} views={views} visitors={visitors} />
      ))}
    </div>
  );
}

function VisitStartedLink({ filters, visit }: { filters: TrafficFilters; visit: TrafficVisitRow }) {
  return (
    <Link href={`${trafficHref({ ...filters, visit: visit.id })}#visit`} className={visitLinkClass}>
      <TrafficLocalTime iso={visit.startedAt} />
    </Link>
  );
}

function VisitVisitorLink({ range, visitorId }: { range: TrafficRange; visitorId: string }) {
  return (
    <Link href={trafficHref({ range, visitor: visitorId })} className={visitLinkClass}>
      {trafficVisitorLabel(visitorId)}
    </Link>
  );
}

function VisitTable({
  visits,
  filters
}: {
  visits: TrafficVisitRow[];
  filters: TrafficFilters;
}) {
  if (visits.length === 0) {
    return <p className="mt-2 text-olive dark:text-dark-muted">No individual visits stored for this filter yet.</p>;
  }

  return (
    <>
      <div className="mt-3 grid gap-3 sm:hidden">
        {visits.map((visit) => (
          <div
            key={visit.id}
            className="rounded-lg border border-desert-tan-dark/70 p-3 dark:border-dark-muted/70"
          >
            <VisitStartedLink filters={filters} visit={visit} />
            <p className="mt-1 text-sm text-chestnut-dark dark:text-dark-text">
              <VisitVisitorLink range={filters.range} visitorId={visit.visitorId} />
              {" · "}
              {locationText(visit.country, visit.state)}
            </p>
            <p className="mt-1 font-mono text-xs text-olive dark:text-dark-muted">
              {visit.landingPath}
              {" · "}
              {visit.pageCount === 1 ? "1 page" : `${visit.pageCount} pages`}
              {" · "}
              {trafficDeviceName(visit.device)}
              {" · "}
              {trafficBrowserName(visit.browser)}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 hidden max-w-full min-w-0 overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-desert-tan-dark text-olive-dark dark:border-dark-muted dark:text-dark-muted">
              <th className="py-2 pr-4 font-medium">Started</th>
              <th className="py-2 pr-4 font-medium">Visitor</th>
              <th className="py-2 pr-4 font-medium">Location</th>
              <th className="py-2 pr-4 font-medium">Landing page</th>
              <th className="py-2 pr-4 font-medium">Pages</th>
              <th className="py-2 pr-4 font-medium">Device</th>
              <th className="py-2 font-medium">Browser</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((visit) => (
              <tr key={visit.id} className="border-b border-desert-tan-dark/60 dark:border-dark-muted/60">
                <td className="py-2 pr-4">
                  <VisitStartedLink filters={filters} visit={visit} />
                </td>
                <td className="py-2 pr-4">
                  <VisitVisitorLink range={filters.range} visitorId={visit.visitorId} />
                </td>
                <td className="py-2 pr-4">{locationText(visit.country, visit.state)}</td>
                <td className="py-2 pr-4 font-mono text-xs sm:text-sm">{visit.landingPath}</td>
                <td className="py-2 pr-4">{visit.pageCount}</td>
                <td className="py-2 pr-4">{trafficDeviceName(visit.device)}</td>
                <td className="py-2">{trafficBrowserName(visit.browser)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function RecentVisits({ filters }: { filters: TrafficFilters }) {
  const { range, day, country, state, path, visitor } = filters;
  const visits = listTrafficVisits({
    range,
    day: day ?? undefined,
    country: country ?? undefined,
    state: state ?? undefined,
    path: path ?? undefined,
    visitorId: visitor ?? undefined
  });

  return (
    <section className={`${adminCardClass} min-w-0`}>
      <h3 className="mt-0 text-chestnut dark:text-dark-text">
        {visitor ? `${trafficVisitorLabel(visitor)} visits` : "Recent visits"}
      </h3>
      <p className="mt-1 text-sm text-olive dark:text-dark-muted">
        Open a visit to see the pages that person viewed, in order. The latest 40 matching visits are listed.
      </p>
      <VisitTable visits={visits} filters={filters} />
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
  const visitorId = isTrafficVisitorId(params.visitor) ? params.visitor : null;
  const visitId = parseVisitId(params.visit);
  const report = getTrafficReport({
    range,
    day: params.day,
    country: params.country,
    state: params.state,
    path: params.path,
    visitorId: visitorId ?? undefined
  });
  const breakdown = parseBreakdown(params.breakdown, report.country);
  const filters: TrafficFilters = {
    range: report.range,
    day: report.day,
    country: report.country,
    state: report.state,
    path: report.path,
    visitor: visitorId,
    breakdown
  };
  const showVisitList = breakdown !== "state" || Boolean(report.state) || Boolean(visitorId) || Boolean(visitId);
  const visit = visitId ? getTrafficVisit(visitId) : null;
  const hasReportFilters = Boolean(filters.day || filters.country || filters.state || filters.path || filters.visitor);

  return (
    <div className="grid min-w-0 gap-4">
      <section className={`${adminCardClass} min-w-0`}>
        <h2 className="m-0 text-chestnut dark:text-dark-text">Traffic</h2>
        <p className="mt-2 text-chestnut-dark dark:text-dark-muted">
          First-party page views for the public site. Daily visitor counts use a hash that lasts one UTC day.
          Individual visits use an anonymous first-party cookie and keep the page sequence, country, U.S. state,
          device type, browser family, and external referrer host. Addresses and full browser strings are not stored.
          Visit detail and daily totals older than {report.retentionDays} days are deleted automatically.
        </p>
        <TrafficFilterLinks filters={filters} filtered={hasReportFilters || visitId !== null} />
        <TrafficBreakdownLinks filters={filters} />
      </section>

      <TrafficStats report={report} showFilteredStats={hasReportFilters} />

      {report.countryDataMissing ? (
        <p className="m-0 text-sm text-olive dark:text-dark-muted">
          Country totals start with visits recorded after country tracking was added.
        </p>
      ) : null}

      {report.country === "US" && report.stateDataMissing ? (
        <p className="m-0 text-sm text-olive dark:text-dark-muted">
          U.S. state totals start with visits recorded after state tracking was added.
        </p>
      ) : null}

      {report.browserDataMissing ? (
        <p className="m-0 text-sm text-olive dark:text-dark-muted">
          Browser totals start with visits recorded after browser tracking was added. Earlier visits appear as Unknown.
        </p>
      ) : null}

      <TrafficDashboard
        filters={filters}
        series={report.series}
        countries={report.countries}
        states={report.states}
        devices={report.devices}
        browsers={report.browsers}
        referrers={report.referrers}
        paths={report.paths}
        showVisitors={report.visitors != null}
      />

      {visitId && !visit ? (
        <section className={`${adminCardClass} min-w-0`}>
          <h3 className="mt-0 text-chestnut dark:text-dark-text">Visit</h3>
          <p className="mt-2 text-olive dark:text-dark-muted">That visit is no longer stored.</p>
        </section>
      ) : null}

      {visit ? (
        <section id="visit" className={`${adminCardClass} min-w-0 scroll-mt-24`}>
          <h3 className="mt-0 text-chestnut dark:text-dark-text">Visit {visit.id}</h3>
          <p className="mt-2 break-words text-sm text-chestnut-dark dark:text-dark-muted">
            <VisitVisitorLink range={report.range} visitorId={visit.visitorId} />
            {" · "}
            {locationText(visit.country, visit.state)}
            {" · "}
            {trafficDeviceName(visit.device)}
            {" · "}
            {trafficBrowserName(visit.browser)}
            {visit.referrerHost ? ` · from ${visit.referrerHost}` : ""}
          </p>
          <p className="mt-1 break-words text-sm text-olive dark:text-dark-muted">
            Started <TrafficLocalTime iso={visit.startedAt} />
            {" · "}
            last page <TrafficLocalTime iso={visit.lastSeenAt} />
          </p>
          <ol className="mt-3 grid gap-2 pl-5">
            {visit.pages.map((page, index) => (
              <li key={page.id} className="text-sm text-chestnut-dark dark:text-dark-text">
                <span className="font-mono">{page.path}</span>
                <span className="text-olive dark:text-dark-muted">
                  {" · "}
                  <TrafficLocalTime iso={page.viewedAt} />
                  {index === 0 ? " · landing" : ""}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {showVisitList && <RecentVisits filters={filters} />}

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
