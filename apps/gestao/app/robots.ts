import type { MetadataRoute } from "next";

/** App interno: nada para buscadores. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
