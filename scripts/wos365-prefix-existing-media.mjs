#!/usr/bin/env node
// scripts/wos365-prefix-existing-media.mjs — WOS-365: move a project's
// existing media objects onto the prefixed keys the app actually reads from.
//
// WOS-360 added a static collection prefix ("wsoftblog-media") and left
// pre-existing media rows' `prefix` column NULL, on the assumption that NULL
// meant "no prefix — resolve at the original, unprefixed key." That's wrong:
// @payloadcms/plugin-cloud-storage's getFilePrefix() turns a NULL column into
// '', and getFileKey() then falls back to the *collection* prefix whenever
// the doc prefix is falsy (see node_modules/.../plugin-cloud-storage/dist/
// utilities/{getFilePrefix,getFileKey}.js) — so every legacy row is looked up
// at "wsoftblog-media/<filename>", which doesn't exist, and 404s. This script
// fixes the object side of that; the wos365_media_prefix_backfill migration
// fixes the DB side (see src/migrations/).
//
// Unlike scripts/wos360-copy-media.mjs (which mirrored an entire *other*
// bucket), this one must NOT list the bucket: wsoft-bucket is shared with
// other, unrelated products (e.g. skinarch/...), so "copy everything
// unprefixed" would eventually scoop up objects we don't own. Instead the
// set of keys to move is read from this project's own `media` table — every
// non-null `filename`-type column (the original plus each image size).
//
// Same-bucket CopyObject (no re-upload of bytes), with a download+PutObject
// fallback for a provider where CopyObject can't do a same-bucket copy.
// Idempotent — HEADs the destination first and skips it if already present —
// so it's safe to re-run (e.g. after a new upload landed NULL for some
// unrelated reason) without re-copying everything.
//
// Run:
//   node --env-file=.env.supabase.production scripts/wos365-prefix-existing-media.mjs [--dry-run]
import { createRequire } from "node:module";

// Same trick as wos360-copy-media.mjs: pnpm doesn't hoist @aws-sdk/client-s3
// or pg to the repo root (they're transitive deps of the Payload adapters),
// so resolve them through the adapters that already depend on them rather
// than adding duplicate top-level dependencies for a one-off script.
const req = createRequire(import.meta.url);
const { S3Client, CopyObjectCommand, GetObjectCommand, PutObjectCommand, HeadObjectCommand } = createRequire(
  req.resolve("@payloadcms/storage-s3"),
)("@aws-sdk/client-s3");
const { Client: PgClient } = createRequire(req.resolve("@payloadcms/db-postgres"))("pg");

function need(key) {
  const v = process.env[key];
  if (!v) {
    console.error(`Missing env: ${key}`);
    process.exit(1);
  }
  return v;
}

const PREFIX = "wsoftblog-media";
const DRY = process.argv.includes("--dry-run");

// forcePathStyle mirrors src/payload.config.ts.
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT, // unset for the real AWS bucket, same as payload.config.ts
  region: need("S3_REGION"),
  forcePathStyle: true,
  credentials: {
    accessKeyId: need("S3_ACCESS_KEY_ID"),
    secretAccessKey: need("S3_SECRET_ACCESS_KEY"),
  },
});
const BUCKET = need("S3_BUCKET");

const pg = new PgClient({ connectionString: need("DATABASE_URI") });
await pg.connect();

// Discover every filename-bearing column on media (the original "filename"
// plus one "sizes_<name>_filename" per src/collections/Media.ts imageSize)
// instead of hardcoding "thumbnail"/"banner", so a future imageSize needs no
// change here.
const { rows: columnRows } = await pg.query(
  `select column_name from information_schema.columns
   where table_name = 'media' and (column_name = 'filename' or column_name like 'sizes_%_filename')`,
);
const filenameColumns = columnRows.map((r) => r.column_name);
if (!filenameColumns.includes("filename")) {
  console.error("media.filename column not found — wrong database?");
  process.exit(1);
}

const { rows } = await pg.query(
  `select id, prefix, ${filenameColumns.map((c) => `"${c}"`).join(", ")} from media where prefix is null`,
);
await pg.end();

const keys = [...new Set(rows.flatMap((row) => filenameColumns.map((c) => row[c]).filter(Boolean)))];
console.log(`${rows.length} media row(s) with a NULL prefix; ${keys.length} distinct unprefixed key(s) to move`);

async function exists(Key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key }));
    return true;
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound" || e?.name === "NoSuchKey") return false;
    throw e;
  }
}

let copied = 0;
let skipped = 0;
const failed = [];
for (const key of keys) {
  const destKey = `${PREFIX}/${key}`;
  try {
    if (await exists(destKey)) {
      skipped++;
      continue;
    }
    if (DRY) {
      console.log(`  would copy ${key} -> ${destKey}`);
      copied++;
      continue;
    }

    try {
      await s3.send(
        new CopyObjectCommand({
          Bucket: BUCKET,
          CopySource: `/${BUCKET}/${encodeURIComponent(key)}`,
          Key: destKey,
        }),
      );
    } catch (copyErr) {
      // Fallback for a provider whose gateway doesn't support same-bucket
      // CopyObject — download then re-upload, same shape as
      // wos360-copy-media.mjs's cross-bucket copy.
      console.warn(`  CopyObject failed for ${key} (${copyErr.message}), falling back to download+put`);
      const got = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
      const body = Buffer.from(await got.Body.transformToByteArray());
      await s3.send(
        new PutObjectCommand({
          Bucket: BUCKET,
          Key: destKey,
          Body: body,
          ContentLength: body.length,
          ContentType: got.ContentType ?? "application/octet-stream",
        }),
      );
    }
    copied++;
    console.log(`  copied ${key} -> ${destKey}`);
  } catch (e) {
    failed.push(key);
    console.error(`  FAILED ${key}: ${e.message}`);
  }
}

console.log(`\ncopied=${copied} skipped=${skipped} failed=${failed.length}`);

// Verification pass — every expected prefixed key must now exist. Skipped in
// --dry-run since nothing was written yet.
let missing = [];
if (!DRY) {
  for (const key of keys) {
    if (!(await exists(`${PREFIX}/${key}`))) missing.push(key);
  }
  console.log(`verified: ${keys.length - missing.length}/${keys.length} present at the ${PREFIX}/ prefix`);
  if (missing.length) console.log("missing keys:\n  " + missing.map((k) => `${PREFIX}/${k}`).join("\n  "));
}

process.exit(failed.length || missing.length ? 1 : 0);
