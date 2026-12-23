import { Suspense } from "react";
import { formatViews } from "@/lib/content-metrics";

type PublicViewCountProps = {
  /** Null while counts are private. */
  views: Promise<number | null>;
  className?: string;
};

async function ViewCount({ views, className }: PublicViewCountProps) {
  const count = await views;
  // The first visitor's own view is recorded after the page renders.
  if (!count) return null;
  return (
    <>
      <span aria-hidden>·</span>
      <span className={className}>{formatViews(count)}</span>
    </>
  );
}

/** A leading separator and the view count, or nothing while counts are private. */
export default function PublicViewCount(props: PublicViewCountProps) {
  return (
    <Suspense fallback={null}>
      <ViewCount {...props} />
    </Suspense>
  );
}
