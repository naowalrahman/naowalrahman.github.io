import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import { defineConfig } from "astro/config";
import icon from "astro-icon";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import rehypeMermaid from "rehype-mermaid";
import remarkMath from "remark-math";
import remarkRemoveComments from "remark-remove-comments";
import { SITE_URL } from "./src/config/site";
import seo from "./src/integrations/seo";
import rehypeTableScroll from "./src/lib/rehype-table-scroll";

export default defineConfig({
    site: SITE_URL,
    output: "static",
    // Pages are emitted as directories (blog/post/index.html), which GitHub Pages
    // serves at the trailing-slash URL; every internal link uses that form.
    trailingSlash: "always",
    build: { format: "directory" },
    markdown: {
        // Code is highlighted by rehype-highlight below, after Mermaid has taken its fences.
        syntaxHighlight: false,
        processor: unified({
            gfm: true,
            // Posts are typeset by hand (&ldquo;, &mdash;); leave authored punctuation alone.
            smartypants: false,
            // Author notes (<!-- ... -->) never reach readers.
            remarkPlugins: [remarkRemoveComments, remarkMath],
            rehypePlugins: [
                [
                    rehypeMermaid,
                    {
                        // Static SVG at build time: no Mermaid in the browser, readable without JS.
                        strategy: "inline-svg",
                        mermaidConfig: {
                            securityLevel: "strict",
                            // Plain SVG text instead of HTML in <foreignObject>, so labels
                            // don't depend on page CSS.
                            htmlLabels: false,
                            flowchart: { htmlLabels: false },
                            fontFamily: "Arial, Helvetica, sans-serif",
                            theme: "base",
                            // The site's light palette. Diagrams sit on a light surface in
                            // both themes (see src/styles/post.css).
                            themeVariables: {
                                background: "#ffffff",
                                primaryColor: "#f4f1fa",
                                primaryBorderColor: "#6d75bd",
                                primaryTextColor: "#2f2a42",
                                secondaryColor: "#f2ede4",
                                tertiaryColor: "#faf7f2",
                                lineColor: "#545c99",
                                textColor: "#2f2a42",
                            },
                        },
                    },
                ],
                rehypeKatex,
                rehypeHighlight,
                rehypeTableScroll,
            ],
        }),
    },
    // .mdx posts inherit the markdown processor above.
    integrations: [mdx(), icon(), seo()],
});
