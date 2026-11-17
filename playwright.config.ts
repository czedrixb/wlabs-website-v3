import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.E2E_PORT || "3100";
const baseURL = process.env.E2E_BASE_URL || `http://127.0.0.1:${PORT}`;

// WOS-346: Insights are served from the AISEN Blog API, so e2e runs against
// a local stub (e2e/fixtures/aisen-stub.mjs) instead of the live service —
// specs assert exact fixture content, and the browser must never see the
// real host or key. These three land in BOTH servers' env; process env
// outranks .env, so a developer's real AISEN_* values are overridden for
// the test run. When E2E_BASE_URL points at a manually started server,
// start the stub manually too and give the app server the same values.
const AISEN_STUB_PORT = process.env.AISEN_STUB_PORT || "3101";
const AISEN_ENV = {
  AISEN_API_URL: `http://127.0.0.1:${AISEN_STUB_PORT}`,
  AISEN_KEY_ID: "e2e-key",
  AISEN_SECRET: "e2e-secret",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false, // shares one seeded Postgres DB; keep it deterministic
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "html",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    // The target editor (WOS-312 §5/§6) is a Korean-locale browser — the
    // admin's language detection is Accept-Language-driven, so simulate
    // that instead of the runner's default en-US.
    locale: "ko-KR",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "setup-editor", testMatch: /editor\.setup\.ts/ },
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "e2e/.auth/admin.json",
      },
      dependencies: ["setup"],
      // editor-role.spec.ts asserts the trimmed-down EDITOR view (WOS-320);
      // running it with the admin storage state would fail it by design.
      // wos337-deploy-smoke.spec.ts is unauthenticated on purpose (see that
      // file) — it belongs to the "smoke" project below, not this one.
      // wos338-company-smtp.spec.ts drives a real Gmail send when GMAIL_* are
      // configured — it belongs to the "mail" project below, run explicitly.
      // wos351-qa-sweep.spec.ts is the full-site deployed-URL QA matrix —
      // it belongs to the "qa" project below, run explicitly.
      // wos356-wsoft-space.spec.ts is the production cutover check — it
      // belongs to the "cutover" project below, run explicitly.
      // wos360-company-supabase.spec.ts is the company-Supabase/S3 cutover
      // check — it belongs to the "wos360" project below, run explicitly.
      // wos365-media-prefix.spec.ts is the WOS-365 live-URL prefix-backfill
      // check — it belongs to the "wos365" project below, run explicitly.
      // (wos365-prefix-fallback.spec.ts is NOT excluded — it's a pure
      // library-behavior check with no live URL or DB, so it runs here.)
      // wos366-live-hosts.spec.ts is the WOS-366 live cross-check against
      // all five production hostnames — it belongs to the "wos366" project
      // below, run explicitly. (wos366-domain-brand.spec.ts is NOT excluded
      // — like wos365-prefix-fallback.spec.ts, it drives brand via
      // x-forwarded-host against the local dev server, no live URL needed.)
      // wos374-wlabs-live.spec.ts is the WOS-374 live cross-check against the
      // real wlabs.space hostname — it belongs to the "wos374" project below,
      // run explicitly. (wos374-wlabs-host.spec.ts is NOT excluded — same
      // x-forwarded-host idiom as wos366-domain-brand.spec.ts, no live URL
      // needed.)
      // wos375-audit.spec.ts is the WOS-375 Phase-3 audit matrix (in-scope
      // pages × locale × viewport, plus structured data and CWV) — it belongs
      // to the "wos375" project below, run explicitly. (wos375-fixes.spec.ts
      // is NOT excluded — it's an ordinary public-page regression lock,
      // exactly like wos351-fixes.spec.ts.)
      // wos382-live.spec.ts is the WOS-382 post-deploy live favicon check —
      // it belongs to the "wos382" project below, run explicitly.
      testIgnore:
        /editor-role\.spec\.ts|wos337-deploy-smoke\.spec\.ts|wos338-company-smtp\.spec\.ts|wos351-qa-sweep\.spec\.ts|wos356-wsoft-space\.spec\.ts|wos360-company-supabase\.spec\.ts|wos365-media-prefix\.spec\.ts|wos366-live-hosts\.spec\.ts|wos374-wlabs-live\.spec\.ts|wos375-audit\.spec\.ts|wos382-live\.spec\.ts/,
    },
    {
      name: "chromium-editor",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "e2e/.auth/editor.json",
      },
      dependencies: ["setup-editor"],
      testMatch: /editor-role\.spec\.ts/,
    },
    {
      // WOS-337: a deploy smoke check against a real (Vercel) URL — no
      // dependency on the "setup" project's admin login/storageState, since
      // that would drive a real login attempt against whatever is deployed.
      // Only ever run explicitly via --project=smoke.
      name: "smoke",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos337-deploy-smoke\.spec\.ts/,
    },
    {
      // WOS-351: full-site visual QA sweep (route × locale × viewport) against
      // a deployed URL. Unauthenticated for the same reason as "smoke" — no
      // login attempt against whatever is deployed. Only ever run explicitly
      // via --project=qa with E2E_BASE_URL set.
      name: "qa",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos351-qa-sweep\.spec\.ts/,
    },
    {
      // WOS-338: company Gmail SMTP + the Payload email adapter.
      // Unauthenticated (no storageState / no "setup" dependency) — the
      // forgot-password flow it exercises is a logged-out flow by
      // definition. Only ever run explicitly via --project=mail.
      name: "mail",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos338-company-smtp\.spec\.ts/,
    },
    {
      // WOS-356: the wsoft.space production cutover check. Unauthenticated
      // for the same reason as "smoke" — admin auth happens via REST inside
      // the spec itself (login + a throwaway draft create/delete), not via
      // storageState, since the point is to reproduce the CSRF-Origin check
      // against the real domain. Only ever run explicitly via
      // --project=cutover with E2E_BASE_URL=https://wsoft.space.
      name: "cutover",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos356-wsoft-space\.spec\.ts/,
    },
    {
      // WOS-360: the company-Supabase + company-S3 cutover check. Same
      // shape as "cutover" above — unauthenticated, REST login inside the
      // spec, only ever run explicitly via --project=wos360 with
      // E2E_BASE_URL=https://wsoft.space.
      name: "wos360",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos360-company-supabase\.spec\.ts/,
    },
    {
      // WOS-365: the media-prefix-backfill fix check. Same shape as "wos360"
      // above — unauthenticated, REST-only, only ever run explicitly via
      // --project=wos365 with E2E_BASE_URL=https://wsoft.space.
      name: "wos365",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos365-media-prefix\.spec\.ts/,
    },
    {
      // WOS-366: the domain-brand live cross-check against all five real
      // production hostnames. Same shape as "wos360"/"wos365" above —
      // unauthenticated, REST-only, only ever run explicitly via
      // --project=wos366 with E2E_BASE_URL=https://wsoft.space.
      name: "wos366",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos366-live-hosts\.spec\.ts/,
    },
    {
      // WOS-374: the wlabs.space live cross-check. Same shape as "wos366"
      // above — unauthenticated, REST-only, only ever run explicitly via
      // --project=wos374 with E2E_BASE_URL=https://wlabs.space.
      name: "wos374",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos374-wlabs-live\.spec\.ts/,
    },
    {
      // WOS-375: the Phase-3 performance/responsive/SEO audit matrix.
      // Unauthenticated like "qa" — no login attempt against whatever is
      // being measured. Unlike "qa" it is deliberately NOT gated on
      // E2E_BASE_URL: the before/after measurement runs against the local
      // `pnpm build && pnpm start` server this config already starts.
      name: "wos375",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos375-audit\.spec\.ts/,
    },
    {
      // WOS-382: the favicon fix matters specifically because Safari/iOS
      // ignore the SVG `icon` and fall back to the .ico — the "Chrome,
      // Safari, mobile" acceptance criterion isn't actually exercised
      // without a WebKit run. No storageState/dependency — the spec never
      // logs in. Runs in the default suite (part of every `pnpm exec
      // playwright test`), not gated behind an explicit --project flag.
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testMatch: /site-favicon\.spec\.ts/,
    },
    {
      name: "mobile-safari",
      use: { ...devices["iPhone 13"] },
      testMatch: /site-favicon\.spec\.ts/,
    },
    {
      // WOS-382: the post-deploy live favicon check. Same shape as "wos374"
      // above — unauthenticated, only ever run explicitly via
      // --project=wos382 with E2E_BASE_URL=https://wlabs.space.
      name: "wos382",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /wos382-live\.spec\.ts/,
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: "node e2e/fixtures/aisen-stub.mjs",
          url: `http://127.0.0.1:${AISEN_STUB_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          timeout: 15_000,
          env: {
            AISEN_STUB_PORT,
            // Fixture image URLs resolve to the app's own /site assets.
            AISEN_STUB_COVER_ORIGIN: baseURL,
            ...AISEN_ENV,
          },
        },
        {
          command: `pnpm build && pnpm start -p ${PORT}`,
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
          // NEXT_PUBLIC_SERVER_URL must equal the origin the browser drives:
          // Payload derives its CSRF origin allowlist from it, and a mismatch
          // 403s every admin write (the old "prod-only Save Draft" bug).
          env: { PORT, NEXT_PUBLIC_SERVER_URL: baseURL, ...AISEN_ENV },
        },
      ],
});
