import { getAuthUser } from "@/lib/api-utils";
import { adminCardClass } from "@/lib/admin-ui";
import { getTrafficSummary } from "@/services/traffic";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

function StatCard({ label, views, visitors }: { label: string; views: number; visitors: number }) {
  return (
    <div className="rounded-xl border border-desert-tan-dark bg-surface p-4 text-center shadow-[0_2px_8px_rgba(72,9,3,0.08)] dark:border-dark-muted dark:bg-dark-surface">
      <h3 className="mb-2 text-sm uppercase tracking-wide text-olive-dark dark:text-dark-muted">{label}</h3>
      <p className="mb-1 text-4xl font-bold text-chestnut dark:text-dark-text">{views}</p>
      <p className="m-0 text-sm text-olive dark:text-dark-muted">{visitors} visitors</p>
    </div>
  );
}

export default async function AdminTrafficPage() {
  const user = await getAuthUser();
  if (!user) return null;

  const summary = getTrafficSummary();

  return (
    <div className="grid gap-4">
      <section className={adminCardClass}>
        <h2 className="m-0 text-chestnut dark:text-dark-text">Traffic</h2>
        <p className="mt-2 text-chestnut-dark dark:text-dark-muted">
          First-party page views for the public site. Visitors are counted once per UTC day.
          Addresses, full browser strings, query values, and referrers are not stored.
          Daily totals older than {summary.retentionDays} days are deleted automatically.
        </p>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
        <StatCard label="Today" views={summary.today.views} visitors={summary.today.visitors} />
        <StatCard label="Last 7 days" views={summary.last7.views} visitors={summary.last7.visitors} />
        <StatCard label="Last 30 days" views={summary.last30.views} visitors={summary.last30.visitors} />
        <StatCard label="Last 90 days" views={summary.last90.views} visitors={summary.last90.visitors} />
      </div>

      <section className={adminCardClass}>
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Last 30 days</h3>
        {summary.days.length === 0 ? (
          <p className="mt-2 text-olive dark:text-dark-muted">No visits recorded yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-desert-tan-dark text-olive-dark dark:border-dark-muted dark:text-dark-muted">
                  <th className="py-2 pr-4 font-medium">Day</th>
                  <th className="py-2 pr-4 font-medium">Views</th>
                  <th className="py-2 font-medium">Visitors</th>
                </tr>
              </thead>
              <tbody>
                {summary.days.map((row) => (
                  <tr key={row.day} className="border-b border-desert-tan-dark/60 dark:border-dark-muted/60">
                    <td className="py-2 pr-4">{row.day}</td>
                    <td className="py-2 pr-4">{row.views}</td>
                    <td className="py-2">{row.visitors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={adminCardClass}>
        <h3 className="mt-0 text-chestnut dark:text-dark-text">Top pages</h3>
        {summary.paths.length === 0 ? (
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
                {summary.paths.map((row) => (
                  <tr key={row.path} className="border-b border-desert-tan-dark/60 dark:border-dark-muted/60">
                    <td className="py-2 pr-4 font-mono text-xs sm:text-sm">{row.path}</td>
                    <td className="py-2">{row.views}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
