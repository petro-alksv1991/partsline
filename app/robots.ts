import { MetadataRoute } from "next";

const BASE_URL = "https://partsline.net";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/visquota",
          "/visquota/",
          "/account/",
          "/api/",
          "/cart",
          "/payment-status",
          "/login",
          "/register",
          "/forgot",
          "/reset-password",
          "/verify",
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
