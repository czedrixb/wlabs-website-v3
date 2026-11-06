import type { MetadataRoute } from "next";
import { canonicalOrigin } from "@/lib/site/brand.server";

// WOS-366/WOS-374: per-request origin (see canonicalOrigin()'s own comment) —
// each of the six production hostnames points crawlers at its own brand's
// sitemap, never a cross-brand one.
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api"],
    },
    sitemap: `${await canonicalOrigin()}/sitemap.xml`,
  };
}
