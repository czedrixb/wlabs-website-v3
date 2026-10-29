# Runbook — move production to the company's own Supabase + S3 (WOS-360)

Production (`wsoft.space`) launched on a **verification** Supabase project
(`jrbkwlvvmmiunaxqtvnd`, `ap-southeast-2`) — see
`docs/runbook-wsoft-space.md`'s "Why off-box" — shared with the Vercel dev
link (`wlabs-website-v3.vercel.app`). This runbook moves production's
database and media onto a **company-owned Supabase project** and a **real
company AWS S3 bucket**, leaving the dev link exactly where it was.

## What changed

| | Before | After |
|---|---|---|
| Database | `jrbkwlvvmmiunaxqtvnd`, `ap-southeast-2` (shared with the dev link) | Company Supabase project, `ap-northeast-2` (Seoul — matches the VM's region; the old project was Sydney) |
| Media | Supabase S3 gateway, bucket `media` | Real AWS S3, bucket `wsoft-bucket`, `ap-northeast-2` |
| Media namespacing | none (bucket was project-scoped) | `wsoftblog-media/` prefix — `wsoft-bucket` is **shared with other company products** (e.g. skinarch), unlike the old Supabase-gateway bucket |
| Dev link | shared the same project | Untouched — stays on `jrbkwlvvmmiunaxqtvnd` |

## Code change this required

Namespacing media inside a shared bucket isn't free — `@payloadcms/plugin-cloud-storage`
only adds a `prefix` DB column once a static prefix is configured
(`getFields.js`: `if (typeof prefix !== 'undefined' || alwaysInsertFields)`).
So this shipped with:

- `src/payload.config.ts` — `s3Storage`'s `collections.media` is now
  `{ prefix: "wsoftblog-media" }` instead of bare `true`.
- `src/migrations/20261029_000000_wos360_media_prefix.ts` — adds `media.prefix`
  as a nullable column **without** a column-level default, then sets the
  default in a second `ALTER COLUMN ... SET DEFAULT` statement. This ordering
  matters: a combined `ADD COLUMN ... DEFAULT 'wsoftblog-media'` would have
  Postgres backfill that default onto every pre-existing row, which would
  make Payload look for already-uploaded files under a prefix they were never
  actually stored under. Splitting it keeps existing rows `NULL` (their real,
  unprefixed key) and only applies the default to documents created after
  this migration runs.
- `e2e/wos360-company-supabase.spec.ts` + a `wos360` Playwright project — see
  "Verification" below.

**This migration had to run against the dev-link's project too**, not just
production's — `payload.config.ts` is shared code, and once it reaches `main`
(which auto-deploys the Vercel dev link), every `media` query there needs the
same column to exist, regardless of whether that project ever uses the
prefix feature. It was applied via the repo's existing `pnpm migrate:supabase`
(targets `.env.supabase`, i.e. the dev-link project) before this PR merged.

## Data migration (already performed for the initial cutover)

Both DBs are PostgreSQL 17 — newer than the local PG 16 client tools — so the
transfer used `psql \copy` (version-agnostic, unlike `pg_dump`/`pg_restore`)
rather than a full dump/restore:

1. Built production's schema on the new project via the repo's own
   migrations: `node --env-file=.env.supabase.production ./node_modules/payload/bin.js migrate`.
2. Copied these 9 tables' data, in FK order (parents before children):
   `users → users_sessions → media → posts → posts_categories → _posts_v → _posts_v_version_categories → payload_preferences → payload_preferences_rels`,
   via `\copy ... TO STDOUT` / `\copy ... FROM STDIN` through local files.
   **Deliberately skipped:** `payload_kv` (job/cron/scheduled-publish state),
   `payload_locked_documents` + `payload_locked_documents_rels` (admin
   edit-locks) — copying these would carry stale locks/job state into a
   database that never had them.
3. Re-synced every `*_id_seq` sequence to `max(id)` per table — `\copy`
   doesn't emit `setval`, so a post-copy insert would otherwise collide on a
   sequence still at its initial value.
4. Copied the 3 existing media objects (original + `-400x300` thumbnail +
   `-1600x900` banner) from the old Supabase-gateway bucket into
   `wsoft-bucket`, same unprefixed keys — via `scripts/wos360-copy-media.mjs`
   (download-then-upload; cross-provider `CopyObject` isn't possible).
5. Verified: row counts match the pre-migration baseline; `media.url` /
   `sizes_*_url` columns were already relative (`/api/media/file/...`), so no
   DB rewriting was needed for the bucket move; `payload migrate:status`
   shows all 8 migrations applied on the new project.

**This DB copy and the media copy are both safely re-runnable** — re-running
the `\copy` steps with `TRUNCATE ... RESTART IDENTITY CASCADE` first (then
re-copy + re-sync sequences) catches anything written to the old DB since the
last run; `scripts/wos360-copy-media.mjs` is already idempotent (skips keys
already present on the destination). Since this cutover ran with **no
maintenance window** (site stayed live throughout), re-run both right before
flipping the Bitbucket variables below to minimize the staleness window.

## Switching the live environment

The VM's `.env` is regenerated by the pipeline on every deploy
(`bitbucket-pipelines.yml`'s `append_env`), so hand-editing it on the VM is
undone by the next deploy. The durable change is the **Bitbucket repository
variables**:

```
DATABASE_URI, S3_BUCKET, S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY
```

Set to the new project's transaction pooler (`:6543`) and the new AWS
credentials (`S3_ENDPOINT` can be left unset — this is a real AWS bucket, not
a custom gateway). **Record the six old values first** — Bitbucket masks
"Secured" variables after save, with no way to read them back. Leave every
other variable untouched (`PAYLOAD_SECRET`, `NEXT_PUBLIC_SERVER_URL`,
`MEDIA_DIR`, `NODE_ENV`, `GMAIL_*`, `CONTACT_RECIPIENT_EMAIL`, `AISEN_*`,
`SERVER`, `SSH_USER`, `SSH_PRIVATE_KEY_B64`, `ENV_CONTENTS`).

Then trigger the pipeline on `main` (merging this PR does so automatically).
It rebuilds, regenerates `.env` with the new values, and blue/green-swaps via
`deploy.sh` — if the post-swap `curl localhost:3001` health check fails, it
automatically rolls back to the previous build (old `.env`, old project), so
a bad deploy fails safe.

## Verification

```bash
SEED_ADMIN_EMAIL=<prod admin> SEED_ADMIN_PASSWORD=<prod password> \
E2E_BASE_URL=https://wsoft.space pnpm exec playwright test \
  e2e/wos356-wsoft-space.spec.ts --project=cutover

SEED_ADMIN_EMAIL=<prod admin> SEED_ADMIN_PASSWORD=<prod password> \
E2E_BASE_URL=https://wsoft.space pnpm exec playwright test \
  e2e/wos360-company-supabase.spec.ts --project=wos360
```

The `wos360` project additionally proves: an existing (pre-cutover, unprefixed)
media object still resolves through the new bucket; a fresh upload lands
under `wsoftblog-media/` and all three derivatives round-trip; admin
login + a post save/delete succeed against the cloned `users` table with the
unchanged `PAYLOAD_SECRET`.

Also confirm the dev link is unaffected: Vercel → project → Settings →
Environment Variables still shows `jrbkwlvvmmiunaxqtvnd` / `ap-southeast-2`
for every `DATABASE_URI*`/`S3_*` entry (change nothing there), and
`https://wlabs-website-v3.vercel.app/ko/company/insights` still renders.

## Rollback

The old project was read-only for the entire migration — nothing was
dropped, altered, or re-pointed there. Rollback is a variable swap, not a
restore:

1. Bitbucket → Repository settings → Repository variables → restore the six
   recorded old values.
2. Bitbucket → Pipelines → Run pipeline → `main`.

Content written to the new project after cutover won't exist in the old one
— before rolling back, check `select count(*), max(updated_at) from posts;`
against the cutover baseline and export anything newer first. Don't delete
the new project on rollback; keep it so a retry only needs the delta re-sync
above, not the full migration again.

## WOS-365 — prefix fallback bug (fixed on production, dev link still outstanding)

The "existing rows keep a NULL prefix — i.e. their original, unprefixed key"
claim in the "Code change this required" section above was wrong.
`@payloadcms/plugin-cloud-storage`'s `getFilePrefix()` turns a NULL `prefix`
column into `''`, and `getFileKey()` then falls back to the *collection's*
static prefix (`wsoftblog-media`) whenever the doc prefix is falsy — there is
no "no prefix" case once a collection prefix is configured at all. Every
pre-cutover media row was therefore looked up at `wsoftblog-media/<filename>`,
which doesn't exist, and 404d (the one live post's banner image, on both
`wsoft.space` and the dev link).

Fixed on **production only** — the dev link (`wlabs-website-v3.vercel.app`)
currently 404s at its root, so it's deferred to a separate investigation; its
Supabase project and S3 gateway bucket are untouched and still have the bug.

```bash
# 1. Copy the existing objects onto the prefixed keys (dry-run first)
node --env-file=.env.supabase.production scripts/wos365-prefix-existing-media.mjs --dry-run
node --env-file=.env.supabase.production scripts/wos365-prefix-existing-media.mjs

# 2. Backfill the DB column to match
pnpm migrate:supabase:production:status
pnpm migrate:supabase:production
```

Order matters: copy the objects first. The collection-level fallback means
the images are already reachable right after step 1 — step 2 only makes
`media.prefix` truthful and makes a fresh environment bootstrap correctly
(an empty `media` table has nothing to backfill, so it's a no-op there).

To repeat this for the dev link once it's back: re-run both commands with
`--env-file=.env.supabase` instead of `.env.supabase.production`.

## Follow-ups (out of scope here)

- Rotate the verification project's credentials once this has been stable
  for a while — they've traveled through several tickets' worth of `.env`
  files.
- `DATABASE_URI_SESSION` is dead config (nothing reads it — see `.env.example`)
  — either wire it into the migrate path or remove the variable entirely.
- Decommission `jrbkwlvvmmiunaxqtvnd`, or formally hand it to the dev link as
  its permanent home, once the rollback window has closed.
- WOS-365's prefix fix still needs to run against the dev-link project (see
  above) — blocked on `wlabs-website-v3.vercel.app` 404ing at its root, which
  needs its own investigation first.
- Delete the now-redundant unprefixed media objects from `wsoft-bucket` once
  WOS-365's prefix fix has been verified stable.
