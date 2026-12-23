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

function AlbumPhotoStack({ item }: { item: RecentChangeItem }) {
    const keys = item.previewImageS3Keys.slice(0, 3);
    const frames = keys.length > 0 ? keys : [null];
    const stackWidth = frames.length > 1 ? "w-[6.6rem]" : "w-[4.9rem]";

    return (
        <Link
            href={item.href}
            className={`relative mt-1 block h-[5.75rem] shrink-0 ${stackWidth}`}
            aria-label={`View album ${item.title}`}
        >
            {frames
                .map((key, index) => ({ key, index }))
                .reverse()
                .map(({ key, index }) => (
                    <span
                        key={`${item.id}-${key ?? "empty"}-${index}`}
                        className="absolute left-0 top-2 block h-[4.75rem] w-[4.75rem] overflow-hidden rounded-lg border border-desert-tan-dark bg-desert-tan-dark shadow-sm dark:border-dark-muted dark:bg-dark-bg"
                        style={{
                            transform: `translate(${index * 14}px, ${index * -8}px) rotate(${index * 5}deg)`,
                            zIndex: frames.length - index,
                        }}
                    >
                        {key ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={buildImageUrl(key)}
                                alt={index === 0 ? item.title : ""}
                                className="block h-full w-full object-cover"
                                loading="lazy"
                                decoding="async"
                            />
                        ) : (
                            <span className="grid h-full place-items-center px-1 text-center text-[0.7rem] leading-tight text-olive dark:text-dark-muted">
                                No photos
                            </span>
                        )}
                    </span>
                ))}
        </Link>
    );
}

export function RecentChangesSectionView({ data, items }: Props) {
    const heading = data.heading?.trim() || "What's new";
    const visible = items.slice(0, data.limit);

    return (
        <section>
            <h2 className={`mb-5 ${homeSectionTitleClass}`} style={homeHeadingStyle}>
                {heading}
            </h2>
            {visible.length === 0 ? (
                <div className={`${homeCardClass} !p-4 text-center sm:!p-5`}>
                    <p className={homeBodyClass} style={homeBodyStyle}>
                        No posts or albums yet. Check back soon for new content.
                    </p>
                </div>
            ) : (
                <div className="grid items-start gap-3 sm:grid-cols-2">
                    {visible.map((item) => (
                        <article
                            key={`${item.kind}-${item.id}`}
                            className={`${homeCardClass} group flex gap-3 !p-4 transition-all hover:-translate-y-0.5 hover:shadow-card-hover sm:!p-5 dark:hover:shadow-none`}
                        >
                            {item.kind === "album" ? <AlbumPhotoStack item={item} /> : null}
                            <div className="min-w-0 flex-1">
                                <div className="mb-2 flex flex-wrap items-center gap-2">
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
                                    className="text-lg font-semibold leading-tight text-[var(--page-h2-color,var(--color-chestnut))] dark:text-[var(--page-h2-color-dark,var(--color-dark-text))]"
                                    style={homeHeadingStyle}
                                >
                                    {item.title}
                                </h3>
                                {item.summary ? (
                                    <p
                                        className={`mt-1.5 line-clamp-2 text-[0.95rem] leading-snug ${homeBodyClass}`}
                                        style={homeBodyStyle}
                                    >
                                        {item.summary}
                                    </p>
                                ) : null}
                                {item.kind === "album" && item.photoCount != null ? (
                                    <p className="mt-1 text-sm text-olive dark:text-dark-muted">
                                        {item.photoCount} {item.photoCount === 1 ? "photo" : "photos"}
                                    </p>
                                ) : null}
                                <Link
                                    href={item.href}
                                    className="mt-1 inline-flex min-h-[40px] items-center font-medium text-[var(--page-link-color,var(--color-copper))] transition-colors hover:opacity-80 dark:text-[var(--page-link-color-dark,var(--color-caramel-light))]"
                                >
                                    {item.kind === "post" ? "Read more →" : "View album →"}
                                </Link>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}
