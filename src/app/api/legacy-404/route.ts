import { readFile } from "node:fs/promises";
import path from "node:path";

// WOS-372: v2's own 404 page, returned with a real 404 status.
//
// next.config.ts rewrites unmatched UEducation paths here. Two things rule
// out the simpler options:
//
//   - `fallback` rewrites never run for these paths. V3's /[locale] and
//     /[locale]/[...rest] are dynamic routes, which resolve at step 7 of the
//     routing pipeline and 404 there (dynamicParams is false, so anything
//     that is not ko/en is rejected) — before `fallback` at step 8 is ever
//     consulted. So the rewrite has to be in beforeFiles.
//   - A beforeFiles rewrite straight to /legacy/404.html would serve the
//     right page with HTTP 200, because public/ files are served as-is. That
//     is a soft 404: crawlers index it as a real page. Reading the file here
//     keeps v2's markup and sets the status correctly.
//
// public/ ships with the standalone output (bitbucket-pipelines.yml copies it
// into output-new/, next to server.js, which is also the process cwd), so no
// outputFileTracingIncludes entry is needed.
export const dynamic = "force-dynamic";

const FILE = path.join(process.cwd(), "public", "legacy", "404.html");

export async function GET() {
  try {
    const html = await readFile(FILE, "utf8");
    return new Response(html, {
      status: 404,
      headers: {
        "content-type": "text/html; charset=utf-8",
        // Same reasoning as the Vary rule in next.config.ts: this body is
        // host-specific and Next emits no Vary of its own for that.
        vary: "X-Forwarded-Host",
      },
    });
  } catch {
    // The snapshot has not been packed — fall back to a bare 404 rather than
    // a 500, so an unpacked checkout still behaves sanely.
    return new Response("Not Found", { status: 404 });
  }
}
