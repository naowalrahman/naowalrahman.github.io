// Writes sitemap.xml and robots.txt after a build, listing exactly the pages the
// build emitted. Posts, drafts and routes therefore need no second list here:
// whatever src/pages and src/lib/posts.ts produce is what crawlers are told about.

import { writeFile } from "node:fs/promises";
import type { AstroIntegration } from "astro";
import { SITE_URL, canonicalUrl } from "../config/site";

/** Routes that render a page but are not documents anyone should land on. */
const UNLISTED: Record<string, true> = { "/404": true, "/500": true };

const XML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

export default function seo(): AstroIntegration {
    // Patterns of routes that render HTML pages (not endpoints or redirects), minus
    // error pages. Filled in before the build runs.
    let pagePatterns: RegExp[] = [];

    return {
        name: "seo",
        hooks: {
            "astro:routes:resolved": ({ routes }) => {
                pagePatterns = routes
                    .filter((route) => route.type === "page" && !UNLISTED[route.pattern])
                    .map((route) => route.patternRegex);
            },
            "astro:build:done": async ({ pages, dir, logger }) => {
                const urls = new Set<string>();
                for (const { pathname } of pages) {
                    // Build pathnames are relative ("" for the root, "blog/post/").
                    const path = `/${pathname}`.replace(/\/?$/, "/");
                    if (pagePatterns.some((pattern) => pattern.test(path))) {
                        urls.add(canonicalUrl(path));
                    }
                }

                const entries = [...urls]
                    .sort()
                    .map(
                        (url) =>
                            `  <url>\n    <loc>${url.replace(/[&<>"']/g, (c) => XML_ESCAPES[c] ?? c)}</loc>\n  </url>`,
                    );
                const sitemap =
                    `<?xml version="1.0" encoding="UTF-8"?>\n` +
                    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
                    `${entries.join("\n")}\n` +
                    `</urlset>\n`;
                const robots = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;

                await writeFile(new URL("sitemap.xml", dir), sitemap);
                await writeFile(new URL("robots.txt", dir), robots);
                logger.info(`sitemap.xml lists ${entries.length} pages`);
            },
        },
    };
}
