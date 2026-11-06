# Runbook — wsoft.space production cutover (WOS-356)

This is the cutover of `https://wsoft.space/` from the old Nuxt site
(`wsoftlabs-website-v2`) to this app (`wsoftblog-v2`, Next.js + Payload), on
the same Bitnami VM both deploy to.

## Topology

```
VM: i-0487eb83fb0c233c5  t3.nano  2 vCPU / 447 MB RAM  ap-northeast-2  43.201.125.208

Apache (one vhost, six ServerAlias hostnames, one Let's Encrypt cert):
  wsoft.space, www.wsoft.space, wlabs.space, uedu.wsoft.space,
  ueducation.co.kr, www.ueducation.co.kr
    │
    ├─ before cutover → 127.0.0.1:3000  (wsoftlabs-website.service, Nuxt)
    └─ after cutover  → 127.0.0.1:3001  (wsoftblog.service, Next.js + Payload)

Database: Supabase, company-owned project (ap-northeast-2) — pooled Postgres
on :6543. Media: a real company AWS S3 bucket (wsoft-bucket, ap-northeast-2),
shared with other products under a "wsoftblog-media/" prefix. Neither is on
this VM; see "Why off-box" below. (WOS-360 moved both off the verification
project jrbkwlvvmmiunaxqtvnd/ap-southeast-2 that this VM originally launched
on — see docs/runbook-wos360-supabase-move.md.)
```

**wlabs.space (WOS-374):** not part of the original WOS-356 cutover list above —
confirmed live on 2026-11-06 (`curl -I https://wlabs.space/` → valid TLS,
`X-Powered-By: Next.js, Payload`, same VM), but missing from
`src/lib/site/brand.ts`'s `WLABS.hosts` until WOS-374 added it. If you're
touching the vhost config or the Let's Encrypt `--domains` list directly,
confirm `wlabs.space` is actually in both — this runbook's list above has been
updated, but the box itself wasn't re-verified beyond the one `curl` check.
`www.wlabs.space` does not resolve (NXDOMAIN) and is intentionally absent
everywhere.

**Why off-box:** the VM has 447 MB RAM and was already 455 MB into swap before
this change (MariaDB + php-fpm, idle Bitnami LAMP leftovers). Next.js +
Payload + `sharp` cannot fit next to the running Nuxt app plus a local
Postgres. At cutover time (WOS-356) this reused the Supabase project the
Vercel dev link (`wlabs-website-v3.vercel.app`) already ran on — zero data
migration, since the one existing post and its banner image were already
there — at the cost of sharing one database with the dev link and running in
Sydney, not Seoul (~130ms per DB-backed request). WOS-360 later moved
production to its own company-owned Supabase project in Seoul (ap-northeast-2,
matching this VM's region) and a real company AWS S3 bucket, closing both
gaps. See the plan this runbook came from for the full original reasoning,
and `docs/runbook-wos360-supabase-move.md` for the move itself.

**Known gotcha — Nuxt has two keep-alive mechanisms.** `wsoftlabs-website.service`
*and* a per-minute cron job that relaunches Nuxt with `nohup` whenever
`nuxt.pid` goes stale. Stopping the service alone is undone within 60 seconds —
both must be handled together, in both directions (cutover §4 and rollback
below).

## Prerequisites

1. Bitbucket repo variables set on the `wlabs-website-v3` repo (the pipeline
   has never deployed to this VM, so confirm `SERVER` / `SSH_USER` /
   `SSH_PRIVATE_KEY` exist, then add the app's):
   `DATABASE_URI` (Supabase **pooler**, `:6543` — the direct host is
   IPv6-only and this VM is IPv4-only), `PAYLOAD_SECRET`,
   `NEXT_PUBLIC_SERVER_URL=https://wsoft.space`,
   `MEDIA_DIR=/opt/bitnami/projects/wsoftblog-media`, `NODE_ENV=production`,
   `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`,
   `S3_SECRET_ACCESS_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`,
   `CONTACT_RECIPIENT_EMAIL`, `AISEN_API_URL`, `AISEN_KEY_ID`, `AISEN_SECRET`.
2. As of WOS-360, production's `S3_*` values are a **real AWS account's**
   credentials for `wsoft-bucket` (`ap-northeast-2`) — not Supabase Storage →
   S3 Access Keys, and not the Vercel dashboard's values (those are the
   verification project's, a different provider entirely). Get them from
   wherever the company's AWS credentials are kept; see
   `docs/runbook-wos360-supabase-move.md`.
3. This app's deploy key (`wsoft-v2-key.pem` or equivalent) should not live
   inside a repo working tree long-term, even gitignored.

## Cutover steps

1. **Reclaim RAM.** `sudo /opt/bitnami/ctlscript.sh stop mariadb`,
   `sudo /opt/bitnami/ctlscript.sh stop php-fpm`, then disable both so they
   don't restart on reboot. (Verified safe: no other project, PHP app, vhost,
   or cron job on this VM touches either.)
2. **Provision.**
   ```bash
   sudo mkdir -p /opt/bitnami/projects/wsoftblog-v2 /opt/bitnami/projects/wsoftblog-media
   sudo chown bitnami:bitnami /opt/bitnami/projects/wsoftblog-v2 /opt/bitnami/projects/wsoftblog-media
   # copy the corrected deploy/wsoftblog.service to /etc/systemd/system/wsoftblog.service
   sudo systemctl daemon-reload
   ```
3. **First deploy.** Push to Bitbucket `main`. The pipeline builds, assembles
   the standalone bundle, and `deploy.sh` blue/green-swaps it into place on
   the VM, then curls `localhost:3001`. **This path has never run before** —
   budget for iteration (most likely `sharp`'s native binary or a file-tracing
   gap in `.next/standalone`). Nuxt keeps serving the public site throughout.
4. **Smoke-test privately**, before touching the vhost:
   ```bash
   ssh -i <key> -L 3001:127.0.0.1:3001 bitnami@43.201.125.208
   # in another terminal: curl http://localhost:3001/ko, check /admin/login renders
   ```
   Admin *writes* can't be verified here — Payload's CSRF allowlist is pinned
   to `https://wsoft.space`, which this tunnel isn't. That's step 6.
5. **Flip the vhost.**
   ```bash
   sudo cp /opt/bitnami/apache/conf/vhosts/wsoftlabs-website-v2-https-vhost.conf \
           /opt/bitnami/apache/conf/vhosts/wsoftlabs-website-v2-https-vhost.conf.bak-wos356
   # edit the ProxyPass / ProxyPassReverse / websocket RewriteRule: 3000 -> 3001
   sudo /opt/bitnami/apache/bin/httpd -f /opt/bitnami/apache/conf/httpd.conf -t
   sudo /opt/bitnami/apache/bin/httpd -f /opt/bitnami/apache/conf/httpd.conf -k graceful
   ```
   Touch nothing else in the vhost — not `SSLCertificateFile`, not the
   `/.well-known` exclusions (that's what keeps the 03:11 Let's Encrypt
   renewal cron working).
6. **Free the RAM.** Comment out the Nuxt cron watchdog line (`crontab -e`),
   then `sudo systemctl disable --now wsoftlabs-website`. Confirm with
   `free -m` that available memory recovers.
7. **Verify** — run the Playwright check below, plus a visual check of all
   six hostnames.

## Verification

```bash
E2E_BASE_URL=https://wsoft.space pnpm exec playwright test \
  e2e/wos356-wsoft-space.spec.ts --project=cutover
```

Covers: all five hostnames serve the new app (not Nuxt); sitemap/robots/
canonical/og URLs all use `https://wsoft.space`; a banner image resolves;
admin login + a throwaway draft create/delete succeed with no CSRF 403; the
contact form sends real mail.

Watch for a day afterward: `free -m` and `journalctl -u wsoftblog` for OOM
kills. `sharp` allocates outside the V8 heap, so `--max-old-space-size` does
not bound an image resize — a large banner upload is the most likely way to
pressure this box. `Restart=on-failure` in the unit makes that self-healing
rather than fatal.

## Rollback

Any step before 5 above is a no-op for the public site — just stop. After
step 5:

```bash
# 1. restore the previous proxy target
sudo cp /opt/bitnami/apache/conf/vhosts/wsoftlabs-website-v2-https-vhost.conf.bak-wos356 \
        /opt/bitnami/apache/conf/vhosts/wsoftlabs-website-v2-https-vhost.conf
sudo /opt/bitnami/apache/bin/httpd -f /opt/bitnami/apache/conf/httpd.conf -t

# 2. bring Nuxt back — BOTH mechanisms, the service and the cron watchdog
sudo systemctl enable --now wsoftlabs-website
crontab -e            # un-comment the per-minute nuxt.pid watchdog line

# 3. stop the new app so the nano isn't running both at once
sudo systemctl stop wsoftblog

# 4. reload Apache
sudo /opt/bitnami/apache/bin/httpd -f /opt/bitnami/apache/conf/httpd.conf -k graceful
curl -sI https://wsoft.space/ | grep -i x-powered-by     # expect: Nuxt
```

Roughly 60 seconds. DNS is never touched, so there's no propagation wait, and
the Nuxt deploy directory is left completely intact throughout this whole
procedure — nothing about the cutover deletes or modifies it.

## Follow-ups (out of scope here)

- `RECAPTCHA_SECRET` / `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` are still not in the
  pipeline — the contact form works without them (`captchaStatus: "skipped"`).
- AISEN production (`aisen.wsoftlabs.com.kr`) doesn't resolve yet, so
  production stays on the dev endpoint (`aisen.wsoftlabs.dev`) until it does.
- The pipeline does not run `payload migrate` — a future schema change needs
  a manual migrate run first, now against **both** the production and the
  dev-link Supabase projects (see main `README.md`, WOS-360).
- **(Resolved by WOS-360, 2026-10-29):** production no longer shares a
  database with the Vercel dev link, and media no longer lives on the
  verification project's Supabase storage. See
  `docs/runbook-wos360-supabase-move.md`.
- **(Resolved by WOS-369, 2026-11-02):** Nuxt is fully decommissioned —
  `wsoftlabs-website.service`, the cron watchdog, the project directory and
  all vhost backups (including `.bak-wos356`) are deleted from the VM, and
  both active vhosts' `DocumentRoot` now point at `/opt/bitnami/apache2/htdocs`.
  **The rollback procedure above no longer works** — there is nothing left to
  roll back to. Off-box copies of the removed configs live in
  `D:\Submit\vm-archives\wos369-nuxt-decommission\`. The active vhost files
  keep their historical `wsoftlabs-website-v2-*` names on purpose (renaming
  risks the bncert/Let's Encrypt renewal path).
