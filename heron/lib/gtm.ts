/** Public Google Tag Manager container from the site install snippet. */
export const DEFAULT_GTM_ID = "GTM-W3F65BVG";

const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/;

/**
 * Resolve the GTM container ID.
 * Unset env uses the site default. Empty or invalid values disable Tag Manager.
 */
export function resolveGtmId(
  raw: string | undefined = process.env.NEXT_PUBLIC_GTM_ID
): string {
  if (raw === undefined) {
    return DEFAULT_GTM_ID;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return "";
  }

  return GTM_ID_PATTERN.test(trimmed) ? trimmed : "";
}

export function isGoogleTagManagerEnabled(
  raw: string | undefined = process.env.NEXT_PUBLIC_GTM_ID
): boolean {
  return resolveGtmId(raw) !== "";
}

export function googleTagManagerNoscriptSrc(gtmId: string): string {
  return `https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`;
}
