import Link from "next/link";
import { TrafficCountryBars, TrafficDayChart } from "@/components/admin/TrafficCharts";
import { getAuthUser } from "@/lib/api-utils";
import { adminCardClass, adminNavLinkClass } from "@/lib/admin-ui";
import { trafficCountryFlag, trafficCountryName } from "@/lib/traffic-geo";
import { getTrafficReport, type TrafficRange } from "@/services/traffic";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

type TrafficSearch = {
  range?: string;
  day?: string;
  country?: string;
  path?: string;
};

function parseRange(value: string | undefined): TrafficRange {
  if (value === "7" || value === "90") {
    return Number(value) as TrafficRange;
  }
  return 30;
}

function trafficHref(query: {
  range?: TrafficRange;
  day?: string | null;
  country?: string | null;
  path?: string | null;
}): string {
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
  if (query.path) {
    params.set("path", query.path);
  }
  const encoded = params.toString();
  return encoded ? `/admin/traffic?${encoded}` : "/admin/traffic";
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

export default async function AdminTrafficPage({
  searchParams
}: {
  searchParams: Promise<TrafficSearch>;
}) {
  const user = await getAuthUser();
  if (!user) return null;

  const params = await searchParams;
  const range = parseRange(params.range);
  const report = getTrafficReport({
    range,
    day: params.day,
    country: params.country,
    path: params.path
  });

  const countryLabel = report.country
    ? `${trafficCountryFlag(report.country)} ${trafficCountryName(report.country)}`.trim()
    : null;
  const filtered = Boolean(report.day || report.country || report.path);

  return (
    <div className="grid gap-4">
      <section className={adminCardClass}>
        <h2 className="m-0 text-chestnut dark:text-dark-text">Traffic</h2>
        <p className="mt-2 text-chestnut-dark dark:text-dark-muted">
          First-party page views for the public site. Visitors are counted once per UTC day.
          Country comes from the request address, then the address is discarded.
          Addresses, full browser strings, query values, and referrers are not stored.
          Daily totals older than {report.retentionDays} days are deleted automatically.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {([7, 30, 90] as TrafficRange[]).map((value) => (
            <Link
              key={value}
              href={trafficHref({ range: value, country: report.country, path: report.path })}
              className={adminNavLinkClass}
            >
              {value} days
            </Link>
          ))}
        </div>
        {filtered ? (
          <p className="mt-3 text-sm text-chestnut-dark dark:text-dark-muted">
            <Link href="/admin/traffic" className="font-medium text-copper hover:text-chestnut dark:text-caramel-light">
              All traffic
            </Link>
            {report.day ? ` · ${report.day}` : ""}
            {countryLabel ? (
              <>
                {" · "}
                <Link
                  href={trafficHref({ range: report.range, country: report.country })}
                  className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
                >
                  {countryLabel}
                </Link>
              </>
            ) : null}
            {report.path ? ` · ${report.path}` : ""}
          </p>
        ) : null}
      </section>

      {filtered ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
          <StatCard
            label={report.day ? report.day : `Last ${report.range} days`}
            views={report.views}
            visitors={report.visitors}
          />
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
          <StatCard label="Today" views={report.today.views} visitors={report.today.visitors} />
          <StatCard label="Last 7 days" views={report.last7.views} visitors={report.last7.visitors} />
          <StatCard label="Last 30 days" views={report.last30.views} visitors={report.last30.visitors} />
          <StatCard label="Last 90 days" views={report.last90.views} visitors={report.last90.visitors} />
        </div>
      )}

      <section className={adminCardClass}>
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Views by day</h3>
        {report.series.every((row) => row.views === 0) ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No visits recorded yet.</p>
        ) : (
          <div className="mt-3">
            <TrafficDayChart days={report.series} />
          </div>
        )}
      </section>

      {report.country ? null : (
        <section className={adminCardClass}>
          <h3 className="mt-0 text-chestnut dark:text-dark-text">Countries</h3>
          {report.countryDataMissing ? (
            <p className="mt-2 text-olive dark:text-dark-muted">
              Country totals start with visits recorded after country tracking was added.
            </p>
          ) : null}
          {report.countries.length === 0 ? (
            <p className="mt-2 text-olive dark:text-dark-muted">No country totals yet.</p>
          ) : (
            <TrafficCountryBars
              countries={report.countries}
              hrefFor={(country) =>
                trafficHref({
                  range: report.range,
                  day: report.day,
                  country,
                  path: report.path
                })
              }
            />
          )}
        </section>
      )}

      <section className={adminCardClass}>
        <h3 className="mt-0 text-chestnut dark:text-dark-text">
          {report.day ? report.day : `Last ${report.range} days`}
        </h3>
        {report.days.length === 0 ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No visits recorded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-desert-tan-dark text-olive-dark dark:border-dark-muted dark:text-dark-muted">
                  <th className="py-2 pr-4 font-medium">Day</th>
                  <th className="py-2 pr-4 font-medium">Views</th>
                  {report.visitors == null ? null : <th className="py-2 font-medium">Visitors</th>}
                </tr>
              </thead>
              <tbody>
                {report.days.map((row) => (
                  <tr key={row.day} className="border-b border-desert-tan-dark/60 dark:border-dark-muted/60">
                    <td className="py-2 pr-4">
                      <Link
                        href={trafficHref({
                          range: report.range,
                          day: row.day,
                          country: report.country,
                          path: report.path
                        })}
                        className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
                      >
                        {row.day}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{row.views}</td>
                    {report.visitors == null ? null : <td className="py-2">{row.visitors}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={adminCardClass}>
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Top pages</h3>
        {report.path ? (
          <p className="mt-2 text-olive dark:text-dark-muted">
            Showing {report.path}
            {countryLabel ? ` for ${countryLabel}` : ""}.
          </p>
        ) : report.paths.length === 0 ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No page totals yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-desert-tan-dark text-olive-dark dark:border-dark-muted dark:text-dark-muted">
                  <th className="py-2 pr-4 font-medium">Path</th>
                  <th className="py-2 font-medium">Views</th>
                </tr>
              </thead>
              <tbody>
                {report.paths.map((row) => (
                  <tr key={row.path} className="border-b border-desert-tan-dark/60 dark:border-dark-muted/60">
                    <td className="py-2 pr-4 font-mono text-xs sm:text-sm">
                      <Link
                        href={trafficHref({
                          range: report.range,
                          day: report.day,
                          country: report.country,
                          path: row.path
                        })}
                        className="font-medium text-copper hover:text-chestnut dark:text-caramel-light"
                      >
                        {row.path}
                      </Link>
                    </td>
                    <td className="py-2">{row.views}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="m-0 text-xs text-olive dark:text-dark-muted">
        Country lookup uses IP2Location LITE data from{" "}
        <a href="https://lite.ip2location.com" className="underline">
          lite.ip2location.com
        </a>
        .
      </p>
    </div>
  );
}
