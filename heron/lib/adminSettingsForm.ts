import { apiFetch } from "@/lib/api";
import {
    parseFrontPageConfig,
    parseNavStyles,
    parsePageStyles,
    type FrontPageSettings,
    type NavStyleConfig,
    type PageStyles,
} from "@/lib/frontPageDefaults";
import { parsePostsPageConfig, type PostsPageSettings } from "@/lib/postsPage";
import {
    COLOR_SCHEME_SETTING,
    parseColorSchemeId,
    type ColorSchemeId,
} from "@/lib/colorSchemes";

export type AdminSettingsForm = {
    siteTitle: string;
    siteName: string;
    siteDescription: string;
    footerText: string;
    aiAltTextEnabled: boolean;
    resumePublishEmail: boolean;
    publicViewCounts: boolean;
    config: FrontPageSettings | null;
    postsPageConfig: PostsPageSettings | null;
    pageStyles: PageStyles;
    navStyles: NavStyleConfig;
    colorScheme: ColorSchemeId;
};

export function readAdminSettingsForm(data: Record<string, string>): AdminSettingsForm {
    return {
        siteTitle: data.site_title ?? "",
        siteName: data.site_name ?? "",
        siteDescription: data.site_description ?? "",
        footerText: data.footer_text ?? "",
        aiAltTextEnabled: data.ai_alt_text_enabled === "true",
        resumePublishEmail: data.resume_publish_email === "true",
        publicViewCounts: data.public_view_counts === "true",
        config: data.front_page ? parseFrontPageConfig(data.front_page) : null,
        postsPageConfig: data.posts_page ? parsePostsPageConfig(data.posts_page) : null,
        pageStyles: parsePageStyles(data.page_styles ?? null),
        navStyles: parseNavStyles(data.nav_styles ?? null),
        colorScheme: parseColorSchemeId(data.color_scheme ?? null),
    };
}

type SavedStyles = {
    pageStyles: string;
    navStyles: string;
    colorScheme: ColorSchemeId;
};

export async function saveAdminSettings(input: {
    siteTitle: string;
    siteName: string;
    siteDescription: string;
    footerText: string;
    aiAltTextEnabled: boolean;
    resumePublishEmail: boolean;
    publicViewCounts: boolean;
    config: FrontPageSettings;
    postsPageConfig: PostsPageSettings;
    pageStyles: PageStyles;
    navStyles: NavStyleConfig;
    colorScheme: ColorSchemeId;
    savedStyles: SavedStyles;
    setPostsPageConfig: (value: PostsPageSettings) => void;
    showToast: (message: string, type: "success" | "error", durationMs?: number) => void;
    refresh: () => void;
    markSaved: (next: SavedStyles) => void;
}) {
    const newPageStylesJson = JSON.stringify(input.pageStyles);
    const newNavStylesJson = JSON.stringify(input.navStyles);
    const stylesChanged =
        newPageStylesJson !== input.savedStyles.pageStyles ||
        newNavStylesJson !== input.savedStyles.navStyles ||
        input.colorScheme !== input.savedStyles.colorScheme;
    const normalizedPostsPage = parsePostsPageConfig(JSON.stringify(input.postsPageConfig));

    await apiFetch("/settings", {
        method: "PUT",
        body: JSON.stringify({
            settings: {
                site_title: input.siteTitle,
                site_name: input.siteName,
                site_description: input.siteDescription,
                footer_text: input.footerText,
                ai_alt_text_enabled: input.aiAltTextEnabled ? "true" : "false",
                resume_publish_email: input.resumePublishEmail ? "true" : "false",
                public_view_counts: input.publicViewCounts ? "true" : "false",
                front_page: JSON.stringify(input.config),
                posts_page: JSON.stringify(normalizedPostsPage),
                page_styles: newPageStylesJson,
                nav_styles: newNavStylesJson,
                [COLOR_SCHEME_SETTING]: input.colorScheme,
            },
        }),
    });

    input.setPostsPageConfig(normalizedPostsPage);
    input.markSaved({
        pageStyles: newPageStylesJson,
        navStyles: newNavStylesJson,
        colorScheme: input.colorScheme,
    });

    const savedAt = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (!stylesChanged) {
        input.showToast(`Settings saved at ${savedAt}. The site has been updated.`, "success");
        return;
    }

    input.showToast(
        `Settings saved at ${savedAt}. The site has been updated — refreshing to show the new colors and font…`,
        "success",
        4000
    );
    setTimeout(() => {
        input.refresh();
    }, 600);
}
