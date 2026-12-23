import { Suspense } from "react";
import { connection } from "next/server";
import { getSetting } from "@/services/settings";
import { parseFrontPageConfig } from "@/lib/frontPageDefaults";
import FrontPageContent from "@/components/FrontPageContent";
import PageStyleProvider from "@/components/PageStyleProvider";
import {
  getCachedAlbumPreviewKeys,
  getCachedPublicAlbums,
  getCachedPublicPosts,
} from "@/services/public-content";
import { attachAlbumPreviewImages, buildRecentChangesFeed } from "@/lib/recent-changes";

export const metadata = { alternates: { canonical: "/" } };

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const raw = await getSetting("front_page");
  const config = parseFrontPageConfig(raw);
  const showRecentChanges = config.sectionOrder.some((id) => {
    const section = config.sections.find((entry) => entry.id === id);
    return section?.templateId === "recent-changes";
  });

  let recentItems: ReturnType<typeof buildRecentChangesFeed> = [];
  if (showRecentChanges) {
    const [posts, albums, previews] = await Promise.all([
      getCachedPublicPosts(),
      getCachedPublicAlbums(),
      getCachedAlbumPreviewKeys(),
    ]);
    recentItems = attachAlbumPreviewImages(buildRecentChangesFeed(posts, albums), previews);
  }

  return (
    <PageStyleProvider page="home">
      <FrontPageContent config={config} recentItems={recentItems} />
    </PageStyleProvider>
  );
}
