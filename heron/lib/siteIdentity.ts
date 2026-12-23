import type { Metadata } from "next";
import { getSettings } from "@/services/settings";
import {
  publicPageMetadata,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "@/lib/site-metadata";

export type SiteIdentity = {
  name: string;
  title: string;
  description: string;
};

export async function getSiteIdentity(): Promise<SiteIdentity> {
  const settings = await getSettings(["site_title", "site_name", "site_description"]);
  const name = settings.site_name?.trim() || SITE_NAME;
  const title = settings.site_title?.trim() || process.env.SITE_TITLE?.trim() || name;
  const description = settings.site_description?.trim() || SITE_DESCRIPTION;
  return { name, title, description };
}

export async function publicPageMetadataForSite(
  opts: Parameters<typeof publicPageMetadata>[0]
): Promise<Metadata> {
  const identity = await getSiteIdentity();
  return publicPageMetadata({
    ...opts,
    siteName: opts.siteName ?? identity.name,
    socialAlt: opts.socialAlt ?? identity.title,
  });
}
