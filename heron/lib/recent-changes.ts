import type { Album, Post } from "@/lib/api";

export type RecentChangeKind = "post" | "album";

export type RecentChangeItem = {
    kind: RecentChangeKind;
    id: number;
    title: string;
    href: string;
    summary: string;
    date: string;
    coverImageS3Key: string | null;
    previewImageS3Keys: string[];
    photoCount: number | null;
};

type RecentPostInput = Pick<Post, "id" | "title" | "slug" | "summary" | "published_at" | "created_at">;
type RecentAlbumInput = Pick<
    Album,
    "id" | "title" | "slug" | "description" | "created_at" | "cover_image_s3_key" | "photo_count"
>;

function itemTime(date: string): number {
    const ms = Date.parse(date);
    return Number.isNaN(ms) ? 0 : ms;
}

export function postRecentDate(post: Pick<Post, "published_at" | "created_at">): string {
    return post.published_at || post.created_at;
}

/**
 * Merge public posts and albums into one newest-first feed.
 * When `limit` is set, keep that many items. Age is ignored: an older item
 * still appears if it is among the most recent `limit` entries.
 */
export function buildRecentChangesFeed(
    posts: RecentPostInput[],
    albums: RecentAlbumInput[],
    limit?: number
): RecentChangeItem[] {
    const items: RecentChangeItem[] = [
        ...posts.map((post) => ({
            kind: "post" as const,
            id: post.id,
            title: post.title,
            href: `/posts/${encodeURIComponent(post.slug)}`,
            summary: post.summary || "",
            date: postRecentDate(post),
            coverImageS3Key: null,
            previewImageS3Keys: [],
            photoCount: null,
        })),
        ...albums.map((album) => ({
            kind: "album" as const,
            id: album.id,
            title: album.title,
            href: `/albums/${encodeURIComponent(album.slug)}`,
            summary: album.description || "",
            date: album.created_at,
            coverImageS3Key: album.cover_image_s3_key ?? null,
            previewImageS3Keys: album.cover_image_s3_key ? [album.cover_image_s3_key] : [],
            photoCount: album.photo_count ?? null,
        })),
    ];

    items.sort((a, b) => {
        const delta = itemTime(b.date) - itemTime(a.date);
        if (delta !== 0) return delta;
        if (a.kind !== b.kind) return a.kind === "post" ? -1 : 1;
        return b.id - a.id;
    });

    if (limit == null) return items;
    const safeLimit = Math.max(0, Math.floor(limit));
    return items.slice(0, safeLimit);
}

export function attachAlbumPreviewImages(
    items: RecentChangeItem[],
    previewsByAlbumId: Record<string, string[]>
): RecentChangeItem[] {
    return items.map((item) => {
        if (item.kind !== "album") return item;
        const previews = previewsByAlbumId[String(item.id)] ?? [];
        if (previews.length === 0) return item;
        return {
            ...item,
            coverImageS3Key: previews[0] ?? item.coverImageS3Key,
            previewImageS3Keys: previews,
        };
    });
}
