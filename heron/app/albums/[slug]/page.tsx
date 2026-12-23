import Link from "next/link";
import { notFound } from "next/navigation";
import AlbumViewer from "@/components/AlbumViewer";
import ManageAlbumLink from "@/components/ManageAlbumLink";
import PublicViewCount from "@/components/PublicViewCount";
import { getCachedAlbumImages, getCachedPublicAlbum } from "@/services/public-content";
import { getPublicAlbumViews, getPublicImageViews } from "@/services/public-view-counts";
import { getSiteIdentity, publicPageMetadataForSite } from "@/lib/siteIdentity";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const album = await getCachedPublicAlbum(slug);
  if (!album) return {};
  const identity = await getSiteIdentity();
  return publicPageMetadataForSite({
    title: `${album.title} — ${identity.name}`,
    description: album.description || `A photo collection: ${album.title}.`,
    path: `/albums/${encodeURIComponent(slug)}`
  });
}

export default async function AlbumDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const album = await getCachedPublicAlbum(slug);
  if (!album) notFound();
  const images = await getCachedAlbumImages(album.id);

  return (
    <div className="grid gap-4">
      <Link
        href="/albums"
        className="tap-inline inline-flex items-center gap-1.5 self-start text-sm font-medium text-copper transition-colors hover:text-chestnut dark:text-caramel-light dark:hover:text-desert-tan"
      >
        ← Back to Albums
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="heading-rule text-chestnut dark:text-dark-text">{album.title}</h1>
          {album.description && (
            <p className="mt-3 text-chestnut-dark dark:text-dark-muted">{album.description}</p>
          )}
          <p className="mt-1 flex flex-wrap gap-1.5 text-sm text-olive dark:text-dark-muted">
            <span>
              {images.length} {images.length === 1 ? "photo" : "photos"}
            </span>
            <PublicViewCount views={getPublicAlbumViews(album.id)} />
          </p>
        </div>
        <ManageAlbumLink albumId={album.id} />
      </header>

      {images.length === 0 ? (
        <p className="rounded-xl border border-desert-tan-dark bg-surface p-4 text-olive shadow-[var(--shadow-card)] dark:border-dark-muted dark:bg-dark-surface dark:text-dark-muted">
          This album is empty.{" "}
          <ManageAlbumLink
            albumId={album.id}
            label="Add photos"
            className="font-medium text-chestnut hover:underline dark:text-caramel-light dark:hover:text-desert-tan"
          />
        </p>
      ) : (
        <AlbumViewer images={images} publicViews={getPublicImageViews(album.id)} />
      )}
    </div>
  );
}
