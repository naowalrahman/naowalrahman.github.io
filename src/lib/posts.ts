import { getCollection, type CollectionEntry } from "astro:content";

export type PostEntry = CollectionEntry<"blog">;

export interface Post {
    /** URL segment: `/blog/<slug>/`. */
    readonly slug: string;
    readonly entry: PostEntry;
}

export interface ListPostsOptions {
    /** Include drafts. Only `astro dev` previews should ask for them. */
    readonly includeDrafts?: boolean;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function sourceName(entry: PostEntry): string {
    return entry.filePath ?? entry.id;
}

/** `wsb-vision.md` → `wsb-vision`. Throws for filenames that can't be a clean URL. */
function slugOf(entry: PostEntry): string {
    const slug = entry.id.replace(/\.[^.]+$/, "");
    if (!SLUG.test(slug)) {
        throw new Error(
            `${sourceName(entry)}: post filenames become URLs, so they must be lowercase letters, digits and single hyphens (like my-post.md).`,
        );
    }
    return slug;
}

/**
 * The one place that decides which posts exist: the blog index, every post
 * route and (through the emitted pages) the sitemap all derive from this list.
 * Newest first; posts sharing a date fall back to slug order.
 */
export async function listPosts({ includeDrafts = false }: ListPostsOptions = {}): Promise<Post[]> {
    const entries = await getCollection("blog");

    const claimed = new Map<string, PostEntry>();
    const posts = entries.map((entry): Post => {
        const slug = slugOf(entry);
        const other = claimed.get(slug);
        // Checked before drafts are filtered: a draft must not shadow or be shadowed later.
        if (other) {
            throw new Error(
                `${sourceName(other)} and ${sourceName(entry)} would both publish /blog/${slug}/. Rename or remove one.`,
            );
        }
        claimed.set(slug, entry);
        return { slug, entry };
    });

    return posts
        .filter((post) => includeDrafts || !post.entry.data.draft)
        .sort(
            (a, b) =>
                b.entry.data.date.getTime() - a.entry.data.date.getTime() ||
                (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0),
        );
}
