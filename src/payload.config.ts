import { postgresAdapter } from "@payloadcms/db-postgres";
import { nodemailerAdapter } from "@payloadcms/email-nodemailer";
import { FixedToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import { s3Storage } from "@payloadcms/storage-s3";
import { en } from "@payloadcms/translations/languages/en";
import { ko } from "@payloadcms/translations/languages/ko";
import path from "path";
import { buildConfig } from "payload";
import { fileURLToPath } from "url";
import sharp from "sharp";

import { Posts } from "./collections/Posts";
import { Media } from "./collections/Media";
import { Users } from "./collections/Users";
import { csrfOrigins, serverURL } from "./lib/deployOrigins";
import { createTransporter, resolveMailConfig } from "./lib/site/mailer";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

// On Vercel the filesystem is read-only outside /tmp, so a missing S3_BUCKET
// doesn't degrade to local storage — Media's disableLocalStorage stays false,
// generateFileData's fs.mkdir('media') throws ENOENT, and every upload 500s
// with no admin-visible reason why (WOS-329: this happened for weeks because
// Vercel's Production Branch was still `main`, which had no s3Storage plugin
// at all). Warn loudly rather than throw: this file is imported by every
// route, so a hard throw here takes down the entire site (posts, admin,
// everything) on any S3_BUCKET scoping mistake — worse than the one broken
// upload flow it's meant to catch.
if (process.env.VERCEL && !process.env.S3_BUCKET) {
  console.error(
    "S3_BUCKET is not set on Vercel — media uploads will try the local filesystem and fail (ENOENT).",
  );
}

// Resolved once at module scope, like csrfOrigins above — reading env vars
// here costs nothing at boot (createTransporter() opens no socket; the
// connection is made per sendMail), and CLI entrypoints (`payload migrate`,
// `generate:types`) import this same config, so it must stay side-effect-free
// when unset rather than throw.
const mailConfig = resolveMailConfig();

export default buildConfig({
  serverURL,
  // Payload's sanitize step pushes serverURL into this CSRF origin allowlist,
  // silently enabling strict Origin checking on every cookie-authed write.
  // NEXT_PUBLIC_SERVER_URL must therefore match the browser-facing origin
  // EXACTLY (scheme + host spelling + port) or all admin saves 403 — this was
  // the "Save Draft fails in production" bug: prod/e2e served on other ports
  // while the allowlist only held http://localhost:3000.
  //
  // On Vercel (WOS-324) a build-inlined value can never match a preview's
  // random *.vercel.app host, so serverURL/csrf are widened at runtime from
  // VERCEL_* vars instead (see src/lib/deployOrigins.ts) — production gets
  // its own stable domain, previews get relative media URLs plus every
  // origin they might actually be served from.
  csrf: csrfOrigins,
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: "- W Labs",
      // Setting icons replaces Payload's default favicons entirely.
      icons: [{ rel: "icon", type: "image/svg+xml", url: "/wlabs-icon.svg" }],
    },
    components: {
      beforeDashboard: ["/components/admin/BeforeDashboard#BeforeDashboard"],
      // Top-right of every admin view — the same switchLanguage() Payload's
      // own Account > Payload Settings > Language selector uses, just
      // surfaced without a trip to /admin/account.
      actions: ["/components/admin/LanguageToggle#LanguageToggle"],
    },
  },
  // WOS-337: trimmed back to the three collections the admin actually needs
  // — the WOS-333 "Site content" six (Team/Projects/Products/Services/Faq/
  // Insights) and Inquiries were write-only islands: every (site) page reads
  // its content from the static src/lib/site/content.ts constants, never
  // from these tables, and nothing else in the app read Inquiries back
  // either (see src/app/api/contact/route.ts's console.info-only write now).
  collections: [Posts, Media, Users],
  // Non-developer authors expect a persistent toolbar at the top of the
  // editor (like Word/Notion); the default Lexical toolbar only appears on
  // text selection, which reads as "there is no toolbar" (WOS-320).
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => [...defaultFeatures, FixedToolbarFeature()],
  }),
  secret: process.env.PAYLOAD_SECRET || "",
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: postgresAdapter({
    // findMigrationDir() would resolve src/migrations from process.cwd()
    // anyway, but pin it so it doesn't depend on where the CLI is invoked.
    migrationDir: path.resolve(dirname, "migrations"),
    // Never let the adapter try `CREATE DATABASE` against Supabase.
    disableCreateDatabase: true,
    pool: {
      connectionString: process.env.DATABASE_URI || "",
      // Supavisor hands the connection back after every transaction, so a
      // large per-instance pool on Vercel mostly holds idle sockets against
      // Supabase's pooler ceiling — but max: 1 is worse: Fluid compute routes
      // concurrent requests into one instance, and a single stalled connect
      // makes every request on that instance queue behind it until
      // connectionTimeoutMillis kills them all (WOS-329 outage). 5 keeps the
      // idle-socket cost small while letting requests fail independently;
      // idleTimeoutMillis below returns sockets after 10s anyway.
      max: process.env.VERCEL ? 5 : 10,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    },
    // Off-switch only (connect() already disables dev-push when
    // NODE_ENV=production), so this can't accidentally push schema. Exists
    // so a dev-mode local shell can be safely pointed at Supabase (e.g. to
    // seed it) without pushDevSchema() running and writing the batch:-1
    // marker row that makes `payload migrate` hang/no-op in CI (WOS-324).
    ...(process.env.PAYLOAD_DISABLE_PUSH === "true" ? { push: false } : {}),
    // prodMigrations deliberately NOT set: it would run inside connect() on
    // every serverless cold start with no locking — concurrent cold starts
    // would race the same DDL. Migrations run once, at build time, via the
    // Vercel build command (see vercel.json) and the `migrate` script below.
  }),
  sharp,
  // WOS-338: Payload's own transactional mail (admin forgot-password /
  // verify — Users has auth: true) goes out over the same company Gmail
  // transport as the contact form. One set of credentials, validated in one
  // place (lib/site/mailer.ts).
  //
  // Conditional for the same reason the s3Storage plugin below is: local
  // dev, CI and e2e all run with GMAIL_* unset, and the `email` key must be
  // omitted *entirely* there — nodemailerAdapter() with no args is NOT a
  // safe default, it calls nodemailer.createTestAccount() against
  // ethereal.email at boot and throws when that network call fails. Omitting
  // the key instead makes Payload fall back to its built-in console email
  // adapter (a startup warning, never a failure).
  //
  // Not awaited on purpose: `email` accepts EmailAdapter | Promise<EmailAdapter>
  // and Payload awaits it internally during init, so this file stays a plain
  // synchronous module. skipVerify because the adapter's own verify step
  // only console.error()s on failure (no safety gained) and would otherwise
  // turn every cold start into a live SMTP handshake that can hang behind a
  // firewall.
  ...(mailConfig
    ? {
        email: nodemailerAdapter({
          defaultFromAddress: mailConfig.gmailUser,
          defaultFromName: "W Labs",
          transport: createTransporter(mailConfig),
          skipVerify: true,
        }),
      }
    : {}),
  // Non-devs publish unaided (WOS-312 §5) — the admin UI opens in Korean by
  // default. Post content is bilingual via explicit ko/en fields on Posts
  // (see src/collections/Posts.ts), not Payload's locale switcher — a
  // switcher made "my English text vanished" a recurring authoring bug.
  i18n: {
    fallbackLanguage: "ko",
    supportedLanguages: { en, ko },
  },
  plugins: [
    // Vercel's filesystem is ephemeral/read-only outside /tmp, so uploads
    // must go to object storage there (WOS-324). On the Bitnami VM (no
    // S3_BUCKET set) this is a no-op and Media.upload.staticDir / MEDIA_DIR
    // keep working exactly as before.
    s3Storage({
      enabled: Boolean(process.env.S3_BUCKET),
      collections: {
        // No disablePayloadAccessControl: URLs stay /api/media/file/<name>,
        // so mediaPath(), next.config.ts's images.localPatterns, and
        // banner-image.spec.ts all keep working untouched. (Supabase's
        // disablePayloadAccessControl URL is the SigV4 S3 gateway path, not a
        // public URL, so direct URLs would need a custom generateFileURL too
        // — not worth it here.)
        //
        // WOS-360: S3_BUCKET now points at a real, shared company AWS bucket
        // (also used by at least one unrelated project) rather than a
        // project-scoped Supabase storage gateway, so objects need their own
        // namespace — hence the prefix, where WOS-337's comment here
        // previously explained why there wasn't one. This is a static
        // (collection-level) prefix: @payloadcms/plugin-cloud-storage only
        // adds the document-level `prefix` DB column once *any* prefix is
        // configured (see getFields.js), so this needed its own migration
        // (20261029_000000_wos360_media_prefix) rather than reusing the
        // baseline.
        //
        // WOS-365: that migration left existing rows' `prefix` column NULL on
        // the assumption that NULL meant "no prefix — resolve at the
        // original, unprefixed key." That's wrong. getFilePrefix() turns a
        // NULL column into '' (plugin-cloud-storage/dist/utilities/
        // getFilePrefix.js), and getFileKey() falls back to *this*
        // collection-level prefix whenever the doc prefix is falsy
        // (`docPrefix || collectionPrefix`, getFileKey.js) — there is no
        // "no prefix" case once a collection prefix is configured at all.
        // Every pre-cutover row was therefore looked up at
        // "wsoftblog-media/<filename>", which didn't exist, and 404d. Fixed
        // by moving the existing objects onto that prefix
        // (scripts/wos365-prefix-existing-media.mjs) and backfilling the
        // column to match (20261029_120000_wos365_media_prefix_backfill) —
        // every row's `prefix` now matches where its object actually lives.
        media: {
          prefix: "wsoftblog-media",
        },
      },
      bucket: process.env.S3_BUCKET || "",
      config: {
        endpoint: process.env.S3_ENDPOINT,
        region: process.env.S3_REGION,
        // Was: "Supabase's S3 gateway is path-style only". WOS-360 moved to a
        // real AWS bucket (company account) where virtual-hosted style is
        // AWS's default going forward — but path-style still works against
        // this bucket today (verified directly against it), so this stays
        // true rather than risking a style flip nobody asked for.
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
          secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
        },
      },
    }),
  ],
});
