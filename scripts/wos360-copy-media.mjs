#!/usr/bin/env node
// scripts/wos360-copy-media.mjs — WOS-360: copy every object from the old
// Supabase project's S3 gateway bucket into the new company AWS bucket.
// Download-then-upload: CopyObject can't cross two different storage
// providers/accounts (x-amz-copy-source is endpoint-relative, and these are
// different endpoints, credentials, and in this case providers entirely).
//
// Idempotent (skips keys already present on the destination) — safe to
// re-run right before the final cutover to catch anything uploaded since
// the last run, without re-copying everything.
//
// Run:
//   OLD_S3_BUCKET=... OLD_S3_ENDPOINT=... OLD_S3_REGION=... \
//   OLD_S3_ACCESS_KEY_ID=... OLD_S3_SECRET_ACCESS_KEY=... \
//   NEW_S3_BUCKET=... NEW_S3_REGION=... \
//   NEW_S3_ACCESS_KEY_ID=... NEW_S3_SECRET_ACCESS_KEY=... \
//   node scripts/wos360-copy-media.mjs [--dry-run] [--list-new]
import { createRequire } from "node:module";

// pnpm's strict node_modules doesn't hoist @aws-sdk/client-s3 to the repo
// root (it's only a dependency of @payloadcms/storage-s3), so a bare import
// throws ERR_MODULE_NOT_FOUND. Resolve through storage-s3 rather than adding
// a duplicate top-level dependency for a one-off script.
const req = createRequire(import.meta.url);
const { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand, HeadObjectCommand } = createRequire(
  req.resolve("@payloadcms/storage-s3"),
)("@aws-sdk/client-s3");

function need(key) {
  const v = process.env[key];
  if (!v) {
    console.error(`Missing env: ${key}`);
    process.exit(1);
  }
  return v;
}

// forcePathStyle mirrors src/payload.config.ts. OLD is a Supabase S3 gateway
// (path-style only); NEW is a real AWS bucket, where path-style also works
// (verified directly against it) even though AWS's own default has moved to
// virtual-hosted-style for new buckets.
const OLD = new S3Client({
  endpoint: need("OLD_S3_ENDPOINT"),
  region: need("OLD_S3_REGION"),
  forcePathStyle: true,
  credentials: {
    accessKeyId: need("OLD_S3_ACCESS_KEY_ID"),
    secretAccessKey: need("OLD_S3_SECRET_ACCESS_KEY"),
  },
});

const NEW = new S3Client({
  region: need("NEW_S3_REGION"),
  forcePathStyle: true,
  credentials: {
    accessKeyId: need("NEW_S3_ACCESS_KEY_ID"),
    secretAccessKey: need("NEW_S3_SECRET_ACCESS_KEY"),
  },
});

const OLD_BUCKET = need("OLD_S3_BUCKET");
const NEW_BUCKET = need("NEW_S3_BUCKET");
const DRY = process.argv.includes("--dry-run");

async function listAll(client, Bucket) {
  const out = [];
  let ContinuationToken;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket, ContinuationToken, MaxKeys: 1000 }));
    for (const o of page.Contents ?? []) out.push({ key: o.Key, size: o.Size });
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return out;
}

if (process.argv.includes("--list-new")) {
  for (const o of await listAll(NEW, NEW_BUCKET)) console.log(o.key);
  process.exit(0);
}

async function sizeInNew(Key) {
  try {
    return (await NEW.send(new HeadObjectCommand({ Bucket: NEW_BUCKET, Key }))).ContentLength;
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound" || e?.name === "NoSuchKey") return null;
    throw e;
  }
}

const src = await listAll(OLD, OLD_BUCKET);
console.log(`old bucket "${OLD_BUCKET}": ${src.length} objects`);

let copied = 0;
let skipped = 0;
const failed = [];
for (const { key, size } of src) {
  try {
    const have = await sizeInNew(key);
    if (have !== null) {
      if (have !== size) console.warn(`  SIZE MISMATCH ${key}: old=${size} new=${have}`);
      skipped++;
      continue;
    }
    if (DRY) {
      console.log(`  would copy ${key} (${size}B)`);
      copied++;
      continue;
    }

    const got = await OLD.send(new GetObjectCommand({ Bucket: OLD_BUCKET, Key: key }));
    // Buffer rather than pipe: the gateway wants a known ContentLength, and
    // every object here is an image (mimeTypes: "image/*" — see
    // src/collections/Media.ts) of at most a few MB.
    const body = Buffer.from(await got.Body.transformToByteArray());
    await NEW.send(
      new PutObjectCommand({
        Bucket: NEW_BUCKET,
        // Preserved verbatim at the unprefixed key, matching the (then
        // believed correct) NULL `prefix` on existing rows. WOS-365: that
        // pairing turned out to be wrong — plugin-cloud-storage still looks
        // these up under the collection's static prefix even when the doc
        // prefix is NULL, so these objects also needed moving to
        // "wsoftblog-media/<key>" (scripts/wos365-prefix-existing-media.mjs).
        Key: key,
        Body: body,
        ContentLength: body.length,
        ContentType: got.ContentType ?? "application/octet-stream",
        ...(got.CacheControl ? { CacheControl: got.CacheControl } : {}),
        ...(got.ContentDisposition ? { ContentDisposition: got.ContentDisposition } : {}),
      }),
    );
    copied++;
    console.log(`  copied ${key} (${body.length}B, ${got.ContentType})`);
  } catch (e) {
    failed.push(key);
    console.error(`  FAILED ${key}: ${e.message}`);
  }
}

const dstKeys = new Set((await listAll(NEW, NEW_BUCKET)).map((o) => o.key));
const missing = src.filter((o) => !dstKeys.has(o.key)).map((o) => o.key);

console.log(`\ncopied=${copied} skipped=${skipped} failed=${failed.length}`);
console.log(`source=${src.length} destination=${dstKeys.size} missing=${missing.length}`);
if (missing.length) console.log("missing keys:\n  " + missing.join("\n  "));
process.exit(failed.length || missing.length ? 1 : 0);
