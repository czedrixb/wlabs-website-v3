import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { test, expect } from "@playwright/test";

// WOS-365: pins the exact @payloadcms/plugin-cloud-storage behavior the
// WOS-360 media-prefix migration got wrong — a NULL/empty document prefix is
// NOT "no prefix", it falls back to the collection's static prefix (see the
// corrected comments in src/payload.config.ts and
// src/migrations/20261029_000000_wos360_media_prefix.ts). Runs in the
// default "chromium" project with no live URL and no DB — it's a pure
// library-behavior check — so a future dependency bump that changes this
// fallback can't silently reintroduce the bug.
//
// @payloadcms/plugin-cloud-storage is ESM-only and, under pnpm, not hoisted
// to the repo root (it's a transitive dep of @payloadcms/storage-s3, a
// direct dependency) — resolve it the same way scripts/wos360-copy-media.mjs
// and scripts/wos365-prefix-existing-media.mjs resolve @aws-sdk/client-s3,
// then dynamic-import the resolved file:// URL.
async function loadGetFileKey() {
  const req = createRequire(import.meta.url);
  const storageS3Entry = req.resolve("@payloadcms/storage-s3");
  const utilitiesPath = createRequire(storageS3Entry).resolve("@payloadcms/plugin-cloud-storage/utilities");
  const mod = await import(pathToFileURL(utilitiesPath).href);
  return mod.getFileKey as (args: {
    collectionPrefix?: string;
    docPrefix?: string;
    filename: string;
    useCompositePrefixes?: boolean;
  }) => { fileKey: string };
}

test.describe("WOS-365 regression lock: media-prefix fallback", () => {
  test("an empty/undefined doc prefix resolves under the collection prefix, not unprefixed", async () => {
    const getFileKey = await loadGetFileKey();

    // This is the exact shape src/payload.config.ts's s3Storage call uses:
    // collections.media = { prefix: "wsoftblog-media" }, non-composite mode
    // (useCompositePrefixes defaults to false in @payloadcms/storage-s3).
    const emptyDocPrefix = getFileKey({
      collectionPrefix: "wsoftblog-media",
      docPrefix: "",
      filename: "image-1792653532564.jpg",
    });
    expect(emptyDocPrefix.fileKey).toBe("wsoftblog-media/image-1792653532564.jpg");

    const undefinedDocPrefix = getFileKey({
      collectionPrefix: "wsoftblog-media",
      docPrefix: undefined,
      filename: "image-1792653532564.jpg",
    });
    expect(undefinedDocPrefix.fileKey).toBe("wsoftblog-media/image-1792653532564.jpg");

    // A real doc prefix still wins over the collection prefix (the case the
    // feature exists for).
    const withDocPrefix = getFileKey({
      collectionPrefix: "wsoftblog-media",
      docPrefix: "wsoftblog-media",
      filename: "fresh-upload.jpg",
    });
    expect(withDocPrefix.fileKey).toBe("wsoftblog-media/fresh-upload.jpg");
  });
});
