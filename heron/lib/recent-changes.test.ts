import { describe, expect, it } from "vitest";
import { attachAlbumPreviewImages, buildRecentChangesFeed } from "./recent-changes";

const posts = [
    {
        id: 1,
        title: "Old post",
        slug: "old-post",
        summary: "From years ago",
        published_at: "2019-04-01T00:00:00.000Z",
        created_at: "2019-03-01T00:00:00.000Z",
    },
    {
        id: 2,
        title: "Scheduled later, published recently",
        slug: "recent-publish",
        summary: "Went live this week",
        published_at: "2026-12-20T00:00:00.000Z",
        created_at: "2024-01-01T00:00:00.000Z",
    },
    {
        id: 3,
        title: "Draft-era created date",
        slug: "created-only",
        summary: "No published_at",
        published_at: null,
        created_at: "2026-12-18T00:00:00.000Z",
    },
];

const albums = [
    {
        id: 10,
        title: "Old album",
        slug: "old-album",
        description: "Also years ago",
        created_at: "2018-06-01T00:00:00.000Z",
        cover_image_s3_key: "old.jpg",
        photo_count: 2,
    },
    {
        id: 11,
        title: "New album",
        slug: "new-album",
        description: "Just added",
        created_at: "2026-12-21T00:00:00.000Z",
        cover_image_s3_key: "new.jpg",
        photo_count: 4,
    },
];

describe("buildRecentChangesFeed", () => {
    it("mixes posts and albums by recency and uses published_at for posts", () => {
        const feed = buildRecentChangesFeed(posts, albums);
        expect(feed.map((item) => item.title)).toEqual([
            "New album",
            "Scheduled later, published recently",
            "Draft-era created date",
            "Old post",
            "Old album",
        ]);
        expect(feed[1]?.date).toBe("2026-12-20T00:00:00.000Z");
        expect(feed[0]?.href).toBe("/albums/new-album");
        expect(feed[1]?.href).toBe("/posts/recent-publish");
        expect(feed[0]?.previewImageS3Keys).toEqual(["new.jpg"]);
        expect(feed[0]?.photoCount).toBe(4);
    });

    it("attaches stacked preview photos for albums", () => {
        const feed = attachAlbumPreviewImages(buildRecentChangesFeed(posts, albums), {
            "11": ["cover.jpg", "second.jpg", "third.jpg"],
        });
        const album = feed.find((item) => item.id === 11);
        expect(album?.previewImageS3Keys).toEqual(["cover.jpg", "second.jpg", "third.jpg"]);
        expect(album?.coverImageS3Key).toBe("cover.jpg");
    });

    it("keeps the newest X items even when they fall outside a recent date window", () => {
        const feed = buildRecentChangesFeed(posts, albums, 4);
        expect(feed).toHaveLength(4);
        expect(feed.map((item) => item.title)).toEqual([
            "New album",
            "Scheduled later, published recently",
            "Draft-era created date",
            "Old post",
        ]);
        expect(feed.some((item) => item.title === "Old post")).toBe(true);
        expect(feed.some((item) => item.title === "Old album")).toBe(false);
    });

    it("returns every item when the combined list is shorter than the limit", () => {
        const feed = buildRecentChangesFeed(posts.slice(0, 1), albums.slice(0, 1), 6);
        expect(feed).toHaveLength(2);
    });

    it("encodes post and album slugs as single URL path segments", () => {
        const feed = buildRecentChangesFeed(
            [
                {
                    id: 4,
                    title: "Hash post",
                    slug: "trip#1",
                    summary: "",
                    published_at: "2026-12-22T00:00:00.000Z",
                    created_at: "2026-12-22T00:00:00.000Z",
                },
            ],
            [
                {
                    id: 12,
                    title: "Hash album",
                    slug: "trip#1",
                    description: "",
                    created_at: "2026-12-21T00:00:00.000Z",
                    cover_image_s3_key: null,
                    photo_count: 0,
                },
            ]
        );
        expect(feed.find((item) => item.kind === "post")?.href).toBe("/posts/trip%231");
        expect(feed.find((item) => item.kind === "album")?.href).toBe("/albums/trip%231");
    });
});
