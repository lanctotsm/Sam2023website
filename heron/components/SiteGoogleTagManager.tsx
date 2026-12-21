import { GoogleTagManager } from "@next/third-parties/google";
import { googleTagManagerNoscriptSrc, resolveGtmId } from "@/lib/gtm";

export function SiteGoogleTagManager() {
  const gtmId = resolveGtmId();
  if (!gtmId) {
    return null;
  }

  return <GoogleTagManager gtmId={gtmId} />;
}

export function SiteGoogleTagManagerNoscript() {
  const gtmId = resolveGtmId();
  if (!gtmId) {
    return null;
  }

  return (
    <noscript>
      <iframe
        src={googleTagManagerNoscriptSrc(gtmId)}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
        title="Google Tag Manager"
      />
    </noscript>
  );
}
