// Big figures for a price or a running total, in the style of a seven-segment
// display drawn with heavy box-drawing strokes: each character stands 3 rows
// tall and 3 columns wide, about as slim as a printed digit.
import type { Grid, Tone } from "./grid";

/** Rows of each character, top to bottom. Spaces are left unpainted. */
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
    "0": ["┏━┓", "┃ ┃", "┗━┛"],
    "1": ["╺┓ ", " ┃ ", "╺┻╸"],
    "2": ["╺━┓", "┏━┛", "┗━╸"],
    "3": ["╺━┓", "╺━┫", "╺━┛"],
    "4": ["╻ ╻", "┗━┫", "  ╹"],
    "5": ["┏━╸", "┗━┓", "╺━┛"],
    "6": ["┏━╸", "┣━┓", "┗━┛"],
    "7": ["╺━┓", "  ┃", "  ╹"],
    "8": ["┏━┓", "┣━┫", "┗━┛"],
    "9": ["┏━┓", "┗━┫", "╺━┛"],
    D: ["┳━┓", "┃ ┃", "┻━┛"],
    L: ["╻  ", "┃  ", "┗━╸"],
    O: ["┏━┓", "┃ ┃", "┗━┛"],
    S: ["┏━╸", "┗━┓", "╺━┛"],
    $: ["┏╋╸", "┗╋┓", "╺╋┛"],
    ",": [" ", " ", "╻"],
    " ": [" ", " ", " "],
};

/** Rows a line of big text spans. */
export const BIG_HEIGHT = 3;

function glyph(letter: string): readonly string[] {
    return GLYPHS[letter] ?? GLYPHS[letter.toUpperCase()] ?? GLYPHS[" "] ?? [];
}

/** Columns `text` takes in the big font, with one blank column between characters. */
export function bigWidth(text: string): number {
    let width = 0;
    for (const letter of text) width += (glyph(letter)[0]?.length ?? 0) + 1;
    return Math.max(0, width - 1);
}

/**
 * Writes `text` in the big font with its top-left corner at (x, y) and returns
 * the column after it. Only rows in [`clipTop`, `clipBottom`) are drawn, so a
 * character can roll in and out of a window.
 */
export function bigText(
    grid: Grid,
    x: number,
    y: number,
    text: string,
    tone: Tone,
    clipTop = -Infinity,
    clipBottom = Infinity,
): number {
    let col = Math.floor(x);
    const top = Math.floor(y);
    for (const letter of text) {
        const rows = glyph(letter);
        rows.forEach((strokes, row) => {
            if (top + row < clipTop || top + row >= clipBottom) return;
            for (let i = 0; i < strokes.length; i++) {
                const stroke = strokes[i] ?? " ";
                if (stroke !== " ") grid.put(col + i, top + row, stroke, tone);
            }
        });
        col += (rows[0]?.length ?? 0) + 1;
    }
    return col - 1;
}
