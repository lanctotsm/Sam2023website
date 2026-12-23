import Link from "next/link";
import TrafficDashboard, { TrafficLocalTime } from "@/components/admin/TrafficDashboard";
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

function VisitTable({
  visits,
  range,
  day,
  country,
  state,
  path,
  visitorId,
  breakdown
}: {
  visits: TrafficVisitRow[];
  range: TrafficRange;
  day: string | null;
  country: string | null;
  state: string | null;
  path: string | null;
  visitorId: string | null;
  breakdown: TrafficBreakdown | null;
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
            <Link
              href={`${trafficHref({ range, day, country, state, path, visitor: visitorId, visit: visit.id, breakdown })}#visit`}
              className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
            >
              <TrafficLocalTime iso={visit.startedAt} />
            </Link>
            <p className="mt-1 text-sm text-chestnut-dark dark:text-dark-text">
              <Link
                href={trafficHref({ range, visitor: visit.visitorId })}
                className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
              >
                {trafficVisitorLabel(visit.visitorId)}
              </Link>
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
                  <Link
                    href={`${trafficHref({ range, day, country, state, path, visitor: visitorId, visit: visit.id, breakdown })}#visit`}
                    className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
                  >
                    <TrafficLocalTime iso={visit.startedAt} />
                  </Link>
                </td>
                <td className="py-2 pr-4">
                  <Link
                    href={trafficHref({ range, visitor: visit.visitorId })}
                    className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
                  >
                    {trafficVisitorLabel(visit.visitorId)}
                  </Link>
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
  const showVisitList = breakdown !== "state" || Boolean(report.state) || Boolean(visitorId) || Boolean(visitId);
  const visits = listTrafficVisits({
    range: report.range,
    day: report.day ?? undefined,
    country: report.country ?? undefined,
    state: report.state ?? undefined,
    path: report.path ?? undefined,
    visitorId: visitorId ?? undefined
  });
  const visit = visitId ? getTrafficVisit(visitId) : null;

  const countryLabel = report.country ? countryText(report.country) : null;
  const stateLabel = report.state ? trafficStateName(report.state) : null;
  const filtered = Boolean(report.day || report.country || report.state || report.path || visitorId || visitId);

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
        <div className="mt-3 flex flex-wrap gap-2">
          {([7, 30, 90] as TrafficRange[]).map((value) => (
            <Link
              key={value}
              href={trafficHref({
                range: value,
                country: report.country,
                state: report.state,
                path: report.path,
                visitor: visitorId,
                breakdown
              })}
              className={adminNavLinkClass}
            >
              {value} days
            </Link>
          ))}
        </div>
        {filtered ? (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link href="/admin/traffic" className={adminNavLinkClass}>
              Clear filters
            </Link>
            {report.day ? (
              <Link
                href={trafficHref({ range: report.range, country: report.country, state: report.state, path: report.path, visitor: visitorId, breakdown })}
                className={adminNavLinkClass}
              >
                {report.day} ×
              </Link>
            ) : null}
            {countryLabel ? (
              <Link
                href={trafficHref({ range: report.range, day: report.day, path: report.path, visitor: visitorId })}
                className={adminNavLinkClass}
              >
                {countryLabel} ×
              </Link>
            ) : null}
            {stateLabel ? (
              <Link
                href={trafficHref({
                  range: report.range,
                  day: report.day,
                  country: "US",
                  path: report.path,
                  visitor: visitorId,
                  breakdown: "state"
                })}
                className={adminNavLinkClass}
              >
                {stateLabel} ×
              </Link>
            ) : null}
            {report.path ? (
              <Link
                href={trafficHref({
                  range: report.range,
                  day: report.day,
                  country: report.country,
                  state: report.state,
                  visitor: visitorId,
                  breakdown
                })}
                className={adminNavLinkClass}
              >
                {report.path} ×
              </Link>
            ) : null}
            {visitorId ? (
              <Link
                href={trafficHref({
                  range: report.range,
                  day: report.day,
                  country: report.country,
                  state: report.state,
                  path: report.path,
                  breakdown
                })}
                className={adminNavLinkClass}
              >
                {trafficVisitorLabel(visitorId)} ×
              </Link>
            ) : null}
          </div>
        ) : null}
        {breakdown ? (
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link
              href={trafficHref({
                range: report.range,
                day: report.day,
                country: "US",
                path: report.path,
                breakdown: "state"
              })}
              className={breakdownLinkClass(breakdown === "state" && !report.state)}
              aria-current={breakdown === "state" && !report.state ? "page" : undefined}
            >
              By state
            </Link>
            <Link
              href={trafficHref({
                range: report.range,
                day: report.day,
                country: "US",
                state: report.state,
                path: report.path,
                breakdown: "visitor"
              })}
              className={breakdownLinkClass(breakdown === "visitor" || Boolean(report.state))}
              aria-current={breakdown === "visitor" || Boolean(report.state) ? "page" : undefined}
            >
              By individual visitor
            </Link>
          </div>
        ) : null}
      </section>

      {visitorId || (filtered && !visit) ? (
        <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
          <StatCard
            label={report.day ? report.day : `Last ${report.range} days`}
            views={report.views}
            visitors={report.visitors}
          />
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
          <StatCard label="Today" views={report.today.views} visitors={report.today.visitors} />
          <StatCard label="Last 7 days" views={report.last7.views} visitors={report.last7.visitors} />
          <StatCard label="Last 30 days" views={report.last30.views} visitors={report.last30.visitors} />
          <StatCard label="Last 90 days" views={report.last90.views} visitors={report.last90.visitors} />
        </div>
      )}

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
        range={report.range}
        day={report.day}
        country={report.country}
        state={report.state}
        path={report.path}
        visitorId={visitorId}
        breakdown={breakdown}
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
            <Link
              href={trafficHref({ range: report.range, visitor: visit.visitorId })}
              className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
            >
              {trafficVisitorLabel(visit.visitorId)}
            </Link>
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

      {showVisitList ? (
        <section className={`${adminCardClass} min-w-0`}>
          <h3 className="mt-0 text-chestnut dark:text-dark-text">
            {visitorId ? `${trafficVisitorLabel(visitorId)} visits` : "Recent visits"}
          </h3>
          <p className="mt-1 text-sm text-olive dark:text-dark-muted">
            Open a visit to see the pages that person viewed, in order. The latest 40 matching visits are listed.
          </p>
          <VisitTable
            visits={visits}
            range={report.range}
            day={report.day}
            country={report.country}
            state={report.state}
            path={report.path}
            visitorId={visitorId}
            breakdown={breakdown}
          />
        </section>
      ) : null}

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
