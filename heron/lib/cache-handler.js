const { NEXT_CACHE_TAGS_HEADER } = require("next/dist/lib/constants");
const { default: FileSystemCache } = require("next/dist/server/lib/incremental-cache/file-system-cache");

const SETTINGS_TAG = "settings";

// `next build` runs several processes that share entries, so all are trusted there.
const isBuild = process.env.NEXT_PHASE === "phase-production-build";
const startedAt = Math.floor(performance.timeOrigin + performance.now());

function hasSettingsTag(entry, ctx) {
  const header = entry.value?.headers?.[NEXT_CACHE_TAGS_HEADER];
  const tags = typeof header === "string" ? header.split(",") : (ctx.tags ?? []);
  return tags.includes(SETTINGS_TAG);
}

/**
 * Next's default cache, minus settings saved to disk by an earlier process.
 *
 * Next writes cached settings, and pages that contain them, to disk but records
 * tag invalidations only in memory. After a restart it would serve values that
 * were already replaced, and after a deploy the values from the build machine,
 * which has no production database. Such entries are read again once per start.
 */
class RestartSafeCacheHandler extends FileSystemCache {
  async get(key, ctx) {
    const entry = await super.get(key, ctx);
    if (!entry || isBuild || !hasSettingsTag(entry, ctx)) {
      return entry;
    }
    return entry.lastModified < startedAt ? null : entry;
  }
}

module.exports = RestartSafeCacheHandler;
