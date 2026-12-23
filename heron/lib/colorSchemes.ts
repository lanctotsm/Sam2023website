export const COLOR_SCHEME_SETTING = "color_scheme";

export const COLOR_SCHEME_IDS = [
    "desert",
    "ink",
    "forest",
    "ocean",
    "rose",
    "slate",
] as const;

export type BuiltinColorSchemeId = (typeof COLOR_SCHEME_IDS)[number];
export type ColorSchemeId = string;

export const DEFAULT_COLOR_SCHEME_ID: BuiltinColorSchemeId = "desert";

const SCHEME_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export type ColorSchemeTokens = {
    chestnut: string;
    chestnutDark: string;
    chestnutLight: string;
    olive: string;
    oliveDark: string;
    oliveLight: string;
    desertTan: string;
    desertTanLight: string;
    desertTanDark: string;
    caramel: string;
    caramelLight: string;
    copper: string;
    copperLight: string;
    canvas: string;
    surface: string;
    surfaceHover: string;
    hairline: string;
    darkCanvas: string;
    darkBg: string;
    darkSurface: string;
    darkSurfaceHover: string;
    darkHairline: string;
    darkText: string;
    darkMuted: string;
};

export type ColorScheme = {
    id: ColorSchemeId;
    label: string;
    description: string;
    tokens: ColorSchemeTokens;
    builtin: boolean;
};

export const COLOR_SCHEME_TOKEN_FIELDS: { key: keyof ColorSchemeTokens; label: string; group: "light" | "dark" }[] = [
    { key: "chestnut", label: "Primary", group: "light" },
    { key: "chestnutDark", label: "Primary dark", group: "light" },
    { key: "chestnutLight", label: "Primary light", group: "light" },
    { key: "olive", label: "Secondary", group: "light" },
    { key: "oliveDark", label: "Secondary dark", group: "light" },
    { key: "oliveLight", label: "Secondary light", group: "light" },
    { key: "desertTan", label: "Accent wash", group: "light" },
    { key: "desertTanLight", label: "Accent wash light", group: "light" },
    { key: "desertTanDark", label: "Accent wash dark", group: "light" },
    { key: "caramel", label: "Highlight", group: "light" },
    { key: "caramelLight", label: "Highlight light", group: "light" },
    { key: "copper", label: "Link", group: "light" },
    { key: "copperLight", label: "Link light", group: "light" },
    { key: "canvas", label: "Page background", group: "light" },
    { key: "surface", label: "Card surface", group: "light" },
    { key: "surfaceHover", label: "Card hover", group: "light" },
    { key: "hairline", label: "Border", group: "light" },
    { key: "darkCanvas", label: "Page background", group: "dark" },
    { key: "darkBg", label: "Dark background", group: "dark" },
    { key: "darkSurface", label: "Card surface", group: "dark" },
    { key: "darkSurfaceHover", label: "Card hover", group: "dark" },
    { key: "darkHairline", label: "Border", group: "dark" },
    { key: "darkText", label: "Text", group: "dark" },
    { key: "darkMuted", label: "Muted text", group: "dark" },
];

export const COLOR_SCHEMES: Record<BuiltinColorSchemeId, ColorScheme> = {
    desert: {
        id: "desert",
        label: "Desert",
        description: "Warm chestnut, tan, and caramel.",
        builtin: true,
        tokens: {
            chestnut: "#480903",
            chestnutDark: "#2a0502",
            chestnutLight: "#5c1008",
            olive: "#7d6820",
            oliveDark: "#5c4d17",
            oliveLight: "#b8a040",
            desertTan: "#e5d1a4",
            desertTanLight: "#f0e4c8",
            desertTanDark: "#d9c69a",
            caramel: "#ce793a",
            caramelLight: "#e8a060",
            copper: "#b64b12",
            copperLight: "#d4611f",
            canvas: "#f7f0e4",
            surface: "#fbf6ec",
            surfaceHover: "#f3ebdc",
            hairline: "#e3d6bd",
            darkCanvas: "#171513",
            darkBg: "#1a1a1a",
            darkSurface: "#232120",
            darkSurfaceHover: "#2c2927",
            darkHairline: "#3a3532",
            darkText: "#ece2c8",
            darkMuted: "#a89a70",
        },
    },
    ink: {
        id: "ink",
        label: "Ink",
        description: "Charcoal type on warm paper.",
        builtin: true,
        tokens: {
            chestnut: "#1c1917",
            chestnutDark: "#0c0a09",
            chestnutLight: "#292524",
            olive: "#57534e",
            oliveDark: "#44403c",
            oliveLight: "#a8a29e",
            desertTan: "#e7e5e4",
            desertTanLight: "#f5f5f4",
            desertTanDark: "#d6d3d1",
            caramel: "#b45309",
            caramelLight: "#d97706",
            copper: "#9a3412",
            copperLight: "#c2410c",
            canvas: "#fafaf9",
            surface: "#ffffff",
            surfaceHover: "#f5f5f4",
            hairline: "#e7e5e4",
            darkCanvas: "#0c0a09",
            darkBg: "#1c1917",
            darkSurface: "#292524",
            darkSurfaceHover: "#44403c",
            darkHairline: "#57534e",
            darkText: "#f5f5f4",
            darkMuted: "#a8a29e",
        },
    },
    forest: {
        id: "forest",
        label: "Forest",
        description: "Deep green with sage surfaces.",
        builtin: true,
        tokens: {
            chestnut: "#14532d",
            chestnutDark: "#052e16",
            chestnutLight: "#166534",
            olive: "#3f6212",
            oliveDark: "#365314",
            oliveLight: "#65a30d",
            desertTan: "#dce8d4",
            desertTanLight: "#eef5ea",
            desertTanDark: "#c5d6bc",
            caramel: "#ca8a04",
            caramelLight: "#eab308",
            copper: "#15803d",
            copperLight: "#16a34a",
            canvas: "#f4f7f2",
            surface: "#fbfdf9",
            surfaceHover: "#eaf0e6",
            hairline: "#d5e0d0",
            darkCanvas: "#0f1410",
            darkBg: "#141a16",
            darkSurface: "#1c2420",
            darkSurfaceHover: "#27302b",
            darkHairline: "#3d4a42",
            darkText: "#e4efe6",
            darkMuted: "#9aaf9e",
        },
    },
    ocean: {
        id: "ocean",
        label: "Ocean",
        description: "Navy and sky blue.",
        builtin: true,
        tokens: {
            chestnut: "#0c4a6e",
            chestnutDark: "#082f49",
            chestnutLight: "#075985",
            olive: "#0e7490",
            oliveDark: "#155e75",
            oliveLight: "#22d3ee",
            desertTan: "#dbeafe",
            desertTanLight: "#eff6ff",
            desertTanDark: "#93c5fd",
            caramel: "#0284c7",
            caramelLight: "#38bdf8",
            copper: "#0369a1",
            copperLight: "#0ea5e9",
            canvas: "#f0f9ff",
            surface: "#f8fcff",
            surfaceHover: "#e0f2fe",
            hairline: "#bae6fd",
            darkCanvas: "#0b1220",
            darkBg: "#111827",
            darkSurface: "#1e293b",
            darkSurfaceHover: "#334155",
            darkHairline: "#475569",
            darkText: "#e0f2fe",
            darkMuted: "#94a3b8",
        },
    },
    rose: {
        id: "rose",
        label: "Rose",
        description: "Burgundy with blush paper.",
        builtin: true,
        tokens: {
            chestnut: "#9f1239",
            chestnutDark: "#4c0519",
            chestnutLight: "#be123c",
            olive: "#a16207",
            oliveDark: "#854d0e",
            oliveLight: "#ca8a04",
            desertTan: "#fecdd3",
            desertTanLight: "#ffe4e6",
            desertTanDark: "#fda4af",
            caramel: "#e11d48",
            caramelLight: "#fb7185",
            copper: "#be123c",
            copperLight: "#e11d48",
            canvas: "#fff1f2",
            surface: "#fff7f8",
            surfaceHover: "#ffe4e6",
            hairline: "#fecdd3",
            darkCanvas: "#1a1014",
            darkBg: "#1f1418",
            darkSurface: "#2a1c22",
            darkSurfaceHover: "#3b2730",
            darkHairline: "#5b3a46",
            darkText: "#ffe4e6",
            darkMuted: "#d4a5b0",
        },
    },
    slate: {
        id: "slate",
        label: "Slate",
        description: "Cool gray with a blue accent.",
        builtin: true,
        tokens: {
            chestnut: "#1e293b",
            chestnutDark: "#0f172a",
            chestnutLight: "#334155",
            olive: "#475569",
            oliveDark: "#334155",
            oliveLight: "#64748b",
            desertTan: "#e2e8f0",
            desertTanLight: "#f1f5f9",
            desertTanDark: "#cbd5e1",
            caramel: "#2563eb",
            caramelLight: "#60a5fa",
            copper: "#1d4ed8",
            copperLight: "#3b82f6",
            canvas: "#f8fafc",
            surface: "#ffffff",
            surfaceHover: "#f1f5f9",
            hairline: "#e2e8f0",
            darkCanvas: "#0f172a",
            darkBg: "#111827",
            darkSurface: "#1e293b",
            darkSurfaceHover: "#334155",
            darkHairline: "#475569",
            darkText: "#e2e8f0",
            darkMuted: "#94a3b8",
        },
    },
};

export function isBuiltinColorSchemeId(value: string): value is BuiltinColorSchemeId {
    return (COLOR_SCHEME_IDS as readonly string[]).includes(value);
}

export function isColorSchemeId(value: string): boolean {
    return SCHEME_ID.test(value);
}

export function parseColorSchemeId(raw: string | null | undefined): ColorSchemeId {
    const value = raw?.trim().toLowerCase() ?? "";
    return isColorSchemeId(value) ? value : DEFAULT_COLOR_SCHEME_ID;
}

export function getBuiltinColorScheme(id: BuiltinColorSchemeId): ColorScheme {
    return COLOR_SCHEMES[id];
}

export function getColorScheme(id: ColorSchemeId): ColorScheme {
    return isBuiltinColorSchemeId(id) ? COLOR_SCHEMES[id] : COLOR_SCHEMES[DEFAULT_COLOR_SCHEME_ID];
}

export function slugifyColorSchemeId(label: string): string {
    const slug = label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48);
    return slug || "custom";
}

export function parseColorSchemeTokens(raw: unknown): ColorSchemeTokens | null {
    if (!raw || typeof raw !== "object") return null;
    const source = raw as Record<string, unknown>;
    const tokens = {} as ColorSchemeTokens;
    for (const field of COLOR_SCHEME_TOKEN_FIELDS) {
        const value = source[field.key];
        if (typeof value !== "string" || !HEX_COLOR.test(value.trim())) {
            return null;
        }
        tokens[field.key] = value.trim().toLowerCase();
    }
    return tokens;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    if (!HEX_COLOR.test(hex)) return null;
    return {
        r: Number.parseInt(hex.slice(1, 3), 16),
        g: Number.parseInt(hex.slice(3, 5), 16),
        b: Number.parseInt(hex.slice(5, 7), 16),
    };
}

function shadowFromHex(hex: string): { card: string; hover: string } {
    const rgb = hexToRgb(hex);
    if (!rgb) {
        return {
            card: "0 1px 2px rgba(0, 0, 0, 0.04), 0 4px 16px rgba(0, 0, 0, 0.06)",
            hover: "0 2px 4px rgba(0, 0, 0, 0.06), 0 12px 32px rgba(0, 0, 0, 0.12)",
        };
    }
    const { r, g, b } = rgb;
    return {
        card: `0 1px 2px rgba(${r}, ${g}, ${b}, 0.04), 0 4px 16px rgba(${r}, ${g}, ${b}, 0.06)`,
        hover: `0 2px 4px rgba(${r}, ${g}, ${b}, 0.06), 0 12px 32px rgba(${r}, ${g}, ${b}, 0.12)`,
    };
}

function tokenDeclarations(tokens: ColorSchemeTokens): string {
    const shadow = shadowFromHex(tokens.chestnut);
    return [
        `--color-chestnut: ${tokens.chestnut};`,
        `--color-chestnut-dark: ${tokens.chestnutDark};`,
        `--color-chestnut-light: ${tokens.chestnutLight};`,
        `--color-olive: ${tokens.olive};`,
        `--color-olive-dark: ${tokens.oliveDark};`,
        `--color-olive-light: ${tokens.oliveLight};`,
        `--color-desert-tan: ${tokens.desertTan};`,
        `--color-desert-tan-light: ${tokens.desertTanLight};`,
        `--color-desert-tan-dark: ${tokens.desertTanDark};`,
        `--color-caramel: ${tokens.caramel};`,
        `--color-caramel-light: ${tokens.caramelLight};`,
        `--color-copper: ${tokens.copper};`,
        `--color-copper-light: ${tokens.copperLight};`,
        `--color-canvas: ${tokens.canvas};`,
        `--color-surface: ${tokens.surface};`,
        `--color-surface-hover: ${tokens.surfaceHover};`,
        `--color-hairline: ${tokens.hairline};`,
        `--color-dark-canvas: ${tokens.darkCanvas};`,
        `--color-dark-bg: ${tokens.darkBg};`,
        `--color-dark-surface: ${tokens.darkSurface};`,
        `--color-dark-surface-hover: ${tokens.darkSurfaceHover};`,
        `--color-dark-hairline: ${tokens.darkHairline};`,
        `--color-dark-text: ${tokens.darkText};`,
        `--color-dark-muted: ${tokens.darkMuted};`,
        `--shadow-card: ${shadow.card};`,
        `--shadow-card-hover: ${shadow.hover};`,
    ].join(" ");
}

/** CSS that remaps the compiled theme tokens for a scheme. */
export function buildColorSchemeCss(scheme: Pick<ColorScheme, "id" | "tokens">): string {
    return `html:root[data-color-scheme="${scheme.id}"] { ${tokenDeclarations(scheme.tokens)} }`;
}

export function listBuiltinColorSchemes(): ColorScheme[] {
    return COLOR_SCHEME_IDS.map((id) => COLOR_SCHEMES[id]);
}
