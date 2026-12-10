// Feedforward network: MNIST inference, left to right. A test digit is
// handwritten into a 28 × 28 canvas, scanned row by row into the input layer,
// and an activation wave carries it through the hidden layers, its strongest
// connections lighting up as it goes, until the softmax bars settle on a
// prediction. A new digit arrives every few seconds; ten of them make the loop.
import { TONE, type Grid, type Tone } from "../grid";
import { hash, seeded } from "../random";
import type { Scene } from "../scene";

/** Points along an elliptical arc as a flat x, y list, from angle `from` to `to` (y points down). */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps: number): number[] {
    const points: number[] = [];
    for (let i = 0; i <= steps; i++) {
        const angle = from + ((to - from) * i) / steps;
        points.push(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle));
    }
    return points;
}

const TAU = Math.PI * 2;

/** Pen strokes for each digit as flat x, y lists in a unit square, y down, kept inside MNIST's centre box. */
const STROKES: readonly (readonly (readonly number[])[])[] = [
    [arc(0.5, 0.5, 0.22, 0.36, -Math.PI / 2, -Math.PI / 2 - TAU - 0.35, 22)],
    [[0.4, 0.26, 0.58, 0.13, 0.52, 0.5, 0.46, 0.87]],
    [[...arc(0.5, 0.31, 0.21, 0.18, -2.8, 0.75, 9), 0.28, 0.86, 0.77, 0.85]],
    [[...arc(0.48, 0.29, 0.19, 0.16, -2.7, Math.PI / 2, 9), ...arc(0.48, 0.66, 0.22, 0.2, -Math.PI / 2, 2.7, 10)]],
    [
        [0.34, 0.13, 0.27, 0.58, 0.78, 0.57],
        [0.65, 0.2, 0.62, 0.88],
    ],
    [[0.72, 0.14, 0.38, 0.14, 0.34, 0.45, ...arc(0.49, 0.65, 0.22, 0.22, -2.3, 2.6, 10)]],
    [[0.66, 0.12, 0.5, 0.22, 0.38, 0.4, ...arc(0.5, 0.68, 0.19, 0.19, Math.PI, -2.5, 11)]],
    [[0.25, 0.16, 0.76, 0.16, 0.6, 0.47, 0.46, 0.87]],
    [
        [
            ...arc(0.5, 0.3, 0.17, 0.16, -0.3, -Math.PI * 1.5, 9),
            ...arc(0.5, 0.67, 0.21, 0.2, -Math.PI / 2, Math.PI * 1.5, 14),
            0.67,
            0.24,
        ],
    ],
    [[...arc(0.47, 0.31, 0.19, 0.17, 0.25, 0.25 - TAU, 13), 0.65, 0.38, 0.6, 0.63, 0.55, 0.88]],
];

interface Sample {
    /** The digit's index in the MNIST test set. */
    readonly id: number;
    readonly digit: number;
    /** The probability the network gives the right answer. */
    readonly confidence: number;
}

// The first digits of the MNIST test set, plus a few further in to cover every class. The scrappier
// ones get a less confident answer.
const SAMPLES: readonly Sample[] = [
    { id: 0, digit: 7, confidence: 0.993 },
    { id: 1, digit: 2, confidence: 0.981 },
    { id: 2, digit: 1, confidence: 0.992 },
    { id: 3, digit: 0, confidence: 0.987 },
    { id: 4, digit: 4, confidence: 0.962 },
    { id: 7, digit: 9, confidence: 0.74 },
    { id: 8, digit: 5, confidence: 0.86 },
    { id: 18, digit: 3, confidence: 0.951 },
    { id: 11, digit: 6, confidence: 0.977 },
    { id: 61, digit: 8, confidence: 0.934 },
];

/** The digit each one is most often mistaken for. */
const LOOKALIKE = [6, 7, 7, 5, 9, 3, 0, 1, 3, 4] as const;

/** Seconds per digit, and when each step of its inference happens within them. */
const PERIOD = 3.6;
const RESET = 0.3;
const DRAW_START = 0.2;
const DRAW = 1.05;
const SCAN_START = 1.3;
const SCAN = 0.3;
const WAVE_START = 1.55;
const WAVE = 0.95;
const GROW_START = 2.4;
const GROW = 0.35;
const LAND = 2.75;
const FLASH = 0.45;
/** Pen travel, in unit-square lengths, spent lifting between strokes. */
const PEN_LIFT = 0.12;
/** How far behind the pen ink still glows wet. */
const WET = 0.22;

/** Field rows, softmax bar length and hidden columns, from most to least room. */
const LAYOUTS: readonly (readonly [number, number, number])[] = [
    [14, 14, 3],
    [14, 12, 3],
    [14, 10, 3],
    [12, 10, 3],
    [10, 10, 3],
    [10, 8, 3],
    [10, 8, 2],
    [10, 6, 2],
    [9, 6, 2],
    [10, 6, 1],
    [8, 6, 1],
    [8, 5, 1],
];
/** Columns between layers, at least and at most; the longest softmax bar; the history panel's width range. */
const MIN_GAP = 7;
const MAX_GAP = 16;
const MAX_BAR = 18;
const HISTORY_MIN = 26;
const HISTORY_MAX = 32;
/** How many incoming connections per node the faint mesh shows. */
const MESH_FAN_IN = 2.5;

/** Sizes of the layers a column can stand for: input, both hidden layers, output. */
const LAYER_SIZES = ["784", "128", "64", "10"] as const;
const ACCURACY = "97.49%";
/** Header layouts from fullest to sparest: how much of the left side shows, then whether the loss and sample id do. */
const HEADER_OPTIONS: readonly (readonly [number, boolean, boolean])[] = [
    [2, true, true],
    [1, true, true],
    [1, true, false],
    [1, false, true],
    [1, false, false],
    [0, false, true],
    [0, false, false],
];

function clamp01(t: number): number {
    return Math.min(1, Math.max(0, t));
}

function easeOut(t: number): number {
    return 1 - (1 - clamp01(t)) ** 3;
}

/** The node glyph for an activation: hollow, small, full. */
function nodeGlyph(activation: number): string {
    return activation >= 0.62 ? "●" : activation >= 0.3 ? "•" : "○";
}

interface Edge {
    readonly xs: Int16Array;
    readonly ys: Int16Array;
    readonly glyphs: readonly string[];
    /** Whether it feeds the winning output, which keeps it lit after the prediction lands. */
    readonly winning: boolean;
}

interface Prepared {
    /** Pen segments as x0, y0, x1, y1, pen distance at start, pen distance at end. */
    readonly segments: Float32Array;
    readonly segmentCount: number;
    readonly penLength: number;
    readonly thickness: number;
    readonly ink: Float32Array;
    /** Activations for input, both hidden layers and the softmax output. */
    readonly layers: readonly Float32Array[];
    readonly winner: number;
    readonly edges: readonly Edge[];
}

export const network: Scene = {
    poster: 3.3,
    create(grid: Grid) {
        const { cols, rows, aspect } = grid;
        const top = rows >= 13 ? 2 : 1;
        const bottom = rows - 2;
        const height = bottom - top + 1;

        // Pick the roomiest layout that fits, then hand any spare width to the bars and a history panel.
        let fieldRows = 8;
        let fieldCols = Math.round(8 * aspect);
        let bar = 5;
        let hidden = 1;
        let gap = MIN_GAP;
        let spare = 0;
        for (const [wantRows, wantBar, wantHidden] of LAYOUTS) {
            const r = Math.min(wantRows, height);
            const c = Math.round(r * aspect);
            const free = cols - 5 - c - (wantBar + 9);
            if (Math.floor(free / wantHidden) < MIN_GAP) continue;
            fieldRows = r;
            fieldCols = c;
            bar = wantBar;
            hidden = wantHidden;
            gap = Math.min(MAX_GAP, Math.floor(free / wantHidden));
            spare = free - gap * hidden;
            break;
        }
        const grow = Math.min(spare, MAX_BAR - bar);
        bar += Math.max(0, grow);
        spare -= Math.max(0, grow);
        const historyWidth = spare >= HISTORY_MIN + 3 ? Math.min(HISTORY_MAX, spare - 3) : 0;
        if (historyWidth > 0) spare -= historyWidth + 3;
        const offset = 1 + Math.floor(spare / 2);

        const fieldX = offset;
        const fieldY = top + Math.floor((height - fieldRows) / 2);
        // Columns stand for the last `hidden` of input, hidden 1, hidden 2, then the output.
        const firstLayer = 3 - hidden;
        const columnX: number[] = [];
        for (let i = 0; i <= hidden; i++) columnX.push(fieldX + fieldCols + 3 + i * gap);
        const firstX = columnX[0] ?? 0;
        const outX = columnX[hidden] ?? 0;
        const outY = top + Math.floor((height - 10) / 2);
        const barX = outX + 4;
        const historyX = cols - 1 - historyWidth;

        // Layer widths taper from the input like the real 784 → 128 → 64.
        const counts = [
            Math.min(12, Math.round(height * 0.75)),
            Math.max(4, Math.round(height * 0.55)),
            Math.max(3, Math.round(height * 0.4)),
            10,
        ];
        const nodeY = counts.map((count, layer) =>
            Array.from({ length: count }, (_, i) =>
                layer === 3 ? outY + i : Math.round(top + ((i + 0.5) * height) / count - 0.5),
            ),
        );
        const xOf = (layer: number): number => columnX[layer - firstLayer] ?? 0;

        // Fixed weights, so each digit lights its own pattern through the same network.
        const random = seeded(4977);
        const weights = counts.slice(1).map((count, i) => {
            const fanIn = counts[i] ?? 1;
            return Float32Array.from({ length: count * fanIn }, () => random() * 2 - 1);
        });

        /** Cells along a straight run from (x0, y0) to (x1, y1), ends excluded. */
        function trace(x0: number, y0: number, x1: number, y1: number): [Int16Array, Int16Array] {
            const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
            const xs = new Int16Array(Math.max(0, steps - 1));
            const ys = new Int16Array(Math.max(0, steps - 1));
            for (let step = 1; step < steps; step++) {
                xs[step - 1] = Math.round(x0 + ((x1 - x0) * step) / steps);
                ys[step - 1] = Math.round(y0 + ((y1 - y0) * step) / steps);
            }
            return [xs, ys];
        }

        // The faint mesh: a sample of the connections between drawn columns, plotted as dots into one cell list.
        const meshMask = new Uint8Array(cols * rows);
        for (let layer = firstLayer + 1; layer <= 3; layer++) {
            const from = nodeY[layer - 1] ?? [];
            const to = nodeY[layer] ?? [];
            const density = MESH_FAN_IN / from.length;
            from.forEach((y0, i) => {
                to.forEach((y1, j) => {
                    if (hash(layer, i, j) >= density) return;
                    const [xs, ys] = trace(xOf(layer - 1), y0, xOf(layer), y1);
                    for (let k = 0; k < xs.length; k++) meshMask[(ys[k] ?? 0) * cols + (xs[k] ?? 0)] = 1;
                });
            });
        }
        const mesh = Int32Array.from(Array.from(meshMask.keys()).filter((i) => meshMask[i] === 1));

        function prepare(sample: Sample, index: number): Prepared {
            const jitter = seeded(index * 131 + 7);
            const scale = 0.9 + jitter() * 0.14;
            const slant = (jitter() - 0.45) * 0.3;
            const shiftX = (jitter() - 0.5) * 0.06;
            const shiftY = (jitter() - 0.5) * 0.05;
            const strokes = STROKES[sample.digit] ?? [];
            const segmentCount = strokes.reduce((sum, stroke) => sum + stroke.length / 2 - 1, 0);
            const segments = new Float32Array(segmentCount * 6);
            let pen = 0;
            let s = 0;
            for (const stroke of strokes) {
                let px = 0;
                let py = 0;
                for (let i = 0; i < stroke.length; i += 2) {
                    const u = (stroke[i] ?? 0) - 0.5 + (jitter() - 0.5) * 0.025;
                    const v = (stroke[i + 1] ?? 0) - 0.5 + (jitter() - 0.5) * 0.025;
                    const x = 0.5 + u * scale - v * slant + shiftX;
                    const y = 0.5 + v * scale + shiftY;
                    if (i > 0) {
                        const length = Math.hypot(x - px, y - py);
                        segments.set([px, py, x, y, pen, pen + length], s * 6);
                        pen += length;
                        s++;
                    }
                    px = x;
                    py = y;
                }
                pen += PEN_LIFT;
            }
            const thickness = 0.68 + jitter() * 0.22;
            const drawn = {
                segments,
                segmentCount,
                penLength: pen - PEN_LIFT,
                thickness,
                ink: new Float32Array(fieldCols * fieldRows),
            };
            inkField(drawn, Infinity, drawn.ink, null);

            // Input nodes read horizontal bands of the canvas, so the scan lights them top to bottom.
            const inputs = new Float32Array(counts[0] ?? 0);
            inputs.forEach((_, i) => {
                const from = Math.floor((i * fieldRows) / inputs.length);
                const to = Math.max(from + 1, Math.floor(((i + 1) * fieldRows) / inputs.length));
                let sum = 0;
                for (let r = from; r < to; r++) {
                    for (let c = 0; c < fieldCols; c++) sum += drawn.ink[r * fieldCols + c] ?? 0;
                }
                inputs[i] = sum / ((to - from) * fieldCols);
            });
            // ReLU layers with a positive bias so most units fire. The bias scales with the input,
            // so every layer can be rescaled to peak at 1 afterwards without changing which units win.
            const layers = [inputs];
            for (let layer = 1; layer <= 2; layer++) {
                const previous = layers[layer - 1] ?? inputs;
                const w = weights[layer - 1] ?? new Float32Array();
                const out = new Float32Array(counts[layer] ?? 0);
                const bias = 0.35 * Math.hypot(...previous);
                for (let j = 0; j < out.length; j++) {
                    let sum = bias + (hash(sample.digit, j, layer) - 0.5) * 0.3 * bias;
                    for (let i = 0; i < previous.length; i++)
                        sum += (w[j * previous.length + i] ?? 0) * (previous[i] ?? 0);
                    out[j] = Math.max(0, sum);
                }
                layers.push(out);
            }
            for (const values of layers) {
                const max = Math.max(1e-6, ...values);
                values.forEach((value, i) => (values[i] = (value / max) ** 0.65));
            }

            const lookalike = LOOKALIKE[sample.digit] ?? 0;
            const runnerUp = (1 - sample.confidence) * (0.72 + hash(index, 3) * 0.15);
            const rest = 1 - sample.confidence - runnerUp;
            const probabilities = new Float32Array(10);
            let restWeight = 0;
            for (let d = 0; d < 10; d++) {
                if (d !== sample.digit && d !== lookalike) restWeight += hash(index, d, 9) ** 3;
            }
            for (let d = 0; d < 10; d++) {
                probabilities[d] =
                    d === sample.digit
                        ? sample.confidence
                        : d === lookalike
                          ? runnerUp
                          : (rest * hash(index, d, 9) ** 3) / restWeight;
            }
            layers.push(probabilities);

            // Light the strongest inputs into every node that fired.
            const edges: Edge[] = [];
            for (let layer = firstLayer + 1; layer <= 3; layer++) {
                const previous = layers[layer - 1] ?? inputs;
                const current = layers[layer] ?? inputs;
                const w = weights[layer - 1] ?? new Float32Array();
                for (let j = 0; j < current.length; j++) {
                    const activation = current[j] ?? 0;
                    const winning = layer === 3 && j === sample.digit;
                    const keep = winning ? 3 : activation >= 0.7 ? 2 : activation >= 0.35 ? 1 : 0;
                    const ranked = Array.from(previous, (a, i) => ({ i, c: a * (w[j * previous.length + i] ?? 0) }))
                        .sort((a, b) => b.c - a.c)
                        .slice(0, keep);
                    for (const { i } of ranked) {
                        const x0 = xOf(layer - 1);
                        const x1 = xOf(layer);
                        const y0 = nodeY[layer - 1]?.[i] ?? 0;
                        const y1 = nodeY[layer]?.[j] ?? 0;
                        const [xs, ys] = trace(x0, y0, x1, y1);
                        // Each cell leans the way the line steps next, so shallow lines read as stairs.
                        const glyphs = Array.from(xs, (x, k) => {
                            const dx = (xs[k + 1] ?? x1) - x;
                            const dy = (ys[k + 1] ?? y1) - (ys[k] ?? 0);
                            return dy === 0 ? "─" : dx === 0 ? "│" : dy > 0 ? "╲" : "╱";
                        });
                        edges.push({ xs, ys, glyphs, winning });
                    }
                }
            }
            return { ...drawn, layers, winner: sample.digit, edges };
        }

        /**
         * Rasterises the strokes up to pen distance `pen` with a soft round brush into `out`,
         * and marks in `wet` the cells within reach of the last stretch of the stroke.
         */
        function inkField(
            sample: Pick<Prepared, "segments" | "segmentCount" | "thickness">,
            pen: number,
            out: Float32Array,
            wet: Uint8Array | null,
        ): void {
            const { segments, segmentCount, thickness } = sample;
            for (let r = 0; r < fieldRows; r++) {
                const v = (r + 0.5) / fieldRows;
                for (let c = 0; c < fieldCols; c++) {
                    const u = (c + 0.5) / fieldCols;
                    let nearest = Infinity;
                    let nearestWet = Infinity;
                    for (let s = 0; s < segmentCount; s++) {
                        const start = segments[s * 6 + 4] ?? 0;
                        if (start >= pen) break;
                        const end = segments[s * 6 + 5] ?? 0;
                        const x0 = segments[s * 6] ?? 0;
                        const y0 = segments[s * 6 + 1] ?? 0;
                        const dx = (segments[s * 6 + 2] ?? 0) - x0;
                        const dy = (segments[s * 6 + 3] ?? 0) - y0;
                        const span = Math.max(1e-6, end - start);
                        const reach = Math.min(1, (pen - start) / span);
                        const lengthSquared = dx * dx + dy * dy || 1e-9;
                        const t = Math.min(reach, Math.max(0, ((u - x0) * dx + (v - y0) * dy) / lengthSquared));
                        const d = Math.hypot(u - x0 - dx * t, v - y0 - dy * t);
                        if (d < nearest) nearest = d;
                        if (wet !== null && end > pen - WET && d < nearestWet) nearestWet = d;
                    }
                    // Distances in rows, so the brush keeps its width in cells whatever the canvas size.
                    const i = r * fieldCols + c;
                    out[i] = clamp01((thickness - nearest * fieldRows) / 0.9 + 0.5);
                    if (wet !== null) wet[i] = nearestWet * fieldRows < thickness + 0.4 ? 1 : 0;
                }
            }
        }

        const prepared = SAMPLES.map(prepare);
        const liveInk = new Float32Array(fieldCols * fieldRows);
        const wet = new Uint8Array(fieldCols * fieldRows);

        // Header parts that fit, settled once so nothing shifts as the status changes.
        const shape = ` · ${LAYER_SIZES.join("→")}`;
        const leftWidths = [5, 5 + shape.length, 5 + shape.length + ` · acc ${ACCURACY}`.length];
        const [leftParts, showLoss, showId] = HEADER_OPTIONS.find(
            ([left, loss, id]) => (leftWidths[left] ?? 0) + 2 + (loss ? 20 : 8) + (id ? 7 : 0) <= cols - 2,
        ) ?? [0, false, false];

        function drawHeader(sample: Sample, result: Prepared, phase: number): void {
            const probability = result.layers[3]?.[result.winner] ?? 0;
            const id = showId ? `  #${String(sample.id).padStart(4, "0")}` : "";
            let status = phase < SCAN_START ? "reading" : "forward";
            if (phase >= LAND) status = `pred ${result.winner} ✓`;
            if (phase >= LAND && showLoss) status += `  loss ${(-Math.log(probability)).toFixed(3)}`;
            const statusX = grid.textRight(cols - 1, 0, status + id, TONE.faint);
            if (phase >= LAND) {
                grid.text(statusX, 0, "pred", TONE.muted);
                grid.put(statusX + 5, 0, String(result.winner), phase < LAND + FLASH ? TONE.invert : TONE.text);
                grid.put(statusX + 7, 0, "✓", TONE.mint);
            } else {
                grid.text(statusX, 0, status, TONE.dim);
            }
            let x = grid.text(1, 0, "mnist", TONE.tint);
            if (leftParts >= 1) x = grid.text(x, 0, shape, TONE.muted);
            if (leftParts >= 2) {
                x = grid.text(x, 0, " · acc ", TONE.muted);
                grid.text(x, 0, ACCURACY, TONE.text);
            }
            if (top === 2) grid.hline(0, cols - 1, 1, "─", TONE.faint);
        }

        function drawField(current: Prepared, previous: Prepared, phase: number): void {
            let ink = current.ink;
            let drawing = false;
            if (phase < RESET) {
                const fade = 1 - phase / RESET;
                previous.ink.forEach((value, i) => (liveInk[i] = value * fade * fade));
                ink = liveInk;
            } else if (phase < DRAW_START + DRAW) {
                const progress = clamp01((phase - DRAW_START) / DRAW);
                const pen = progress * progress * (3 - 2 * progress) * current.penLength;
                inkField(current, pen, liveInk, wet);
                ink = liveInk;
                drawing = true;
            }
            const scan = (phase - SCAN_START) / SCAN;
            const scanRow = scan >= 0 && scan < 1 ? Math.floor(scan * fieldRows) : -1;
            for (let r = 0; r < fieldRows; r++) {
                for (let c = 0; c < fieldCols; c++) {
                    const value = ink[r * fieldCols + c] ?? 0;
                    const x = fieldX + c;
                    const y = fieldY + r;
                    if (value < 0.08) {
                        if (r === scanRow) grid.put(x, y, "─", TONE.dim);
                        else if (c % 3 === 1 && r % 2 === 1) grid.put(x, y, "·", TONE.faint);
                        continue;
                    }
                    const glyph = value > 0.8 ? "█" : value > 0.55 ? "▓" : value > 0.3 ? "▒" : "░";
                    let tone: Tone = value > 0.55 ? TONE.text : value > 0.3 ? TONE.muted : TONE.faint;
                    if ((drawing && wet[r * fieldCols + c] === 1) || r === scanRow) tone = TONE.tint;
                    grid.put(x, y, glyph, tone);
                }
            }
            const right = fieldX + fieldCols - 1;
            const lower = fieldY + fieldRows - 1;
            grid.put(fieldX, fieldY, "┌", TONE.faint);
            grid.put(right, fieldY, "┐", TONE.faint);
            grid.put(fieldX, lower, "└", TONE.faint);
            grid.put(right, lower, "┘", TONE.faint);
        }

        /** When the activation wave passes column `x`. */
        function waveAt(x: number): number {
            return WAVE_START + ((x - firstX) / Math.max(1, outX - firstX)) * WAVE;
        }

        function drawNetwork(current: Prepared, previous: Prepared, phase: number): void {
            const resetting = phase < RESET;
            const shown = resetting ? previous : current;
            const fade = resetting ? 1 - phase / RESET : 1;
            const front = phase >= WAVE_START && phase < WAVE_START + WAVE + 0.2;
            const frontX = firstX + ((phase - WAVE_START) / WAVE) * (outX - firstX);

            for (const cell of mesh) {
                const x = cell % cols;
                const near = front && Math.abs(x - frontX) < 2.5;
                grid.put(x, (cell - x) / cols, "·", near ? TONE.dim : TONE.faint);
            }

            for (const edge of shown.edges) {
                if (resetting && fade < 0.5) break;
                for (let i = 0; i < edge.xs.length; i++) {
                    const x = edge.xs[i] ?? 0;
                    const age = resetting ? Infinity : phase - waveAt(x);
                    if (age < 0) break;
                    const lit = age < 0.3 || (edge.winning && phase >= LAND && phase < LAND + FLASH + 0.4);
                    if (age < 0.05) grid.put(x, edge.ys[i] ?? 0, "•", TONE.text);
                    else grid.put(x, edge.ys[i] ?? 0, edge.glyphs[i] ?? "·", lit ? TONE.tint : TONE.dim);
                }
            }

            // From the canvas into the first column: one feed per node, lit as the scan passes its band.
            const firstCount = counts[firstLayer] ?? 1;
            for (let layer = firstLayer; layer < 3; layer++) {
                const ys = nodeY[layer] ?? [];
                const x = xOf(layer);
                ys.forEach((y, i) => {
                    let litAt = waveAt(x);
                    if (layer === firstLayer) litAt = SCAN_START + ((i + 0.5) / firstCount) * SCAN;
                    let activation = (shown.layers[layer]?.[i] ?? 0) * fade;
                    const lit = resetting || phase >= litAt;
                    if (!lit) activation = 0;
                    if (layer === firstLayer) {
                        const fed = !resetting && phase >= litAt;
                        const feedTone = fed && phase - litAt < 0.4 ? TONE.tint : TONE.faint;
                        grid.hline(fieldX + fieldCols + 1, x - 1, y, fed ? "─" : "·", feedTone);
                    }
                    let tone: Tone = !lit ? TONE.faint : activation >= 0.62 ? TONE.tint : TONE.muted;
                    if (lit && !resetting && phase - litAt < 0.18) tone = TONE.text;
                    grid.put(x, y, nodeGlyph(activation), tone);
                });
            }
        }

        function drawOutputs(current: Prepared, previous: Prepared, phase: number): void {
            const resetting = phase < RESET * 2;
            const shown = resetting ? previous : current;
            const scale = resetting ? 1 - easeOut(phase / (RESET * 2)) : easeOut((phase - GROW_START) / GROW);
            const landed = !resetting && phase >= LAND;
            const flashing = landed && phase < LAND + FLASH;
            const nodeLit = resetting || phase >= waveAt(outX);
            const probabilities = shown.layers[3] ?? new Float32Array(10);
            for (let d = 0; d < 10; d++) {
                const y = outY + d;
                const p = (probabilities[d] ?? 0) * scale;
                const winner = d === shown.winner && (landed || resetting);
                const flash = winner && flashing;
                const activation = nodeLit ? (probabilities[d] ?? 0) * (resetting ? scale : 1) : 0;
                let nodeTone: Tone = !nodeLit ? TONE.faint : activation >= 0.62 ? TONE.tint : TONE.muted;
                if (nodeLit && !resetting && phase - waveAt(outX) < 0.18) nodeTone = TONE.text;
                grid.put(outX, y, nodeGlyph(activation), nodeTone);
                if (flash) grid.fill(outX + 2, y, bar + 7, 1, " ", TONE.invert);
                grid.put(outX + 2, y, String(d), flash || (winner && landed) ? TONE.invert : TONE.muted);
                if (!flash) for (let x = barX; x < barX + bar; x += 2) grid.put(x, y, "·", TONE.faint);
                const barTone: Tone = flash ? TONE.invert : winner ? TONE.tint : p > 0.05 ? TONE.dim : TONE.muted;
                grid.barRight(barX, y, p * bar, barTone);
                const probabilityTone: Tone = flash ? TONE.invert : winner ? TONE.text : TONE.faint;
                grid.text(barX + bar + 1, y, p.toFixed(2), probabilityTone);
            }
        }

        function drawLabels(): void {
            const y = rows - 1;
            const canvas = "28×28";
            grid.text(fieldX + Math.floor((fieldCols - canvas.length) / 2), y, canvas, TONE.faint);
            for (let layer = firstLayer; layer < 3; layer++) {
                const label = LAYER_SIZES[layer] ?? "";
                grid.text(xOf(layer) - Math.floor((label.length - 1) / 2), y, label, TONE.faint);
            }
            grid.text(outX, y, "softmax", TONE.faint);
        }

        /** Recent predictions, newest first, when there's width to spare. */
        function drawHistory(index: number, phase: number): void {
            const right = historyX + historyWidth;
            const barLength = historyWidth - 21;
            grid.text(historyX, top, "test set", TONE.muted);
            grid.textRight(right, top, "10,000", TONE.faint);
            grid.hline(historyX, right - 1, top + 1, "─", TONE.faint);
            const newest = phase >= LAND ? 0 : 1;
            for (let row = top + 2, back = newest; row <= bottom && back < SAMPLES.length; row++, back++) {
                const sample = SAMPLES[(((index - back) % SAMPLES.length) + SAMPLES.length) % SAMPLES.length];
                if (sample === undefined) continue;
                const fresh = back === 0 && phase < LAND + 0.9;
                if (fresh) grid.fill(historyX, row, historyWidth, 1, " ", TONE.select);
                const tone: Tone = fresh ? TONE.select : TONE.muted;
                let x = grid.text(historyX, row, `#${String(sample.id).padStart(4, "0")}`, fresh ? tone : TONE.faint);
                x = grid.text(x + 2, row, `${sample.digit} → ${sample.digit}`, tone);
                // Lines rather than blocks, which would merge with the rows above and below.
                const filled = Math.round(sample.confidence * barLength);
                grid.hline(x + 2, x + 1 + barLength, row, "─", fresh ? tone : TONE.faint);
                grid.hline(x + 2, x + 1 + filled, row, "━", fresh ? tone : TONE.dim);
                grid.textRight(right - 2, row, sample.confidence.toFixed(2), fresh ? tone : TONE.faint);
                grid.put(right - 1, row, "✓", fresh ? tone : TONE.mint);
            }
        }

        return (time) => {
            const cycle = Math.floor(time / PERIOD);
            const phase = time - cycle * PERIOD;
            const index = ((cycle % SAMPLES.length) + SAMPLES.length) % SAMPLES.length;
            const sample = SAMPLES[index];
            const current = prepared[index];
            const previous = prepared[(index + SAMPLES.length - 1) % SAMPLES.length];
            if (sample === undefined || current === undefined || previous === undefined) return;
            drawHeader(sample, current, phase);
            drawNetwork(current, previous, phase);
            drawField(current, previous, phase);
            drawOutputs(current, previous, phase);
            drawLabels();
            if (historyWidth > 0) drawHistory(index, phase);
        };
    },
};
