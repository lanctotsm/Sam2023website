import type { TrafficCountryRow, TrafficDayRow } from "@/services/traffic";
import { trafficCountryFlag, trafficCountryName } from "@/lib/traffic-geo";

function visitorLabel(count: number): string {
  return count === 1 ? "1 visitor" : `${count} visitors`;
}

export function TrafficDayChart({ days }: { days: TrafficDayRow[] }) {
  const width = 720;
  const height = 180;
  const chartHeight = 140;
  const max = Math.max(1, ...days.map((day) => day.views));
  const slot = days.length > 1 ? width / days.length : 48;
  const originX = days.length === 1 ? (width - slot) / 2 : 0;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-44 w-full"
      role="img"
      aria-label="Daily page views"
    >
      {days.map((day, index) => {
        const barHeight = Math.max(day.views > 0 ? 2 : 0, (day.views / max) * chartHeight);
        const x = originX + index * slot + 1;
        const y = chartHeight - barHeight;
        const detail =
          day.visitors > 0
            ? `${day.day}: ${day.views} views, ${visitorLabel(day.visitors)}`
            : `${day.day}: ${day.views} views`;
        return (
          <rect
            key={day.day}
            x={x}
            y={y}
            width={Math.max(1, slot - 2)}
            height={barHeight}
            fill="#480903"
          >
            <title>{detail}</title>
          </rect>
        );
      })}
      {days.length === 1 ? (
        <text x={width / 2} y={height - 8} fontSize="12" fill="#6b5b4b" textAnchor="middle">
          {days[0].day}
        </text>
      ) : null}
      {days.length > 1 ? (
        <>
          <text x="0" y={height - 8} fontSize="12" fill="#6b5b4b">
            {days[0].day}
          </text>
          <text x={width} y={height - 8} fontSize="12" fill="#6b5b4b" textAnchor="end">
            {days[days.length - 1].day}
          </text>
        </>
      ) : null}
    </svg>
  );
}

export function TrafficCountryBars({
  countries,
  hrefFor
}: {
  countries: TrafficCountryRow[];
  hrefFor: (country: string) => string;
}) {
  const max = Math.max(1, ...countries.map((row) => row.views));

  return (
    <div className="mt-3 grid gap-2">
      {countries.map((row) => {
        const flag = trafficCountryFlag(row.country);
        const name = trafficCountryName(row.country);
        return (
          <a
            key={row.country}
            href={hrefFor(row.country)}
            className="grid gap-1 rounded-lg px-1 py-1 hover:bg-desert-tan/60 dark:hover:bg-dark-bg"
          >
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-chestnut dark:text-dark-text">
                {flag ? `${flag} ` : ""}
                {name}
              </span>
              <span className="text-olive dark:text-dark-muted">
                {row.views} views
                {row.visitors > 0 ? ` · ${visitorLabel(row.visitors)}` : ""}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-desert-tan dark:bg-dark-bg">
              <div
                className="h-full rounded-full bg-caramel"
                style={{ width: `${Math.max(4, (row.views / max) * 100)}%` }}
              />
            </div>
          </a>
        );
      })}
    </div>
  );
}
