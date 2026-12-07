import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { parseCalendarDate } from "./lib/dates";

/** A YAML date (`date: 2026-12-04`) or a quoted ISO date-only string, as a UTC midnight `Date`. */
const calendarDate = z.union([z.date(), z.string()]).transform((value, ctx) => {
    const date = parseCalendarDate(value);
    if (!date) {
        ctx.addIssue({
            code: "custom",
            message: "Expected a calendar date written as YYYY-MM-DD (no time of day).",
        });
        return z.NEVER;
    }
    return date;
});

const blog = defineCollection({
    loader: glob({
        // Flat on purpose: the filename (minus extension) is the post's URL slug.
        pattern: "*.{md,mdx}",
        base: "./src/posts/content",
        // Keep the extension in the ID so `post.md` and `post.mdx` stay two distinct
        // entries; src/lib/posts.ts then refuses to publish both under one slug.
        generateId: ({ entry }) => entry,
    }),
    schema: z.object({
        title: z.string().refine((title) => title.trim().length > 0, "Title must not be blank."),
        date: calendarDate,
        description: z.string().optional(),
        subtitle: z.string().optional(),
        draft: z.boolean().default(false),
        // Accepted for old posts; math renders whenever a post contains it.
        math: z.boolean().optional(),
    }),
});

export const collections = { blog };
