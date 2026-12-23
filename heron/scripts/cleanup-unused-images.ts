/**
 * Preview image records that are not on an album or a post (dry-run default):
 *   npm run cleanup:unused-images
 * Delete reviewed candidates and their objects:
 *   npm run cleanup:unused-images -- --apply
 * Requires CMS_DB_PATH. --apply also needs the matching S3 configuration.
 * CLEANUP_UNUSED_STALE_HOURS defaults to 24; smaller values are rejected.
 *
 * An image is kept when it is linked from album_images or post_inline_images,
 * when one of its object keys appears in post text, album text, or settings,
 * or when it is newer than the grace period or has an unreadable timestamp.
 */
import { deleteObjects } from "../lib/s3";
import { cleanupUnusedImages, unusedImageCleanupOptions } from "../lib/unused-image-cleanup";

async function main() {
  const options = unusedImageCleanupOptions(process.argv.slice(2), process.env);
  if (options.apply && !process.env.S3_BUCKET?.trim()) throw new Error("S3_BUCKET is required.");
  console.log(`Inspecting database ${options.dbPath}`);
  await cleanupUnusedImages(options, { deleteObjects });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
