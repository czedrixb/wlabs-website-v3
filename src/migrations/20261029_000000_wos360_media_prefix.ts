import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Added without a default, then the default applied in a separate ALTER —
  // NOT combined into one ADD COLUMN ... DEFAULT. Postgres backfills a
  // column-level default onto every existing row, which would retroactively
  // stamp every already-uploaded file (stored at an unprefixed key) with a
  // prefix in the DB that doesn't match where the object actually lives yet.
  // This way existing rows stay NULL here; only rows inserted after this
  // migration pick up the default.
  //
  // WOS-365: leaving existing rows NULL does NOT mean "no prefix, resolve at
  // the unprefixed key" — @payloadcms/plugin-cloud-storage falls back to this
  // collection's static prefix whenever a document's own prefix is falsy
  // (see the comment in src/payload.config.ts), so a NULL row is looked up
  // under the prefix anyway and 404s until both the object is copied there
  // and the column is backfilled to match
  // (20261029_120000_wos365_media_prefix_backfill). The split-ALTER above is
  // still correct — it's what makes that two-step fix possible — only the
  // "NULL preserves the original key" conclusion was wrong.
  await db.execute(sql`
   ALTER TABLE "media" ADD COLUMN "prefix" varchar;
   ALTER TABLE "media" ALTER COLUMN "prefix" SET DEFAULT 'wsoftblog-media';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "media" DROP COLUMN "prefix";`)
}
