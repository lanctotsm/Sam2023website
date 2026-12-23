import { describe, it, expect } from "vitest";
import {
    parsePageStyles,
    parseFrontPageConfig,
    defaultPageBackground,
    defaultPageStyle,
    defaultPageStyles,
    defaultFrontPage,
    createDefaultFrontPageConfig,
    createTextBlockSection,
    findSection,
    DEFAULT_RECENT_CHANGES_SECTION_ID,
} from "./frontPageDefaults";

describe("parsePageStyles", () => {
    it("returns defaults when raw is null", () => {
        const result = parsePageStyles(null);
        expect(result).toEqual(defaultPageStyles);
    });

    it("parses a fully specified valid config", () => {
        const input = {
            home: {
                background: {
                    backgroundType: "image",
                    backgroundImage: "https://example.com/bg.jpg",
                    backgroundColor: "",
                    gradientFrom: "",
                    gradientTo: "",
                },
                style: { ...defaultPageStyle, headingFont: "Merriweather", bodyFont: "DM Sans", h1Color: "#ff0000", h1ColorDark: "#ffffff" },
            },
            albums: { background: defaultPageBackground, style: defaultPageStyle },
            posts: { background: defaultPageBackground, style: defaultPageStyle },
            resume: { background: defaultPageBackground, style: defaultPageStyle },
        };
        const result = parsePageStyles(JSON.stringify(input));
        expect(result.home.background.backgroundType).toBe("image");
        expect(result.home.style.headingFont).toBe("Merriweather");
    });
});

describe("parseFrontPageConfig", () => {
    it("returns default sections when raw is null", () => {
        const result = parseFrontPageConfig(null);
        const defaults = createDefaultFrontPageConfig();
        expect(result.sections).toHaveLength(defaults.sections.length);
        expect(result.sectionOrder).toEqual(defaults.sectionOrder);
    });

    it("parses sections with templateId", () => {
        const config = createDefaultFrontPageConfig();
        const journey = config.sections.find((s) => s.label === "Journey");
        expect(journey?.templateId).toBe("text-block");
        const order = config.sectionOrder.filter((id) => id !== journey!.id);
        const result = parseFrontPageConfig(JSON.stringify({ sections: config.sections, sectionOrder: order }));
        expect(result.sectionOrder).not.toContain(journey!.id);
    });

    it("parses user text block sections", () => {
        const custom = createTextBlockSection("Side project");
        const config = createDefaultFrontPageConfig();
        const firstId = config.sectionOrder[0];
        const result = parseFrontPageConfig(
            JSON.stringify({
                sections: [...config.sections, custom],
                sectionOrder: [firstId, custom.id],
            })
        );
        expect(findSection(result, custom.id)?.templateId).toBe("text-block");
    });

    it("maps legacy type hero to banner template", () => {
        const result = parseFrontPageConfig(
            JSON.stringify({
                sections: [
                    {
                        id: "legacy-1",
                        type: "hero",
                        label: "Intro",
                        data: {
                            title: "Legacy Title",
                            subtitle: "Sub",
                            backgroundType: "gradient",
                            backgroundColor: "",
                            backgroundImage: "",
                            gradientFrom: "",
                            gradientTo: "",
                        },
                    },
                ],
                sectionOrder: ["legacy-1"],
            })
        );
        const section = findSection(result, "legacy-1");
        expect(section?.templateId).toBe("banner");
        if (section?.templateId === "banner") {
            expect(section.data.title).toBe("Legacy Title");
        }
    });

    it("returns defaults when JSON uses the old flat shape", () => {
        const legacy = { hero: { title: "Legacy Title" }, sectionOrder: ["hero"] };
        const result = parseFrontPageConfig(JSON.stringify(legacy));
        expect(result.sections.length).toBe(createDefaultFrontPageConfig().sections.length);
    });
});

describe("defaultFrontPage", () => {
    it("uses banner template for the top section, not a hero id", () => {
        const top = defaultFrontPage.sections[0];
        expect(top.templateId).toBe("banner");
        expect(top.label).toBe("Top banner");
    });

    it("does not ship an email address in the default contact section", () => {
        const json = JSON.stringify(defaultFrontPage);
        expect(json).not.toContain("mailto:");
        expect(json).not.toContain("@");
    });

    it("places the recent changes feed after the top banner", () => {
        expect(defaultFrontPage.sections[1]?.templateId).toBe("recent-changes");
        expect(defaultFrontPage.sectionOrder[1]).toBe(DEFAULT_RECENT_CHANGES_SECTION_ID);
    });
});

describe("parseFrontPageConfig recent changes", () => {
    it("injects the feed into a saved homepage that does not have it yet", () => {
        const config = createDefaultFrontPageConfig();
        const withoutFeed = {
            sections: config.sections.filter((section) => section.templateId !== "recent-changes"),
            sectionOrder: config.sectionOrder.filter((id) => id !== DEFAULT_RECENT_CHANGES_SECTION_ID),
        };
        const result = parseFrontPageConfig(JSON.stringify(withoutFeed));
        const feed = result.sections.find((section) => section.templateId === "recent-changes");
        expect(feed).toBeDefined();
        expect(result.sectionOrder[0]).toBe(withoutFeed.sectionOrder[0]);
        expect(result.sectionOrder[1]).toBe(feed!.id);
        if (feed?.templateId === "recent-changes") {
            expect(feed.data.heading).toBe("What's new");
            expect(feed.data.limit).toBe(6);
        }
    });

    it("keeps a hidden recent changes section off the page", () => {
        const config = createDefaultFrontPageConfig();
        const hiddenOrder = config.sectionOrder.filter((id) => id !== DEFAULT_RECENT_CHANGES_SECTION_ID);
        const result = parseFrontPageConfig(
            JSON.stringify({ sections: config.sections, sectionOrder: hiddenOrder })
        );
        expect(result.sections.some((section) => section.templateId === "recent-changes")).toBe(true);
        expect(result.sectionOrder).not.toContain(DEFAULT_RECENT_CHANGES_SECTION_ID);
    });

    it("keeps a deleted What's new section deleted after it has been initialized", () => {
        const config = createDefaultFrontPageConfig();
        const withoutFeed = {
            sections: config.sections.filter((section) => section.templateId !== "recent-changes"),
            sectionOrder: config.sectionOrder.filter((id) => id !== DEFAULT_RECENT_CHANGES_SECTION_ID),
            recentChangesInitialized: true,
        };
        const result = parseFrontPageConfig(JSON.stringify(withoutFeed));
        expect(result.sections.some((section) => section.templateId === "recent-changes")).toBe(false);
        expect(result.sectionOrder).not.toContain(DEFAULT_RECENT_CHANGES_SECTION_ID);
        expect(result.recentChangesInitialized).toBe(true);
    });

    it("preserves an explicitly empty section order", () => {
        const config = createDefaultFrontPageConfig();
        const result = parseFrontPageConfig(
            JSON.stringify({
                sections: config.sections,
                sectionOrder: [],
                recentChangesInitialized: true,
            })
        );
        expect(result.sectionOrder).toEqual([]);
        expect(result.sections.some((section) => section.templateId === "recent-changes")).toBe(true);
    });

    it("clamps the item limit and ignores invalid values", () => {
        const result = parseFrontPageConfig(
            JSON.stringify({
                sections: [
                    {
                        id: "feed",
                        templateId: "recent-changes",
                        label: "What's new",
                        data: { heading: "Latest", limit: 99 },
                    },
                ],
                sectionOrder: ["feed"],
            })
        );
        const feed = findSection(result, "feed");
        expect(feed?.templateId).toBe("recent-changes");
        if (feed?.templateId === "recent-changes") {
            expect(feed.data.heading).toBe("Latest");
            expect(feed.data.limit).toBe(20);
        }
    });

    it("renames the old default heading to What's new", () => {
        const result = parseFrontPageConfig(
            JSON.stringify({
                sections: [
                    {
                        id: "feed",
                        templateId: "recent-changes",
                        label: "Recent changes",
                        data: { heading: "Recent changes", limit: 6 },
                    },
                ],
                sectionOrder: ["feed"],
            })
        );
        const feed = findSection(result, "feed");
        expect(feed?.templateId).toBe("recent-changes");
        if (feed?.templateId === "recent-changes") {
            expect(feed.data.heading).toBe("What's new");
        }
    });
});

describe("parseFrontPageConfig contact privacy", () => {
    it("strips mailto links and addresses from a saved contact section", () => {
        const raw = JSON.stringify({
            sections: [
                {
                    id: "c",
                    templateId: "contact",
                    label: "Contact",
                    data: {
                        heading: "Write owner@example.com",
                        text: "reach me at owner@example.com please",
                        showSocials: true,
                        links: [
                            { icon: "Mail", label: "Email", url: "mailto:owner@example.com" },
                            { icon: "Github", label: "GitHub", url: "https://github.com/example" }
                        ]
                    }
                }
            ],
            sectionOrder: ["c"]
        });
        const json = JSON.stringify(parseFrontPageConfig(raw));
        expect(json).not.toContain("owner@example.com");
        expect(json).not.toContain("mailto:");
        expect(json).toContain("GitHub");
        expect(json).toContain("Write");
    });
});
