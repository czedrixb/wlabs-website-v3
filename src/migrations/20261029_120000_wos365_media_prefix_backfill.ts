import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// WOS-365: 20261029_000000_wos360_media_prefix left existing media rows'
// `prefix` column NULL on the assumption that NULL meant "no prefix — resolve
// at the original, unprefixed key." That's wrong: @payloadcms/plugin-cloud-
// storage's getFilePrefix() turns a NULL column into '', and getFileKey()
// then falls back to the *collection*-level prefix ("wsoftblog-media")
// whenever the doc prefix is falsy — so every legacy row was looked up at
// "wsoftblog-media/<filename>", which doesn't exist, and 404d (see the
// corrected comment in src/payload.config.ts). The actual objects have
// already been moved to that prefix by scripts/wos365-prefix-existing-media.mjs
// (run once by hand against each project, same as WOS-360's copy script) —
// this migration is the DB-side half, so a document's `prefix` column
// matches where its object actually lives, and so a brand-new environment
// (where `media` is empty) bootstraps with nothing to backfill.
//
// Data-only — no DDL, hence no change to the previous migration's schema
// snapshot — so this can't be folded into 20261029_000000_wos360_media_prefix,
// which Payload already has recorded as applied on both Supabase projects.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   UPDATE "media" SET "prefix" = 'wsoftblog-media' WHERE "prefix" IS NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  // Deliberately a no-op, not the inverse UPDATE. The objects behind these
  // rows now live at the "wsoftblog-media/" keys (see up() above) — setting
  // `prefix` back to NULL would re-break exactly the images this migration
  // fixes, without moving a single object back. There's also no way to tell
  // "was NULL before this migration" from "created after it, legitimately
  // prefix='wsoftblog-media'" once both have the same value, so a blanket
  // re-NULL would be wrong for current rows too.
}
