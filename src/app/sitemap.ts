import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/auth";
import { listPublishedSites } from "@/server/queries/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sites = await listPublishedSites();
  return [
    { url: `${appUrl}/`, priority: 1 },
    { url: `${appUrl}/sign-up`, priority: 0.8 },
    { url: `${appUrl}/quote`, priority: 0.6 },
    ...sites.map((s) => ({ url: `${appUrl}/g/${s.slug}`, lastModified: s.updatedAt, priority: 0.6 })),
  ];
}
