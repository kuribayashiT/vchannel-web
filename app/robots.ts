import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "ClaudeBot",
  "Claude-SearchBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
];

const DISALLOW = ["/api/", "/settings", "/favorites", "/admin", "/chat?"];

/** Googlebot にだけ共有画像（動的 OGP 画像）をクロールさせない。 */
const GOOGLEBOT_DISALLOW = [...DISALLOW, "/vtuber/*/opengraph-image"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Googlebot は自分専用のグループがあると "*" を読まないため、DISALLOW を必ず含める
      { userAgent: "Googlebot", allow: "/", disallow: GOOGLEBOT_DISALLOW },
      { userAgent: "*", allow: "/", disallow: DISALLOW },
      ...AI_BOTS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: DISALLOW,
      })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
