import { NextResponse } from "next/server";
import { errorResponse, getAuthUser } from "@/lib/api-utils";
import { COLOR_SCHEME_SETTING, parseColorSchemeId } from "@/lib/colorSchemes";
import { PUBLIC_VIEW_COUNTS_SETTING } from "@/lib/content-metrics";
import { parsePostsPageConfig } from "@/lib/postsPage";
import { RESUME_PUBLISH_EMAIL_SETTING, resumeEmailIsPublic } from "@/lib/resume/publish-email";
import { getSetting, getSettings, updateSetting, updateSettings } from "@/services/settings";

function normalizeSettingValue(key: string, value: string): string {
    if (key === "posts_page") {
        return JSON.stringify(parsePostsPageConfig(value));
    }
    if (key === COLOR_SCHEME_SETTING) {
        return parseColorSchemeId(value);
    }
    return value;
}

// Settings change immediately after a save (see services/settings.ts), and the
// admin Settings page relies on GET here always reflecting the latest values —
// never a browser/CDN-cached response from an earlier visit.
// Cache-Control: no-store keeps this response out of a browser or CDN cache.

function jsonNoStore(body: unknown, status = 200) {
    return NextResponse.json(body, {
        status,
        headers: { "Cache-Control": "no-store" },
    });
}

const ALLOWED_SETTING_KEYS = new Set([
    "site_title",
    "site_name",
    "site_description",
    "footer_text",
    "front_page",
    "posts_page",
    "page_styles",
    "nav_styles",
    COLOR_SCHEME_SETTING,
    "ai_alt_text_enabled",
    "resume_publish_email",
    PUBLIC_VIEW_COUNTS_SETTING,
]);

const MAX_VALUE_LENGTH = 100_000; // 100 KB

export async function GET(request: Request) {
    const user = await getAuthUser();
    if (!user) {
        return errorResponse("unauthorized", 401);
    }

    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key");
    const keys = searchParams.get("keys");

    if (key) {
        const value = await getSetting(key);
        return jsonNoStore({ key, value });
    }

    if (keys) {
        const keyList = keys.split(",").map((k) => k.trim()).filter(Boolean);
        const result = await getSettings(keyList);
        return jsonNoStore(result);
    }

    return errorResponse("key or keys query parameter required", 400);
}

function isSingleSettingPayload(payload: { key?: unknown; value?: unknown }): payload is { key: string; value: string } {
    return typeof payload.key === "string" && payload.key.length > 0 && typeof payload.value === "string";
}

function isBatchSettingsPayload(payload: { settings?: unknown }): payload is { settings: Record<string, string> } {
    return payload.settings !== null && typeof payload.settings === "object" && !Array.isArray(payload.settings);
}

function unknownOrOversizedKey(key: string, value: string, oversizedMessage: string): string | null {
    if (!ALLOWED_SETTING_KEYS.has(key)) {
        return `unknown setting key: ${key}`;
    }
    if (value.length > MAX_VALUE_LENGTH) {
        return oversizedMessage;
    }
    return null;
}

async function updateSingleSetting(key: string, value: string) {
    const invalid = unknownOrOversizedKey(key, value, "value too large");
    if (invalid) {
        return errorResponse(invalid, 400);
    }
    const previousPublish =
        key === RESUME_PUBLISH_EMAIL_SETTING ? await getSetting(RESUME_PUBLISH_EMAIL_SETTING) : null;
    const nextValue = normalizeSettingValue(key, value);
    await updateSetting(key, nextValue);
    if (key === RESUME_PUBLISH_EMAIL_SETTING) {
        await refreshResumePdf(previousPublish, nextValue);
    }
    return NextResponse.json({ ok: true });
}

async function updateBatchSettings(entries: Record<string, string>) {
    const normalized: Record<string, string> = {};
    for (const [key, value] of Object.entries(entries)) {
        if (typeof value !== "string") {
            return errorResponse(`invalid or too-large value for key: ${key}`, 400);
        }
        const invalid = unknownOrOversizedKey(key, value, `invalid or too-large value for key: ${key}`);
        if (invalid) {
            return errorResponse(invalid, 400);
        }
        normalized[key] = normalizeSettingValue(key, value);
    }
    const nextPublish = normalized[RESUME_PUBLISH_EMAIL_SETTING];
    const previousPublish =
        nextPublish === undefined ? null : await getSetting(RESUME_PUBLISH_EMAIL_SETTING);
    await updateSettings(normalized);
    if (nextPublish !== undefined) {
        await refreshResumePdf(previousPublish, nextPublish);
    }
    return NextResponse.json({ ok: true });
}

export async function PUT(request: Request) {
    const user = await getAuthUser();
    if (!user) {
        return errorResponse("unauthorized", 401);
    }

    const payload = await request.json();

    // Single key update: { key: "...", value: "..." }
    if (isSingleSettingPayload(payload)) {
        return updateSingleSetting(payload.key, payload.value);
    }

    // Batch update: { settings: { key1: "val1", key2: "val2" } }
    if (isBatchSettingsPayload(payload)) {
        return updateBatchSettings(payload.settings);
    }

    return errorResponse("invalid payload", 400);
}

/** Rebuilds the public PDF only when the email visibility actually changes. */
async function refreshResumePdf(previous: string | null, next: string): Promise<void> {
    if (resumeEmailIsPublic(previous) === resumeEmailIsPublic(next)) return;
    try {
        const { getResume } = await import("@/services/resume");
        const { renderAndPublishResumePdf } = await import("@/services/resumePdf");
        await renderAndPublishResumePdf(await getResume());
    } catch {
        console.error("Resume PDF could not be refreshed after the email setting changed.");
    }
}
