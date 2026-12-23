import { getSetting } from "@/services/settings";
import {
    COLOR_SCHEME_SETTING,
    buildColorSchemeCss,
    parseColorSchemeId,
} from "@/lib/colorSchemes";

export default async function ColorSchemeProvider() {
    const schemeId = parseColorSchemeId(await getSetting(COLOR_SCHEME_SETTING));
    return (
        <style
            id="heron-color-scheme"
            dangerouslySetInnerHTML={{ __html: buildColorSchemeCss(schemeId) }}
        />
    );
}

export async function getActiveColorSchemeId() {
    return parseColorSchemeId(await getSetting(COLOR_SCHEME_SETTING));
}
