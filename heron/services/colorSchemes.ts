import { asc, eq } from "drizzle-orm";
import { revalidateTag, unstable_cache } from "next/cache";
import { getDb } from "@/lib/db";
import { colorSchemes } from "@/lib/db/schema";
import {
    COLOR_SCHEME_IDS,
    DEFAULT_COLOR_SCHEME_ID,
    getBuiltinColorScheme,
    isBuiltinColorSchemeId,
    listBuiltinColorSchemes,
    parseColorSchemeId,
    parseColorSchemeTokens,
    slugifyColorSchemeId,
    type ColorScheme,
    type ColorSchemeTokens,
} from "@/lib/colorSchemes";
import { getSetting, updateSetting } from "@/services/settings";
import { COLOR_SCHEME_SETTING } from "@/lib/colorSchemes";

type ColorSchemeRow = typeof colorSchemes.$inferSelect;

export const COLOR_SCHEMES_TAG = "color-schemes";

function invalidateColorSchemesCache() {
    try {
        // Match settings: expire immediately so the next public render reads
        // the edited palette instead of serving a stale Cache Components shell.
        revalidateTag(COLOR_SCHEMES_TAG, { expire: 0 });
    } catch (err) {
        console.error("Failed to revalidate color schemes cache:", err);
    }
}

function rowToScheme(row: ColorSchemeRow): ColorScheme | null {
    const tokens = parseColorSchemeTokens(row.tokens);
    if (!tokens) return null;
    return {
        id: row.id,
        label: row.label,
        description: row.description,
        tokens,
        builtin: Boolean(row.builtin),
    };
}

async function insertBuiltinSchemes(): Promise<boolean> {
    const db = getDb();
    const existing = await db.select({ id: colorSchemes.id }).from(colorSchemes);
    const existingIds = new Set(existing.map((row) => row.id));
    const missing = listBuiltinColorSchemes().filter((scheme) => !existingIds.has(scheme.id));
    if (missing.length === 0) return false;

    await db.insert(colorSchemes).values(
        missing.map((scheme) => ({
            id: scheme.id,
            label: scheme.label,
            description: scheme.description,
            tokens: scheme.tokens,
            builtin: true,
            sortOrder: COLOR_SCHEME_IDS.indexOf(scheme.id as (typeof COLOR_SCHEME_IDS)[number]),
        }))
    );
    return true;
}

async function readStoredColorSchemes(): Promise<ColorScheme[]> {
    const rows = await getDb()
        .select()
        .from(colorSchemes)
        .orderBy(asc(colorSchemes.sortOrder), asc(colorSchemes.label));
    return rows.map(rowToScheme).filter((scheme): scheme is ColorScheme => scheme !== null);
}

const getCachedStoredColorSchemes = unstable_cache(
    readStoredColorSchemes,
    ["color-schemes-list"],
    { tags: [COLOR_SCHEMES_TAG] }
);

export async function listStoredColorSchemes(): Promise<ColorScheme[]> {
    if (await insertBuiltinSchemes()) {
        invalidateColorSchemesCache();
    }
    return getCachedStoredColorSchemes();
}

export async function getStoredColorScheme(id: string): Promise<ColorScheme | null> {
    const schemes = await listStoredColorSchemes();
    return schemes.find((scheme) => scheme.id === id) ?? null;
}

export async function resolveActiveColorScheme(): Promise<ColorScheme> {
    const requested = parseColorSchemeId(await getSetting(COLOR_SCHEME_SETTING));
    return (
        (await getStoredColorScheme(requested)) ??
        (await getStoredColorScheme(DEFAULT_COLOR_SCHEME_ID)) ??
        getBuiltinColorScheme(DEFAULT_COLOR_SCHEME_ID)
    );
}

function nextCustomSortOrder(schemes: ColorScheme[]): number {
    return Math.max(COLOR_SCHEME_IDS.length, schemes.length) + 1;
}

async function uniqueSchemeId(label: string): Promise<string> {
    const base = slugifyColorSchemeId(label);
    const existing = new Set((await listStoredColorSchemes()).map((scheme) => scheme.id));
    if (!existing.has(base) && !isBuiltinColorSchemeId(base)) return base;
    for (let suffix = 2; suffix < 1000; suffix += 1) {
        const candidate = `${base}-${suffix}`.slice(0, 63);
        if (!existing.has(candidate)) return candidate;
    }
    return `${base}-${Date.now()}`.slice(0, 63);
}

export async function createCustomColorScheme(input: {
    label: string;
    sourceId?: string;
}): Promise<ColorScheme> {
    const label = input.label.trim();
    if (!label) {
        throw new Error("Scheme name is required");
    }
    const source =
        (input.sourceId ? await getStoredColorScheme(parseColorSchemeId(input.sourceId)) : null) ??
        (await getStoredColorScheme(DEFAULT_COLOR_SCHEME_ID)) ??
        getBuiltinColorScheme(DEFAULT_COLOR_SCHEME_ID);
    const schemes = await listStoredColorSchemes();
    const created: ColorScheme = {
        id: await uniqueSchemeId(label),
        label,
        description: `Custom scheme based on ${source.label}.`,
        tokens: { ...source.tokens },
        builtin: false,
    };
    await getDb().insert(colorSchemes).values({
        id: created.id,
        label: created.label,
        description: created.description,
        tokens: created.tokens,
        builtin: false,
        sortOrder: nextCustomSortOrder(schemes),
    });
    invalidateColorSchemesCache();
    return created;
}

export async function updateStoredColorScheme(
    id: string,
    input: { label?: string; description?: string; tokens?: unknown }
): Promise<ColorScheme> {
    const current = await getStoredColorScheme(id);
    if (!current) {
        throw new Error("Color scheme not found");
    }
    const label = input.label?.trim() || current.label;
    const description = input.description?.trim() ?? current.description;
    const tokens = input.tokens === undefined ? current.tokens : parseColorSchemeTokens(input.tokens);
    if (!tokens) {
        throw new Error("Every color must be a 6-digit hex value");
    }
    await getDb()
        .update(colorSchemes)
        .set({
            label,
            description,
            tokens,
            updatedAt: new Date().toISOString(),
        })
        .where(eq(colorSchemes.id, id));
    invalidateColorSchemesCache();
    return { ...current, label, description, tokens };
}

export async function resetBuiltinColorScheme(id: string): Promise<ColorScheme> {
    if (!isBuiltinColorSchemeId(id)) {
        throw new Error("Only the base templates can be reset");
    }
    const original = getBuiltinColorScheme(id);
    await insertBuiltinSchemes();
    await getDb()
        .update(colorSchemes)
        .set({
            label: original.label,
            description: original.description,
            tokens: original.tokens,
            builtin: true,
            updatedAt: new Date().toISOString(),
        })
        .where(eq(colorSchemes.id, id));
    invalidateColorSchemesCache();
    return original;
}

export async function deleteCustomColorScheme(id: string): Promise<void> {
    const current = await getStoredColorScheme(id);
    if (!current) {
        throw new Error("Color scheme not found");
    }
    if (current.builtin) {
        throw new Error("Base templates cannot be deleted");
    }
    await getDb().delete(colorSchemes).where(eq(colorSchemes.id, id));
    invalidateColorSchemesCache();
    const selected = parseColorSchemeId(await getSetting(COLOR_SCHEME_SETTING));
    if (selected === id) {
        await updateSetting(COLOR_SCHEME_SETTING, DEFAULT_COLOR_SCHEME_ID);
    }
}

export type { ColorSchemeTokens };
