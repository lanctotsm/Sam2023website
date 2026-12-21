const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/;

/**
 * Resolve the GTM container ID from HERON_SAM_PUBLIC_GTM_ID.
 * Unset, empty, or invalid values disable Tag Manager.
 */
export function resolveGtmId(
  raw: string | undefined = process.env.HERON_SAM_PUBLIC_GTM_ID
): string {
  if (raw === undefined) {
    return "";
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return "";
  }

  return GTM_ID_PATTERN.test(trimmed) ? trimmed : "";
}

export function isGoogleTagManagerEnabled(
  raw: string | undefined = process.env.HERON_SAM_PUBLIC_GTM_ID
): boolean {
  return resolveGtmId(raw) !== "";
}

export function googleTagManagerNoscriptSrc(gtmId: string): string {
  return `https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`;
}
