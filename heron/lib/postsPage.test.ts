import { describe, expect, it } from "vitest";
import {
    createDefaultPostsPageConfig,
    DEFAULT_POSTS_LIST_SECTION_ID,
    parsePostsPageConfig,
} from "@/lib/postsPage";

describe("parsePostsPageConfig", () => {
    it("defaults to showPosts true with posts-list section", () => {
        const config = parsePostsPageConfig(null);
        expect(config.showPosts).toBe(true);
        expect(config.sections.some((s) => s.templateId === "posts-list")).toBe(true);
        expect(config.sectionOrder).toContain(DEFAULT_POSTS_LIST_SECTION_ID);
    });

    it("preserves showPosts false and still has posts-list", () => {
        const raw = JSON.stringify({
            showPosts: false,
            sections: [
                {
                    id: DEFAULT_POSTS_LIST_SECTION_ID,
                    templateId: "posts-list",
                    label: "Posts",
                    removable: false,
                    data: { heading: "Posts" },
                },
                {
                    id: "feed-1",
                    templateId: "rss-feed",
                    label: "Watches",
                    data: { title: "Recent watches", feedUrl: "https://letterboxd.com/user/rss/" },
                },
            ],
            sectionOrder: ["feed-1", DEFAULT_POSTS_LIST_SECTION_ID],
        });
        const config = parsePostsPageConfig(raw);
        expect(config.showPosts).toBe(false);
        expect(config.sections.find((s) => s.templateId === "posts-list")).toBeDefined();
        expect(config.sectionOrder[0]).toBe("feed-1");
    });

    it("re-inserts posts-list if missing from hand-edited JSON", () => {
        const raw = JSON.stringify({
            showPosts: true,
            sections: [
                {
                    id: "feed-1",
                    templateId: "rss-feed",
                    label: "Feed",
                    data: { title: "Feed", feedUrl: "https://example.com/rss.xml" },
                },
            ],
            sectionOrder: ["feed-1"],
        });
        const config = parsePostsPageConfig(raw);
        expect(config.sections.some((s) => s.templateId === "posts-list")).toBe(true);
    });

    it("keeps a removed section out of the page order", () => {
        const raw = JSON.stringify({
            showPosts: true,
            sections: [
                {
                    id: DEFAULT_POSTS_LIST_SECTION_ID,
                    templateId: "posts-list",
                    label: "Posts",
                    removable: false,
                    data: { heading: "Posts" },
                },
                {
                    id: "feed-1",
                    templateId: "rss-feed",
                    label: "Watches",
                    removable: true,
                    data: { title: "Recent watches", feedUrl: "https://letterboxd.com/user/rss/" },
                },
            ],
            sectionOrder: [DEFAULT_POSTS_LIST_SECTION_ID],
        });
        const config = parsePostsPageConfig(raw);
        expect(config.sections.map((section) => section.id)).toContain("feed-1");
        expect(config.sectionOrder).toEqual([DEFAULT_POSTS_LIST_SECTION_ID]);
    });

    it("puts the posts list back when the order omitted it", () => {
        const raw = JSON.stringify({
            showPosts: true,
            sections: [
                {
                    id: DEFAULT_POSTS_LIST_SECTION_ID,
                    templateId: "posts-list",
                    label: "Posts",
                    removable: false,
                    data: { heading: "Posts" },
                },
                {
                    id: "feed-1",
                    templateId: "rss-feed",
                    label: "Feed",
                    removable: true,
                    data: { title: "Feed", feedUrl: "https://example.com/rss.xml" },
                },
            ],
            sectionOrder: ["feed-1"],
        });
        const config = parsePostsPageConfig(raw);
        expect(config.sectionOrder).toEqual(["feed-1", DEFAULT_POSTS_LIST_SECTION_ID]);
    });

    it("keeps https feed URLs", () => {
        const raw = JSON.stringify({
            showPosts: true,
            sections: createDefaultPostsPageConfig().sections.concat({
                id: "feed-ok",
                templateId: "rss-feed" as const,
                label: "Feed",
                removable: true,
                data: { title: "Feed", feedUrl: "https://example.com/rss.xml" },
            }),
            sectionOrder: [DEFAULT_POSTS_LIST_SECTION_ID, "feed-ok"],
        });
        const config = parsePostsPageConfig(raw);
        const feed = config.sections.find((s) => s.id === "feed-ok");
        expect((feed?.data as { feedUrl: string }).feedUrl).toBe("https://example.com/rss.xml");
    });

    it("clears http and private feed URLs", () => {
        const raw = JSON.stringify({
            showPosts: true,
            sections: createDefaultPostsPageConfig().sections.concat(
                {
                    id: "feed-http",
                    templateId: "rss-feed" as const,
                    label: "HTTP",
                    removable: true,
                    data: { title: "HTTP", feedUrl: "http://example.com/rss.xml" },
                },
                {
                    id: "feed-private",
                    templateId: "rss-feed" as const,
                    label: "Private",
                    removable: true,
                    data: { title: "Private", feedUrl: "https://127.0.0.1/rss" },
                }
            ),
            sectionOrder: [DEFAULT_POSTS_LIST_SECTION_ID, "feed-http", "feed-private"],
        });
        const config = parsePostsPageConfig(raw);
        expect((config.sections.find((s) => s.id === "feed-http")?.data as { feedUrl: string }).feedUrl).toBe(
            ""
        );
        expect(
            (config.sections.find((s) => s.id === "feed-private")?.data as { feedUrl: string }).feedUrl
        ).toBe("");
    });

    it("ignores homepage-only recent-changes sections", () => {
        const raw = JSON.stringify({
            showPosts: true,
            sections: createDefaultPostsPageConfig().sections.concat({
                id: "home-feed",
                templateId: "recent-changes" as never,
                label: "Recent changes",
                removable: true,
                data: { heading: "Recent changes", limit: 6 },
            }),
            sectionOrder: [DEFAULT_POSTS_LIST_SECTION_ID, "home-feed"],
        });
        const config = parsePostsPageConfig(raw);
        expect(config.sections.some((section) => section.id === "home-feed")).toBe(false);
    });
});
