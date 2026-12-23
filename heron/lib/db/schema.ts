import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    googleId: text("google_id").notNull(),
    email: text("email").notNull(),
    role: text("role").notNull().default("admin"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => ({
    googleIdIdx: uniqueIndex("idx_users_google_id").on(table.googleId),
    emailIdx: uniqueIndex("idx_users_email").on(table.email)
  })
);

export const posts = sqliteTable(
  "posts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    summary: text("summary"),
    markdown: text("markdown").notNull(),
    status: text("status").notNull().default("draft"),
    publishedAt: text("published_at"),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, string>>(),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => ({
    slugIdx: uniqueIndex("idx_posts_slug").on(table.slug),
    createdByIdx: index("idx_posts_created_by").on(table.createdBy)
  })
);

export const albums = sqliteTable(
  "albums",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => ({
    slugIdx: uniqueIndex("idx_albums_slug").on(table.slug),
    createdByIdx: index("idx_albums_created_by").on(table.createdBy)
  })
);

export const images = sqliteTable(
  "images",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    s3Key: text("s3_key").notNull(),
    s3KeyThumb: text("s3_key_thumb"),
    s3KeyLarge: text("s3_key_large"),
    s3KeyOriginal: text("s3_key_original"),
    width: integer("width"),
    height: integer("height"),
    name: text("name"),
    caption: text("caption"),
    altText: text("alt_text"),
    description: text("description"),
    tags: text("tags"),
    lqip: text("lqip"),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => ({
    s3KeyIdx: uniqueIndex("idx_images_s3_key").on(table.s3Key),
    createdByIdx: index("idx_images_created_by").on(table.createdBy)
  })
);

export const albumImages = sqliteTable(
  "album_images",
  {
    albumId: integer("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    imageId: integer("image_id")
      .notNull()
      .references(() => images.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0)
  },
  (table) => ({
    pk: primaryKey({ columns: [table.albumId, table.imageId] })
  })
);

export const postInlineImages = sqliteTable(
  "post_inline_images",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    imageId: integer("image_id")
      .notNull()
      .references(() => images.id, { onDelete: "cascade" }),
    source: text("source").notNull().default("upload_insert"),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => ({
    pk: primaryKey({ columns: [table.postId, table.imageId] }),
    postIdIdx: index("idx_post_inline_images_post_id").on(table.postId),
    imageIdIdx: index("idx_post_inline_images_image_id").on(table.imageId)
  })
);

export const postMetrics = sqliteTable("post_metrics", {
  postId: integer("post_id")
    .primaryKey()
    .references(() => posts.id, { onDelete: "cascade" }),
  views: integer("views").notNull().default(0),
  readSeconds: integer("read_seconds").notNull().default(0)
});

export const albumMetrics = sqliteTable("album_metrics", {
  albumId: integer("album_id")
    .primaryKey()
    .references(() => albums.id, { onDelete: "cascade" }),
  views: integer("views").notNull().default(0)
});

export const imageMetrics = sqliteTable("image_metrics", {
  imageId: integer("image_id")
    .primaryKey()
    .references(() => images.id, { onDelete: "cascade" }),
  views: integer("views").notNull().default(0)
});

export const adminUsers = sqliteTable(
  "admin_users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name"),
    email: text("email").notNull(),
    isBaseAdmin: integer("is_base_admin", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => ({
    emailIdx: uniqueIndex("idx_admin_users_email").on(table.email),
    baseAdminIdx: index("idx_admin_users_base_admin").on(table.isBaseAdmin)
  })
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`)
});

export const contactMessages = sqliteTable(
  "contact_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    message: text("message").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (table) => ({
    createdAtIdx: index("idx_contact_messages_created_at").on(table.createdAt)
  })
);

export const trafficDaily = sqliteTable("traffic_daily", {
  day: text("day").primaryKey(),
  views: integer("views").notNull().default(0),
  visitors: integer("visitors").notNull().default(0)
});

export const trafficPathsDaily = sqliteTable(
  "traffic_paths_daily",
  {
    day: text("day").notNull(),
    path: text("path").notNull(),
    views: integer("views").notNull().default(0)
  },
  (table) => ({
    pk: primaryKey({ columns: [table.day, table.path] })
  })
);

export const trafficVisitors = sqliteTable(
  "traffic_visitors",
  {
    day: text("day").notNull(),
    visitorHash: text("visitor_hash").notNull()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.day, table.visitorHash] })
  })
);

export const trafficCountriesDaily = sqliteTable(
  "traffic_countries_daily",
  {
    day: text("day").notNull(),
    country: text("country").notNull(),
    views: integer("views").notNull().default(0),
    visitors: integer("visitors").notNull().default(0)
  },
  (table) => ({
    pk: primaryKey({ columns: [table.day, table.country] })
  })
);

export const trafficCountryPathsDaily = sqliteTable(
  "traffic_country_paths_daily",
  {
    day: text("day").notNull(),
    country: text("country").notNull(),
    path: text("path").notNull(),
    views: integer("views").notNull().default(0)
  },
  (table) => ({
    pk: primaryKey({ columns: [table.day, table.country, table.path] })
  })
);

export const trafficStatesDaily = sqliteTable(
  "traffic_states_daily",
  {
    day: text("day").notNull(),
    state: text("state").notNull(),
    views: integer("views").notNull().default(0),
    visitors: integer("visitors").notNull().default(0)
  },
  (table) => ({
    pk: primaryKey({ columns: [table.day, table.state] })
  })
);

export const trafficStatePathsDaily = sqliteTable(
  "traffic_state_paths_daily",
  {
    day: text("day").notNull(),
    state: text("state").notNull(),
    path: text("path").notNull(),
    views: integer("views").notNull().default(0)
  },
  (table) => ({
    pk: primaryKey({ columns: [table.day, table.state, table.path] })
  })
);

export const trafficVisits = sqliteTable(
  "traffic_visits",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    visitorId: text("visitor_id").notNull(),
    country: text("country").notNull(),
    state: text("state"),
    startedAt: text("started_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    landingPath: text("landing_path").notNull(),
    referrerHost: text("referrer_host"),
    device: text("device").notNull(),
    browser: text("browser"),
    pageCount: integer("page_count").notNull().default(1)
  },
  (table) => ({
    visitorIdx: index("idx_traffic_visits_visitor").on(table.visitorId, table.lastSeenAt),
    startedIdx: index("idx_traffic_visits_started").on(table.startedAt),
    countryIdx: index("idx_traffic_visits_country").on(table.country, table.startedAt),
    stateIdx: index("idx_traffic_visits_state").on(table.state, table.startedAt),
    lastSeenIdx: index("idx_traffic_visits_last_seen").on(table.lastSeenAt, table.id)
  })
);

export const trafficPageViews = sqliteTable(
  "traffic_page_views",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    visitId: integer("visit_id")
      .notNull()
      .references(() => trafficVisits.id, { onDelete: "cascade" }),
    viewedAt: text("viewed_at").notNull(),
    path: text("path").notNull(),
    country: text("country").notNull(),
    state: text("state"),
    bucketPath: text("bucket_path"),
    bucketCountry: text("bucket_country"),
    bucketCountryPath: text("bucket_country_path"),
    bucketState: text("bucket_state"),
    bucketStatePath: text("bucket_state_path")
  },
  (table) => ({
    visitIdx: index("idx_traffic_page_views_visit").on(table.visitId, table.id),
    viewedIdx: index("idx_traffic_page_views_viewed").on(table.viewedAt),
    pathIdx: index("idx_traffic_page_views_path").on(table.path, table.viewedAt),
    bucketPathIdx: index("idx_traffic_page_views_bucket_path").on(table.bucketPath, table.viewedAt),
    bucketCountryIdx: index("idx_traffic_page_views_bucket_country").on(table.bucketCountry, table.viewedAt),
    bucketStateIdx: index("idx_traffic_page_views_bucket_state").on(table.bucketState, table.viewedAt)
  })
);
