// The character grid ASCII scenes draw into: one glyph and one tone per cell.
// The same code draws a card's build-time frame and every frame in the browser.
import { hash } from "./random";

/** How a cell is coloured. Every tone but `muted` is a class styled in ProjectCard. */
export const TONE = {
    /** The plate's base colour. */
    muted: 0,
    /** Muted, half as strong: backdrops and far-away detail. */
    faint: 1,
    text: 2,
    /** The card's own colour. */
    tint: 3,
    /** The card's colour, half as strong. */
    dim: 4,
    accent: 5,
    rose: 6,
    mint: 7,
    honey: 8,
    /** A surface-coloured glyph on the card's colour: a cursor, a selected row. */
    invert: 9,
    /** Text on a light wash of the card's colour. */
    select: 10,
} as const;

export type Tone = (typeof TONE)[keyof typeof TONE];

const CLASS_NAMES = ["", "f", "x", "t", "d", "a", "r", "m", "h", "i", "s"] as const;

/** Tones that paint the cell's background, so even a blank cell shows them. */
function paintsBackground(tone: number): boolean {
    return tone >= TONE.invert;
}

export type BoxStyle = "light" | "round" | "heavy" | "double";

/** Corners (top left, top right, bottom left, bottom right), then horizontal and vertical edges. */
const BOXES: Record<BoxStyle, string> = {
    light: "┌┐└┘─│",
    round: "╭╮╰╯─│",
    heavy: "┏┓┗┛━┃",
    double: "╔╗╚╝═║",
};

/** Half-block glyphs by which halves are lit: bit 1 the top, bit 2 the bottom. */
const HALVES = [" ", "▀", "▄", "█"] as const;

/** Partial cells in eighths, for bars that grow smoothly rightward or upward. */
const EIGHTHS_RIGHT = " ▏▎▍▌▋▊▉█";
const EIGHTHS_UP = " ▁▂▃▄▅▆▇█";

/** Glyphs a cell flickers through while the scene decodes into view. */
const NOISE = "!<>-_\\/[]{}=+*^?#%&$";

const ESCAPES: Readonly<Record<string, string>> = { "<": "&lt;", ">": "&gt;", "&": "&amp;" };

export class Grid {
    readonly cols: number;
    readonly rows: number;
    /** How many times taller a cell is than it is wide (about 1.7): scale vertical distances by it to draw round shapes. */
    readonly aspect: number;
    private readonly glyphs: string[];
    private readonly tones: Uint8Array;

    constructor(cols: number, rows: number, aspect: number) {
        this.cols = cols;
        this.rows = rows;
        this.aspect = aspect;
        this.glyphs = Array.from({ length: cols * rows }, () => " ");
        this.tones = new Uint8Array(cols * rows);
    }

    clear(): void {
        this.glyphs.fill(" ");
        this.tones.fill(TONE.muted);
    }

    /** The index of the cell holding point (x, y), or -1 off the grid. */
    private index(x: number, y: number): number {
        const col = Math.floor(x);
        const row = Math.floor(y);
        if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return -1;
        return row * this.cols + col;
    }

    /** The glyph at (x, y); a space off the grid. */
    glyphAt(x: number, y: number): string {
        const i = this.index(x, y);
        return i < 0 ? " " : (this.glyphs[i] ?? " ");
    }

    /** Sets one cell; coordinates are floored and anything off the grid is dropped. */
    put(x: number, y: number, glyph: string, tone: Tone = TONE.muted): void {
        const i = this.index(x, y);
        if (i < 0) return;
        this.glyphs[i] = glyph;
        this.tones[i] = tone;
    }

    /** Recolours one cell, keeping its glyph. */
    paint(x: number, y: number, tone: Tone): void {
        const i = this.index(x, y);
        if (i >= 0) this.tones[i] = tone;
    }

    /** Writes `text` left to right from (x, y) and returns the column after it. */
    text(x: number, y: number, text: string, tone: Tone = TONE.muted): number {
        let col = Math.floor(x);
        for (const glyph of text) this.put(col++, y, glyph, tone);
        return col;
    }

    /** Writes `text` so it ends just before column `right`, and returns the column it starts at. */
    textRight(right: number, y: number, text: string, tone: Tone = TONE.muted): number {
        const start = Math.floor(right) - [...text].length;
        this.text(start, y, text, tone);
        return start;
    }

    fill(x: number, y: number, width: number, height: number, glyph: string, tone: Tone = TONE.muted): void {
        for (let row = Math.floor(y); row < Math.floor(y) + height; row++) {
            for (let col = Math.floor(x); col < Math.floor(x) + width; col++) this.put(col, row, glyph, tone);
        }
    }

    /** A horizontal run of `glyph` from column `x0` to `x1`, inclusive. */
    hline(x0: number, x1: number, y: number, glyph: string, tone: Tone = TONE.muted): void {
        for (let col = Math.floor(Math.min(x0, x1)); col <= Math.max(x0, x1); col++) this.put(col, y, glyph, tone);
    }

    /** A vertical run of `glyph` from row `y0` to `y1`, inclusive. */
    vline(x: number, y0: number, y1: number, glyph: string, tone: Tone = TONE.muted): void {
        for (let row = Math.floor(Math.min(y0, y1)); row <= Math.max(y0, y1); row++) this.put(x, row, glyph, tone);
    }

    /** A box outline covering `width` × `height` cells from (x, y), at least 2 × 2. */
    box(x: number, y: number, width: number, height: number, tone: Tone = TONE.muted, style: BoxStyle = "light"): void {
        const [topLeft, topRight, bottomLeft, bottomRight, horizontal, vertical] = [...BOXES[style]] as [
            string,
            string,
            string,
            string,
            string,
            string,
        ];
        const left = Math.floor(x);
        const top = Math.floor(y);
        const right = left + width - 1;
        const bottom = top + height - 1;
        for (let col = left + 1; col < right; col++) {
            this.put(col, top, horizontal, tone);
            this.put(col, bottom, horizontal, tone);
        }
        for (let row = top + 1; row < bottom; row++) {
            this.put(left, row, vertical, tone);
            this.put(right, row, vertical, tone);
        }
        this.put(left, top, topLeft, tone);
        this.put(right, top, topRight, tone);
        this.put(left, bottom, bottomLeft, tone);
        this.put(right, bottom, bottomRight, tone);
    }

    /**
     * Lights one half-cell "pixel": x in cells, y in half rows, so pixels are
     * about square. Pixels sharing a cell combine into ▀ ▄ █; the last tone wins.
     */
    pixel(x: number, y: number, tone: Tone = TONE.muted): void {
        const row = Math.floor(y);
        const i = this.index(x, row / 2);
        if (i < 0) return;
        const lit = HALVES.indexOf((this.glyphs[i] ?? " ") as (typeof HALVES)[number]);
        const half = (row & 1) === 0 ? 1 : 2;
        this.glyphs[i] = HALVES[(lit < 0 ? 0 : lit) | half] ?? "█";
        this.tones[i] = tone;
    }

    /** A bar `length` cells long (to the nearest eighth) growing right from (x, y). */
    barRight(x: number, y: number, length: number, tone: Tone = TONE.muted): void {
        const whole = Math.floor(Math.max(0, length));
        const part = Math.round((Math.max(0, length) - whole) * 8);
        for (let i = 0; i < whole; i++) this.put(x + i, y, "█", tone);
        if (part > 0) this.put(x + whole, y, EIGHTHS_RIGHT[part] ?? "█", tone);
    }

    /** A bar `height` rows tall (to the nearest eighth) growing up from the bottom of cell (x, y). */
    barUp(x: number, y: number, height: number, tone: Tone = TONE.muted): void {
        const whole = Math.floor(Math.max(0, height));
        const part = Math.round((Math.max(0, height) - whole) * 8);
        for (let i = 0; i < whole; i++) this.put(x, y - i, "█", tone);
        if (part > 0) this.put(x, y - whole, EIGHTHS_UP[part] ?? "█", tone);
    }

    /**
     * Lights the cells within `radius` columns of (x, y) in the card's colour,
     * and fills the blank ones with a lattice of dots, like a torch over graph paper.
     */
    spotlight(x: number, y: number, radius: number): void {
        const top = Math.max(0, Math.floor(y - radius / this.aspect));
        const bottom = Math.min(this.rows - 1, Math.ceil(y + radius / this.aspect));
        const left = Math.max(0, Math.floor(x - radius));
        const right = Math.min(this.cols - 1, Math.ceil(x + radius));
        for (let row = top; row <= bottom; row++) {
            for (let col = left; col <= right; col++) {
                const distance = Math.hypot(col + 0.5 - x, (row + 0.5 - y) * this.aspect) / radius;
                if (distance >= 1) continue;
                const i = row * this.cols + col;
                const tone = this.tones[i] ?? TONE.muted;
                if (this.glyphs[i] === " ") {
                    if (paintsBackground(tone) || (col & 1) === 1) continue;
                    this.glyphs[i] = "·";
                    this.tones[i] = distance < 0.55 ? TONE.dim : TONE.faint;
                } else if (tone === TONE.muted || tone === TONE.faint || tone === TONE.dim) {
                    this.tones[i] = distance < 0.6 ? TONE.tint : TONE.dim;
                }
            }
        }
    }

    /**
     * Decodes the frame into view: at `progress` 0 every cell is blank, and a
     * front sweeps left to right through flickering noise to the real glyphs by 1.
     * `frame` reseeds the flicker.
     */
    scramble(progress: number, frame: number): void {
        for (let row = 0; row < this.rows; row++) {
            for (let col = 0; col < this.cols; col++) {
                const i = row * this.cols + col;
                const tone = this.tones[i] ?? TONE.muted;
                if (this.glyphs[i] === " " && !paintsBackground(tone)) continue;
                const front = (col / this.cols) * 0.7 + hash(col, row) * 0.3;
                if (progress >= front) continue;
                if (progress < front - 0.3) {
                    this.glyphs[i] = " ";
                    this.tones[i] = TONE.muted;
                } else {
                    this.glyphs[i] = NOISE[Math.floor(hash(col, row, frame) * NOISE.length)] ?? "#";
                    this.tones[i] = progress > front - 0.1 ? TONE.tint : TONE.dim;
                }
            }
        }
    }

    /** The grid as rows of text, coloured with one span per run of a tone. */
    toHTML(): string {
        const lines: string[] = [];
        for (let row = 0; row < this.rows; row++) {
            let line = "";
            let open: number = TONE.muted;
            for (let col = 0; col < this.cols; col++) {
                const i = row * this.cols + col;
                const glyph = this.glyphs[i] ?? " ";
                let tone: number = this.tones[i] ?? TONE.muted;
                // A plain blank looks the same in any colour, so it joins the open run.
                if (glyph === " " && !paintsBackground(tone)) tone = paintsBackground(open) ? TONE.muted : open;
                if (tone !== open) {
                    if (open !== TONE.muted) line += "</span>";
                    if (tone !== TONE.muted) line += `<span class="${CLASS_NAMES[tone]}">`;
                    open = tone;
                }
                line += ESCAPES[glyph] ?? glyph;
            }
            if (open !== TONE.muted) line += "</span>";
            lines.push(line);
        }
        return lines.join("\n");
    }
}
