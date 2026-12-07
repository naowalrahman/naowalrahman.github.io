export interface TextSegment {
    readonly code: boolean;
    readonly text: string;
}

/**
 * Splits plain text on backticks the way a subtitle reads: each backtick pair
 * wraps inline code, and a final backtick without a partner stays a literal
 * character along with the text after it.
 *
 * `Did someone run \`chmod 444\`?` → text, code("chmod 444"), text("?")
 */
export function inlineCodeSegments(text: string): TextSegment[] {
    const parts = text.split("`");
    const segments: TextSegment[] = [];
    const pushText = (value: string): void => {
        const previous = segments.at(-1);
        if (previous && !previous.code) {
            segments[segments.length - 1] = { code: false, text: previous.text + value };
        } else if (value) {
            segments.push({ code: false, text: value });
        }
    };

    parts.forEach((part, index) => {
        const opened = index % 2 === 1;
        if (!opened) {
            pushText(part);
        } else if (index < parts.length - 1 && part) {
            segments.push({ code: true, text: part });
        } else {
            // Unpaired (or empty) — keep the backticks as written.
            pushText(index < parts.length - 1 ? `\`${part}\`` : `\`${part}`);
        }
    });

    return segments;
}
