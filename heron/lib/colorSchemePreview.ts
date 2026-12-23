import { buildColorSchemeCss, type ColorScheme } from "@/lib/colorSchemes";

/** Apply a scheme immediately in the browser so the admin can preview it before save. */
export function applyColorSchemePreview(scheme: ColorScheme) {
    document.documentElement.dataset.colorScheme = scheme.id;
    const style = document.getElementById("heron-color-scheme");
    if (style) {
        style.textContent = buildColorSchemeCss(scheme);
    }
}
