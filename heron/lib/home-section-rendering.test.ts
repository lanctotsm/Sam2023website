import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { icons } from "lucide-react";
import { describe, expect, it } from "vitest";
import FrontPageContent from "@/components/FrontPageContent";
import LucideIcon from "@/components/LucideIcon";
import { legacyIconAliases } from "@/lib/icon-aliases";
import { parseFrontPageConfig, type FrontPageSettings } from "@/lib/frontPage";

function render(config: FrontPageSettings) {
    return renderToStaticMarkup(createElement(FrontPageContent, { config }));
}

describe("public home section rendering", () => {
    it("renders the default sections and icons without an editor UI", () => {
        const html = render(parseFrontPageConfig(null));
        expect(html).toContain("Samuel Lanctot");
        expect(html).toContain("What&#x27;s new");
        expect(html).toContain("About Me");
        expect(html).toContain("What I Do");
        expect(html).toContain("Beyond the Screen");
        expect(html).toContain("Connect");
        expect(html).toContain("Send message");
        expect(html).toContain("<svg");
        expect(html).not.toContain("Pick icon");
        expect(html).not.toContain("mailto:");
        expect(html).not.toContain("@");
    });

    it("renders recent posts and albums without a date cutoff", () => {
        const html = renderToStaticMarkup(
            createElement(FrontPageContent, {
                config: {
                    sections: [
                        {
                            id: "feed",
                            templateId: "recent-changes",
                            label: "Recent changes",
                            data: { heading: "What's new", limit: 2 },
                        },
                    ],
                    sectionOrder: ["feed"],
                },
                recentItems: [
                    {
                        kind: "album",
                        id: 11,
                        title: "New album",
                        href: "/albums/new-album",
                        summary: "Just added",
                        date: "2026-12-21T00:00:00.000Z",
                        coverImageS3Key: "cover.jpg",
                        previewImageS3Keys: ["cover.jpg", "second.jpg", "third.jpg"],
                        photoCount: 3,
                    },
                    {
                        kind: "post",
                        id: 2,
                        title: "Recent post",
                        href: "/posts/recent-post",
                        summary: "Went live this week",
                        date: "2026-12-20T00:00:00.000Z",
                        coverImageS3Key: null,
                        previewImageS3Keys: [],
                        photoCount: null,
                    },
                    {
                        kind: "post",
                        id: 1,
                        title: "Old post",
                        href: "/posts/old-post",
                        summary: "From years ago",
                        date: "2019-04-01T00:00:00.000Z",
                        coverImageS3Key: null,
                        previewImageS3Keys: [],
                        photoCount: null,
                    },
                ],
            })
        );
        expect(html).toContain("What&#x27;s new");
        expect(html).toContain("New album");
        expect(html).toContain("Recent post");
        expect(html).toContain("/albums/new-album");
        expect(html).toContain("/posts/recent-post");
        expect(html).toContain("cover.jpg");
        expect(html).toContain("second.jpg");
        expect(html).toContain("third.jpg");
        expect(html).toContain("3 photos");
        expect(html).not.toContain("Old post");
        expect(html).toContain("Album");
        expect(html).toContain("Post");
    });

    it("renders a contact form and drops saved email addresses", () => {
        const html = render({
            sections: [
                {
                    id: "contact",
                    templateId: "contact",
                    label: "Contact",
                    data: {
                        heading: "Write owner@example.com",
                        text: "Reach owner@example.com any time.",
                        showSocials: true,
                        links: [
                            { icon: "Mail", label: "Email", url: "mailto:owner@example.com" },
                            { icon: "Github", label: "GitHub", url: "https://github.com/example" }
                        ]
                    }
                }
            ],
            sectionOrder: ["contact"]
        });
        expect(html).toContain('id="contact"');
        expect(html).toContain("Send message");
        expect(html).toContain("https://github.com/example");
        expect(html).not.toContain("owner@example.com");
        expect(html).not.toContain("mailto:");
    });

    it("preserves configured order, content, and arbitrary icon choices", () => {
        const html = render({
            sections: [
                { id: "text", templateId: "text-block", label: "Text", data: { heading: "Second section", paragraphs: ["Saved paragraph"] } },
                { id: "tags", templateId: "tag-list", label: "Tags", data: { heading: "First section", items: [{ icon: "Origami", label: "Paper folding" }] } }
            ],
            sectionOrder: ["tags", "missing-id", "text"]
        });
        expect(html.indexOf("First section")).toBeLessThan(html.indexOf("Second section"));
        expect(html).toContain("Saved paragraph");
        expect(html).toContain("Paper folding");
        expect(html).toContain("lucide-origami");
        expect(html).not.toContain("Unknown icon");
    });

    it.each(["Camera", "TrainTrack", "FingerprintPattern", "Origami"])("keeps supported icon %s instead of a fixed subset", (name) => {
        const html = renderToStaticMarkup(createElement(LucideIcon, { name, size: 36 }));
        expect(html).toContain("<svg");
        expect(html).toContain('width="36"');
        expect(html).not.toContain("Unknown icon");
    });

    it("retains the existing placeholder for truly unknown icons", () => {
        const html = renderToStaticMarkup(createElement(LucideIcon, { name: "NotAnInstalledIcon", size: 20 }));
        expect(html).toContain("Unknown icon: NotAnInstalledIcon");
        expect(html).not.toContain("<svg");
    });

    it("renders the default home page without any unknown icon placeholder", () => {
        const html = render(parseFrontPageConfig(null));
        expect(html).not.toContain("Unknown icon");
    });

    it.each(["Github", "GitHub"])("renders the inline GitHub mark for saved name %s", (name) => {
        const html = renderToStaticMarkup(createElement(LucideIcon, { name, size: 28 }));
        expect(html).toContain("<svg");
        expect(html).toContain('width="28"');
        expect(html).toContain('height="28"');
        expect(html).not.toContain("Unknown icon");
    });

    it("renders a replacement icon for the legacy Music name", () => {
        const html = renderToStaticMarkup(createElement(LucideIcon, { name: "Music", size: 24 }));
        expect(html).toContain("<svg");
        expect(html).not.toContain("Unknown icon");
    });

    it("only maps aliases to icons that exist in the installed lucide-react", () => {
        for (const [legacyName, target] of Object.entries(legacyIconAliases)) {
            expect(target, `alias ${legacyName}`).toBeTypeOf("string");
            expect(target in icons, `alias ${legacyName} -> ${target}`).toBe(true);
        }
    });
});
