CREATE TABLE IF NOT EXISTS "color_schemes" (
  "id" text PRIMARY KEY NOT NULL,
  "label" text NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "tokens" text NOT NULL,
  "builtin" integer NOT NULL DEFAULT 0,
  "sort_order" integer NOT NULL DEFAULT 0,
  "updated_at" text NOT NULL DEFAULT CURRENT_TIMESTAMP
);
