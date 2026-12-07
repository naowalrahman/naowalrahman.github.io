export const ROOT_DOMAIN = "naowalrahman.com";

// Canonical origin, no trailing slash. Every indexable URL is built from this
// so the sitemap, the <link rel="canonical"> tags, and the deployed CNAME all
// agree on one host.
export const SITE_URL = `https://${ROOT_DOMAIN}`;

export const SITE_NAME = "Naowal's Corner";

export const SITE_DESCRIPTION =
    "Naowal Rahman — CS & applied math student at Columbia, ML researcher, and avid Linux user. Projects, writing, and more.";

export const AUTHOR = "Naowal Rahman";

/** Joins a page title with the site name, or returns the site name alone. */
export function pageTitle(title?: string): string {
    return title ? `${title} · ${SITE_NAME}` : SITE_NAME;
}

/**
 * Every page is emitted as a directory (`blog/post/index.html`), which GitHub
 * Pages serves at the trailing-slash path and 301s the slashless one. The
 * canonical URL — and the sitemap entry, which uses this same function — must
 * name the 200, not the redirect.
 */
export function canonicalUrl(pathname: string): string {
    const leading = pathname.startsWith("/") ? pathname : `/${pathname}`;
    const path = leading.endsWith("/") ? leading : `${leading}/`;
    return `${SITE_URL}${path}`;
}
