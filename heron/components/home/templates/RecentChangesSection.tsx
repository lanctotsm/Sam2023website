import Link from "next/link";
import type { RecentChangesSectionData } from "@/lib/frontPageDefaults";
import { formatPostDate } from "@/lib/format-post-date";
import { buildImageUrl } from "@/lib/images";
import type { RecentChangeItem } from "@/lib/recent-changes";
import {
    homeBodyClass,
    homeBodyStyle,
    homeCardClass,
    homeHeadingStyle,
    homeSectionTitleClass,
} from "@/components/home/homeSectionStyles";

type Props = {
    data: RecentChangesSectionData;
    items: RecentChangeItem[];
};

export function RecentChangesSectionView({ data, items }: Props) {
    const heading = data.heading?.trim() || "Recent changes";
    const visible = items.slice(0, data.limit);

    return (
        <section>
            <h2 className={`mb-6 ${homeSectionTitleClass}`} style={homeHeadingStyle}>
                {heading}
            </h2>
            {visible.length === 0 ? (
                <div className={`${homeCardClass} text-center`}>
                    <p className={homeBodyClass} style={homeBodyStyle}>
                        No posts or albums yet. Check back soon for new content.
                    </p>
                </div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                    {visible.map((item) => (
                        <article
                            key={`${item.kind}-${item.id}`}
                            className={`${homeCardClass} group transition-all hover:-translate-y-0.5 hover:shadow-card-hover dark:hover:shadow-none`}
                        >
                            {item.kind === "album" && item.coverImageS3Key ? (
                                <Link
                                    href={item.href}
                                    className="mb-4 block overflow-hidden rounded-xl border border-desert-tan-dark bg-desert-tan-dark dark:border-dark-muted dark:bg-dark-bg"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={buildImageUrl(item.coverImageS3Key)}
                                        alt={item.title}
                                        className="block h-36 w-full object-cover"
                                        loading="lazy"
                                        decoding="async"
                                    />
                                </Link>
                            ) : null}
                            <div className="mb-3 flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-desert-tan/50 px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide text-chestnut-dark dark:bg-dark-muted/40 dark:text-dark-text">
                                    {item.kind === "post" ? "Post" : "Album"}
                                </span>
                                {item.date ? (
                                    <time
                                        dateTime={item.date}
                                        className="rounded-full bg-desert-tan/50 px-2.5 py-0.5 text-xs font-medium text-chestnut-dark dark:bg-dark-muted/40 dark:text-dark-text"
                                    >
                                        {formatPostDate(item.date)}
                                    </time>
                                ) : null}
                            </div>
                            <h3
                                className="text-xl font-semibold leading-tight text-[var(--page-h2-color,var(--color-chestnut))] dark:text-[var(--page-h2-color-dark,var(--color-dark-text))]"
                                style={homeHeadingStyle}
                            >
                                {item.title}
                            </h3>
                            {item.summary ? (
                                <p
                                    className={`mt-3 line-clamp-3 text-[0.98rem] leading-relaxed ${homeBodyClass}`}
                                    style={homeBodyStyle}
                                >
                                    {item.summary}
                                </p>
                            ) : null}
                            <Link
                                href={item.href}
                                className="mt-4 inline-flex min-h-[44px] items-center font-medium text-[var(--page-link-color,var(--color-copper))] transition-colors hover:opacity-80 dark:text-[var(--page-link-color-dark,var(--color-caramel-light))]"
                            >
                                {item.kind === "post" ? "Read more →" : "View album →"}
                            </Link>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}
