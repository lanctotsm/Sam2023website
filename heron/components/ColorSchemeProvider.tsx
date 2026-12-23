import { buildColorSchemeCss } from "@/lib/colorSchemes";
import { resolveActiveColorScheme } from "@/services/colorSchemes";

export default async function ColorSchemeProvider() {
    const scheme = await resolveActiveColorScheme();
    return (
        <style
            id="heron-color-scheme"
            dangerouslySetInnerHTML={{ __html: buildColorSchemeCss(scheme) }}
        />
    );
}

export async function getActiveColorSchemeId() {
    const scheme = await resolveActiveColorScheme();
    return scheme.id;
}
