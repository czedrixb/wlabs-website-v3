import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Added without a default, then the default applied in a separate ALTER —
  // NOT combined into one ADD COLUMN ... DEFAULT. Postgres backfills a
  // column-level default onto every existing row, which would retroactively
  // stamp every already-uploaded file (stored at an unprefixed key) with a
  // prefix it was never actually uploaded under, breaking every legacy image
  // URL. This way existing rows stay NULL (their real, unprefixed key);
  // only rows inserted after this migration pick up the default.
  await db.execute(sql`
   ALTER TABLE "media" ADD COLUMN "prefix" varchar;
   ALTER TABLE "media" ALTER COLUMN "prefix" SET DEFAULT 'wsoftblog-media';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "media" DROP COLUMN "prefix";`)
}
