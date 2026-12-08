# naowalrahman.github.io

This is my personal website/portfolio and blog where I post things :)

It's a static site built with [Astro](https://astro.build) and strict TypeScript: every page is plain HTML and CSS, with a few small scripts that enhance the menu, the theme toggle and the home page tabs. I hope you enjoy browsing through this code. Feel free to make a suggestion via the issues tab if you see any improvements that can be made!

## Development

Use Node 24 (see `.nvmrc`) and npm.

```sh
npm ci
npx playwright install chromium  # headless Chromium renders Mermaid diagrams at build time
npm run dev       # dev server at http://localhost:4321
npm run check     # astro check: TypeScript and .astro diagnostics
npm run build     # static site in dist/, including sitemap.xml and robots.txt
npm run preview   # serve dist/ locally
npm run format    # Prettier (leaves Markdown prose alone)
```

## Writing a blog post

Every file in `src/posts/content/` is a post, and its filename is the URL: `my-post.md` becomes `/blog/my-post/`. Filenames use lowercase letters, digits and single hyphens. Start the file with frontmatter:

```yaml
---
title: My Post Title # required
date: 2026-07-10 # required, YYYY-MM-DD
subtitle: An italic line under the title; `backticks` become inline code.
description: A one-liner for the blog list and search results.
draft: true # true or false, unquoted; defaults to false
---
```

Drafts never reach the built site: no page, no blog list entry, no sitemap line. A post that breaks the rules above (a missing or blank title, a date that isn't a real `YYYY-MM-DD` day, `draft: "true"` in quotes, or a `.md` and `.mdx` sharing a name) stops the build with an error naming the file. One YAML quirk to know: an _unquoted_ impossible date such as `2026-02-30` is turned into a valid date by the YAML parser before the site sees it, so double-check dates you type by hand.

### Markdown (`.md`)

Plain Markdown is enough for almost everything:

- GitHub-flavored Markdown: tables, task lists, footnotes, strikethrough.
- Math with `$inline$` and `$$` display blocks (KaTeX, rendered at build time).
- Fenced code blocks with a language, syntax highlighted at build time.
- Ordinary HTML you write yourself, such as `<details>` or an inline `<svg>`.
- ` ```mermaid ` fences, drawn as static, accessible SVG at build time. Give each diagram an `accTitle:` and `accDescr:` line. A diagram with a syntax error fails the build.
- `<!-- comments -->` are author notes: they are stripped and never reach readers.

### MDX (`.mdx`)

Use `.mdx` when a post needs a component. Anything under `src/` can be imported with the `@/` alias, for example `import WaveFigure from "@/components/figures/WaveFigure.astro";`. MDX is compiled like the rest of the site's code, so only use it for content you write yourself. HTML comments aren't valid in MDX; use `{/* ... */}` instead.

`src/components/figures/WaveFigure.astro` is the pattern for an interactive figure: it renders a complete static figure, and a small script, scoped to each instance, reveals and wires up its controls.

### Start from an example

The two files in `examples/` are complete posts to copy. They live outside `src/posts/content/`, so they're never published by accident, and they start as drafts.

1. Copy one in, naming it after the URL you want:

    ```sh
    cp examples/diagram-post.md src/posts/content/my-new-post.md   # Markdown, HTML, SVG, Mermaid, code
    cp examples/rich-post.mdx   src/posts/content/my-new-post.mdx  # MDX with an interactive figure
    ```

2. Edit the title, date and body, then preview the draft with `npm run dev` at <http://localhost:4321/blog/my-new-post/>. Only the dev server renders drafts; the page is marked "Draft" and kept out of the blog list.
3. To publish, change `draft: true` to `draft: false`, run `npm run check && npm run build`, then commit and push to `master`.

## Deployment

`.github/workflows/deploy.yml` type-checks and builds every pull request and every push to `master`. Only a successful push to `master` publishes: the checked `dist/` is uploaded as an artifact, and a separate job pushes it to the `gh-pages` branch, which GitHub Pages serves at the domain in `public/CNAME`.

## Structure

```
 .
├──  astro.config.ts             # static output, Markdown/MDX pipeline, integrations
├──  examples/                   # copyable example posts (not published)
├──  public/                     # copied as-is: CNAME, favicon, Search Console file, post images
└──  src
    ├──  config/site.ts          # site name, descriptions, canonical URLs
    ├──  content.config.ts       # the blog collection and its frontmatter schema
    ├──  layouts/SiteLayout.astro  # the document: head, theme bootstrap, nav, footer
    ├──  components/             # Navbar, HeroCurves, ProjectCard, Icon, figures/
    ├──  icons/                  # custom SVGs for <Icon name="file-name">, when no Iconify set has one
    ├──  pages/                  # /, /projects/, /blog/, /blog/<slug>/, 404
    ├──  lib/posts.ts            # which posts exist, in what order
    ├──  integrations/seo.ts     # sitemap.xml + robots.txt from the emitted pages
    ├──  data/projects.ts        # project cards
    ├──  styles/                 # design tokens and global styles; post prose styles
    └──  posts/content/          # blog posts (.md / .mdx)
```

## Credits

Icons are inlined at build time by [astro-icon](https://github.com/natemoo-re/astro-icon) from the `@iconify-json/*` packages: [Font Awesome Free](https://fontawesome.com/license/free) (CC BY 4.0), the [bookshelf](https://game-icons.net/1x1/delapouite/bookshelf.html) icon by Delapouite from Game-icons.net (CC BY 3.0), [Feather](https://feathericons.com) (MIT), and [Simple Icons](https://simpleicons.org) (CC0; brand logos remain their owners' trademarks).
