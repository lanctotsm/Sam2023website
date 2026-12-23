import { buildColorSchemeCss, type ColorSchemeId } from "@/lib/colorSchemes";

/** Apply a scheme immediately in the browser so the admin can preview it before save. */
export function applyColorSchemePreview(id: ColorSchemeId) {
    document.documentElement.dataset.colorScheme = id;
    const style = document.getElementById("heron-color-scheme");
    if (style) {
        style.textContent = buildColorSchemeCss(id);
    }
}
