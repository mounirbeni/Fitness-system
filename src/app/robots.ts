import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/auth";

/** Only the landing page, sign-up and the gyms' public pages are worth indexing. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/print/", "/invite/", "/onboarding", "/iclock/", "/kiosk", "/c/"] },
    sitemap: `${appUrl}/sitemap.xml`,
  };
}
