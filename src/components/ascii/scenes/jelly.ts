// Soft body: a jelly block of 20 point masses joined by 77 springs, stepped
// with Newton's laws 240 times a simulated second. It drops in spinning from
// above, slams down, squashes, bounces and wobbles still; pressed down and let
// go, it hops and flips; pressed again, it's launched out of the top, and the
// next block drops in. Pointing at the block pokes it.
import { TONE, type Grid, type Tone } from "../grid";
import type { Scene } from "../scene";

/** Nodes across and up, their spacing (m) and mass (kg). */
const ACROSS = 5;
const UP = 4;
const NODES = ACROSS * UP;
const SPACING = 0.25;
const MASS = 0.1;
const WIDTH = (ACROSS - 1) * SPACING;
const HEIGHT = (UP - 1) * SPACING;

/**
 * Spring stiffness (N/m) between neighbours, across each cell's diagonals and
 * skipping a node, and the dashpot damping in every spring (N·s/m).
 */
const STIFFNESS = 100;
const SHEAR_STIFFNESS = 120;
const BEND_STIFFNESS = 50;
const DAMPING = 1.4;
const GRAVITY = 9.81;
const FRICTION = 0.12;
/** A little air drag, per second, so a block left alone still settles. */
const DRAG = 0.04;

const STEPS_PER_SECOND = 240;
const DT = 1 / STEPS_PER_SECOND;
/** Simulated seconds per real second: slightly slow motion, so the wobble reads at 30 frames a second. */
const SPEED = 0.8;
/** The steps of a catch-up the pointer acts on: a frame's worth or so, never a replayed past. */
const POKE_STEPS = 12;

/** The script, in simulated seconds: two presses, the first ending in a hop and the second in a launch. */
const HOP_PRESS = 2.3;
const HOP = 2.65;
const LAUNCH_PRESS = 4.5;
const LAUNCH = 4.9;
/** One block's life; it is out of sight above the screen by then. */
const LIFE = 5.45;
const PERIOD = LIFE / SPEED;
const PRESS_FORCE = 30;
const PRESSES = [
    [HOP_PRESS, HOP],
    [LAUNCH_PRESS, LAUNCH],
] as const;

/**
 * The toss, from above the top of every plate so it starts out of sight: centre
 * height (m), velocity (m/s), angle (rad) and spin (rad/s).
 */
const TOSS = { height: 2.4, vx: 0.6, vy: 0.5, angle: 1.7, spin: -2 } as const;
/** Velocity (m/s) and spin (rad/s) added on release: a hop with a half flip, then a launch out of the top. */
const HOP_KICK = { vx: 0, vy: 3.2, spin: 4.6 } as const;
const LAUNCH_KICK = { vx: 0.8, vy: 7.6, spin: -3 } as const;

/** Steps between samples of the centre of mass for its trail, and of kinetic energy for the sparkline. */
const TRAIL_EVERY = 4;
const TRAIL = 72;
const SPARK_EVERY = 30;
const SPARK = 24;
const SPARK_GLYPHS = " ▁▂▃▄▅▆▇█";
/** The kinetic energy (J) that fills the sparkline. */
const SPARK_FULL = 30;
/** The energy (J) at the top of the plot; the launch runs off it, as the block runs off the screen. */
const CHART_FULL = 60;

const DUST = 6;
const DUST_LIFE = 0.55;

/** Nodes around the outside, counterclockwise from the bottom left. */
const RING: readonly number[] = [
    ...Array.from({ length: ACROSS }, (_, c) => c),
    ...Array.from({ length: UP - 2 }, (_, r) => (r + 1) * ACROSS + ACROSS - 1),
    ...Array.from({ length: ACROSS }, (_, c) => (UP - 1) * ACROSS + ACROSS - 1 - c),
    ...Array.from({ length: UP - 2 }, (_, r) => (UP - 2 - r) * ACROSS),
];

/** The four sides as node lists, so a press bears down on whichever is on top. */
const SIDES: readonly (readonly number[])[] = [
    Array.from({ length: ACROSS }, (_, c) => c),
    Array.from({ length: ACROSS }, (_, c) => (UP - 1) * ACROSS + c),
    Array.from({ length: UP }, (_, r) => r * ACROSS),
    Array.from({ length: UP }, (_, r) => r * ACROSS + ACROSS - 1),
];

interface Spring {
    readonly a: number;
    readonly b: number;
    readonly rest: number;
    readonly stiffness: number;
    /** Between neighbours along the grid, so drawn; shear and bend springs are felt, not drawn. */
    readonly structural: boolean;
    readonly outer: boolean;
}

function buildSprings(): Spring[] {
    const springs: Spring[] = [];
    const outerPairs = new Set<string>();
    RING.forEach((node, i) => {
        const next = RING[(i + 1) % RING.length] ?? 0;
        outerPairs.add(`${Math.min(node, next)}-${Math.max(node, next)}`);
    });
    const add = (a: number, b: number, stiffness: number, structural: boolean): void => {
        springs.push({
            a,
            b,
            rest: SPACING * Math.hypot((b % ACROSS) - (a % ACROSS), Math.floor(b / ACROSS) - Math.floor(a / ACROSS)),
            stiffness,
            structural,
            outer: outerPairs.has(`${Math.min(a, b)}-${Math.max(a, b)}`),
        });
    };
    for (let r = 0; r < UP; r++) {
        for (let c = 0; c < ACROSS; c++) {
            const i = r * ACROSS + c;
            if (c + 1 < ACROSS) add(i, i + 1, STIFFNESS, true);
            if (r + 1 < UP) add(i, i + ACROSS, STIFFNESS, true);
            if (c + 1 < ACROSS && r + 1 < UP) {
                add(i, i + ACROSS + 1, SHEAR_STIFFNESS, false);
                add(i + 1, i + ACROSS, SHEAR_STIFFNESS, false);
            }
            // Skipping a node, so a row or column can bend but not fold back on itself.
            if (c + 2 < ACROSS) add(i, i + 2, BEND_STIFFNESS, false);
            if (r + 2 < UP) add(i, i + 2 * ACROSS, BEND_STIFFNESS, false);
        }
    }
    return springs;
}

const SPRINGS = buildSprings();
const QUADS: readonly (readonly [number, number, number, number])[] = Array.from(
    { length: (ACROSS - 1) * (UP - 1) },
    (_, q) => {
        const i = Math.floor(q / (ACROSS - 1)) * ACROSS + (q % (ACROSS - 1));
        return [i, i + 1, i + ACROSS + 1, i + ACROSS] as const;
    },
);
const QUAD_AREA = SPACING * SPACING;

export const jelly: Scene = {
    poster: 0.95,
    create(grid: Grid) {
        const { cols, rows, aspect } = grid;

        // Rows from the top: a HUD line, the air, the floor, a ruler under it, a status line.
        const status = cols >= 64 && rows >= 13;
        const ruler = rows >= 15;
        const floorRow = rows - 1 - (status ? 1 : 0) - (ruler ? 1 : 0);
        const air = floorRow - 1;
        // The block comes to rest on its short side, about half the plate tall; cells kept square.
        const scaleY = Math.min(rows * 0.5, air * 0.66) / WIDTH;
        const scaleX = scaleY * aspect;
        const ceiling = air / scaleY;
        // Wide plates plot the energy on the right, clear of where the block flies.
        const chartWidth = cols >= 88 && rows >= 13 ? Math.max(24, Math.min(56, cols - 70)) : 0;
        const chartLeft = cols - chartWidth;
        const chartKinetic = new Float64Array(chartWidth);
        const chartTotal = new Float64Array(chartWidth);
        // Where the screen's left edge sits in the world (m), settled once the block's life is known.
        let cameraX = 0;

        const x = new Float64Array(NODES);
        const y = new Float64Array(NODES);
        const vx = new Float64Array(NODES);
        const vy = new Float64Array(NODES);
        const fx = new Float64Array(NODES);
        const fy = new Float64Array(NODES);
        const cellX = new Float64Array(NODES);
        const cellY = new Float64Array(NODES);
        const trail = new Float64Array(TRAIL * 2);
        const spark = new Float64Array(SPARK);
        const sparkTail = new Float64Array(SPARK);
        const dust = new Float64Array(DUST * 3);
        let dustNext = 0;
        let lastDust = -1;
        let sparkPeak = 0;
        let life = -1;
        let step = 0;
        let pointing = false;
        let pokeX = 0;
        let pokeY = 0;

        function reset(): void {
            const { angle, spin } = TOSS;
            const comY = TOSS.height;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            for (let i = 0; i < NODES; i++) {
                const rx = (i % ACROSS) * SPACING - WIDTH / 2;
                const ry = Math.floor(i / ACROSS) * SPACING - HEIGHT / 2;
                const ox = rx * cos - ry * sin;
                const oy = rx * sin + ry * cos;
                x[i] = ox;
                y[i] = comY + oy;
                vx[i] = TOSS.vx - spin * oy;
                vy[i] = TOSS.vy + spin * ox;
            }
            trail.fill(Number.NaN);
            spark.set(sparkTail);
            dust.fill(-10);
            dustNext = 0;
            lastDust = -1;
            sparkPeak = 0;
            step = 0;
        }

        /** Adds a velocity to every node: a shove through the centre, plus a spin about it. */
        function kick({ vx: dvx, vy: dvy, spin }: { vx: number; vy: number; spin: number }): void {
            const [comX, comY] = centre();
            for (let i = 0; i < NODES; i++) {
                vx[i] = (vx[i] ?? 0) + dvx - spin * ((y[i] ?? 0) - comY);
                vy[i] = (vy[i] ?? 0) + dvy + spin * ((x[i] ?? 0) - comX);
            }
        }

        /** The side facing up, whichever way the block has landed. */
        function upperSide(): readonly number[] {
            let best = SIDES[0] ?? [];
            let bestHeight = -Infinity;
            for (const side of SIDES) {
                let height = 0;
                for (const i of side) height += y[i] ?? 0;
                height /= side.length;
                if (height > bestHeight) {
                    bestHeight = height;
                    best = side;
                }
            }
            return best;
        }

        const com: [number, number] = [0, 0];
        function centre(): [number, number] {
            let sx = 0;
            let sy = 0;
            for (let i = 0; i < NODES; i++) {
                sx += x[i] ?? 0;
                sy += y[i] ?? 0;
            }
            com[0] = sx / NODES;
            com[1] = sy / NODES;
            return com;
        }

        function kinetic(): number {
            let energy = 0;
            for (let i = 0; i < NODES; i++) energy += (vx[i] ?? 0) ** 2 + (vy[i] ?? 0) ** 2;
            return 0.5 * MASS * energy;
        }

        /** How hard the press pushes down at simulated time `s`: easing in, held, then let go. */
        function press(s: number): number {
            for (const [start, end] of PRESSES) {
                if (s >= start && s < end) return PRESS_FORCE * Math.min(1, (s - start) / 0.18);
            }
            return 0;
        }

        function advance(poke: boolean): void {
            const s = step * DT;
            for (let i = 0; i < NODES; i++) {
                fx[i] = 0;
                fy[i] = -MASS * GRAVITY;
                if (!poke) continue;
                // The pointer is a fingertip: it pushes nodes within reach out of the way.
                const dx = (x[i] ?? 0) - pokeX;
                const dy = (y[i] ?? 0) - pokeY;
                const distance = Math.hypot(dx, dy);
                const reach = 0.22;
                if (distance < reach && distance > 1e-4) {
                    const strength = (30 * (reach - distance)) / reach / distance;
                    fx[i] = (fx[i] ?? 0) + dx * strength;
                    fy[i] = (fy[i] ?? 0) + dy * strength;
                }
            }
            const force = press(s);
            if (force > 0) {
                const side = upperSide();
                for (const i of side) fy[i] = (fy[i] ?? 0) - force / side.length;
            }

            for (const spring of SPRINGS) {
                const { a, b } = spring;
                const dx = (x[b] ?? 0) - (x[a] ?? 0);
                const dy = (y[b] ?? 0) - (y[a] ?? 0);
                const length = Math.hypot(dx, dy) || 1e-6;
                const ux = dx / length;
                const uy = dy / length;
                const closing = ((vx[b] ?? 0) - (vx[a] ?? 0)) * ux + ((vy[b] ?? 0) - (vy[a] ?? 0)) * uy;
                const tension = spring.stiffness * (length - spring.rest) + DAMPING * closing;
                fx[a] = (fx[a] ?? 0) + tension * ux;
                fy[a] = (fy[a] ?? 0) + tension * uy;
                fx[b] = (fx[b] ?? 0) - tension * ux;
                fy[b] = (fy[b] ?? 0) - tension * uy;
            }

            // Semi-implicit Euler: velocity first, then position with the new velocity.
            const drag = 1 - DRAG * DT;
            for (let i = 0; i < NODES; i++) {
                let nvx = ((vx[i] ?? 0) + ((fx[i] ?? 0) / MASS) * DT) * drag;
                let nvy = ((vy[i] ?? 0) + ((fy[i] ?? 0) / MASS) * DT) * drag;
                const nx = (x[i] ?? 0) + nvx * DT;
                let ny = (y[i] ?? 0) + nvy * DT;
                if (ny < 0) {
                    // The floor stops the node dead and friction takes up to μ of that impulse sideways.
                    if (nvy < -1.6 && s - lastDust > 0.12) {
                        dust[dustNext * 3] = nx;
                        dust[dustNext * 3 + 1] = s;
                        dust[dustNext * 3 + 2] = Math.min(1, -nvy / 4.5);
                        dustNext = (dustNext + 1) % DUST;
                        lastDust = s;
                    }
                    const grip = FRICTION * Math.max(0, -nvy);
                    nvx = Math.abs(nvx) <= grip ? 0 : nvx - Math.sign(nvx) * grip;
                    nvy = Math.max(0, nvy);
                    ny = 0;
                }
                vx[i] = nvx;
                vy[i] = nvy;
                x[i] = nx;
                y[i] = ny;
            }

            step += 1;
            const now = step * DT;
            if (Math.abs(now - HOP) < DT / 2) kick(HOP_KICK);
            if (Math.abs(now - LAUNCH) < DT / 2) kick(LAUNCH_KICK);

            if (step % TRAIL_EVERY === 0) {
                const [comX, comY] = centre();
                trail.copyWithin(0, 2);
                trail[TRAIL * 2 - 2] = comX;
                trail[TRAIL * 2 - 1] = comY;
            }
            sparkPeak = Math.max(sparkPeak, kinetic());
            if (step % SPARK_EVERY === 0) {
                spark.copyWithin(0, 1);
                spark[SPARK - 1] = sparkPeak;
                sparkPeak = 0;
            }
        }

        /** Runs the simulation up to `time`, restarting it at the top of each loop. */
        function catchUp(time: number): void {
            const loop = Math.floor(time / PERIOD);
            const target = Math.floor(((time - loop * PERIOD) * SPEED) / DT);
            if (loop !== life || target < step) {
                life = loop;
                reset();
            }
            // The pointer only pokes the latest moments, not the stretch a catch-up replays.
            while (step < target) advance(pointing && target - step <= POKE_STEPS);
        }

        const toCellX = (worldX: number): number => (worldX - cameraX) * scaleX;
        const toCellY = (worldY: number): number => floorRow - 0.5 - worldY * scaleY;

        /** A spring as a line whose glyphs follow its slope, sliding within the cell for shallow and steep ones. */
        function stroke(x0: number, y0: number, x1: number, y1: number, tone: Tone): void {
            const dx = x1 - x0;
            const dy = y1 - y0;
            const slope = (Math.abs(dy) * aspect) / Math.max(1e-6, Math.abs(dx));
            const diagonal = dx * dy > 0 ? "╲" : "╱";
            const samples = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2) + 1;
            for (let k = 0; k <= samples; k++) {
                const px = x0 + (dx * k) / samples;
                const py = y0 + (dy * k) / samples;
                let glyph = diagonal;
                if (slope < 0.5) {
                    const within = py - Math.floor(py);
                    glyph = within < 0.3 ? "▔" : within > 0.72 ? "_" : "─";
                } else if (slope > 5) {
                    const within = px - Math.floor(px);
                    glyph = within < 0.3 ? "▏" : within > 0.7 ? "▕" : "│";
                }
                grid.put(px, py, glyph, tone);
            }
        }

        function drawGround(s: number): void {
            grid.hline(0, cols - 1, floorRow, "▔", TONE.faint);
            if (ruler) {
                const end = chartWidth > 0 ? chartLeft - 6 : cols - 2;
                for (let metre = Math.ceil(cameraX); toCellX(metre) < end; metre++) {
                    const col = Math.round(toCellX(metre));
                    grid.put(col, floorRow, "╵", TONE.faint);
                    grid.text(col, floorRow + 1, metre === 0 ? "0" : `${metre}m`, TONE.faint);
                }
            }

            // A shadow under the block, darkest and widest when it's down on the floor.
            let left = Infinity;
            let right = -Infinity;
            let low = Infinity;
            for (let i = 0; i < NODES; i++) {
                left = Math.min(left, x[i] ?? 0);
                right = Math.max(right, x[i] ?? 0);
                low = Math.min(low, y[i] ?? 0);
            }
            const lift = Math.min(1, low / ceiling);
            const middle = (left + right) / 2;
            const half = ((right - left) / 2 + 0.05) * (1 - lift * 0.6);
            const shadowTone = low < 0.04 ? TONE.muted : TONE.faint;
            for (let col = Math.round(toCellX(middle - half)); col <= Math.round(toCellX(middle + half)); col++) {
                if (grid.glyphAt(col, floorRow) === "▔") grid.put(col, floorRow, lift > 0.35 ? "▔" : "▀", shadowTone);
                else grid.paint(col, floorRow, shadowTone);
            }

            // Dust kicked up where nodes slam into the floor, flying out both ways.
            for (let d = 0; d < DUST; d++) {
                const age = s - (dust[d * 3 + 1] ?? -10);
                if (age < 0 || age > DUST_LIFE) continue;
                const strength = dust[d * 3 + 2] ?? 0;
                const origin = toCellX(dust[d * 3] ?? 0);
                for (let side = -1; side <= 1; side += 2) {
                    for (let p = 0; p < 2; p++) {
                        const speed = (6 + p * 5) * strength;
                        const px = origin + side * speed * age * 1.6;
                        const height = (1.6 - p * 0.7) * strength * age * 7 - 18 * age * age;
                        if (height < 0) continue;
                        grid.put(px, floorRow - 0.6 - height, age < DUST_LIFE * 0.5 ? "·" : ".", TONE.dim);
                    }
                }
            }
        }

        /**
         * The block's energy over its life as two thin traces, kinetic and total,
         * swept left to right like a scope: drawn up to the pen, the last block's
         * (identical) trace fading after it.
         */
        function drawChart(s: number): void {
            const top = 2;
            const bottom = floorRow - 1;
            const tall = bottom - top + 1;
            const axis = chartLeft - 1;
            grid.text(chartLeft, 1, "─ KE", TONE.dim);
            grid.text(chartLeft + 6, 1, "─ total", TONE.muted);
            grid.textRight(axis, 1, "J", TONE.faint);
            grid.vline(axis, top, bottom, "│", TONE.faint);
            grid.put(axis, floorRow, "└", TONE.faint);
            for (let tick = 0; tick <= CHART_FULL; tick += CHART_FULL / 2) {
                const row = bottom - Math.round((tick / CHART_FULL) * (tall - 1));
                grid.textRight(axis, row, `${tick}`, TONE.faint);
                grid.put(axis, row, "┤", TONE.faint);
            }
            if (ruler) {
                for (let second = 0; second < LIFE; second++) {
                    const col = chartLeft + Math.round((second / LIFE) * chartWidth);
                    grid.put(col, floorRow, "╵", TONE.faint);
                    grid.text(col, floorRow + 1, `${second}s`, TONE.faint);
                }
            }

            // A series' height at column `c` in thirds of a row, clipped at the top like the launch.
            const thirds = (series: Float64Array, c: number): number =>
                Math.floor(Math.min(tall - 0.01, ((series[c] ?? 0) / CHART_FULL) * tall) * 3);
            // One step of a trace: ▁ ─ ▔ place it within its row, and │ joins it to the last column's row.
            const trace = (series: Float64Array, c: number, tone: Tone): number => {
                const here = thirds(series, c);
                const row = bottom - Math.floor(here / 3);
                const last = c > 0 ? bottom - Math.floor(thirds(series, c - 1) / 3) : row;
                for (let r = Math.min(row, last) + 1; r < Math.max(row, last); r++)
                    grid.put(chartLeft + c, r, "│", tone);
                grid.put(chartLeft + c, row, "▁─▔"[here % 3] ?? "─", tone);
                return row;
            };

            const cursor = Math.floor((s / LIFE) * chartWidth);
            for (let c = 0; c < chartWidth; c++) {
                // How long ago the pen drew this column, counting back into the last block's run.
                const age = (cursor - c + chartWidth) % chartWidth;
                // A gap just ahead of the pen, so it reads as being drawn.
                if (age >= chartWidth - 2) continue;
                if (age > chartWidth * 0.6) {
                    trace(chartTotal, c, TONE.faint);
                    continue;
                }
                const pen = age === 0;
                const row = trace(chartTotal, c, pen ? TONE.tint : TONE.muted);
                // A sparse hatch under the total, just enough to read it as a quantity.
                for (let r = row + 1; r <= bottom; r++)
                    if (c % 3 === 0 && r % 2 === 0) grid.put(chartLeft + c, r, "·", TONE.faint);
                trace(chartKinetic, c, pen ? TONE.tint : TONE.dim);
            }
        }

        function drawTrail(s: number): void {
            // The trail shortens as the block's life runs out, so none is left when the next is tossed in.
            const span = Math.min(TRAIL, ((LIFE - s) * 2) / (TRAIL_EVERY * DT));
            const samples = Math.floor(step / TRAIL_EVERY);
            for (let k = TRAIL - 1; k >= 0 && TRAIL - 1 - k < span; k--) {
                // Every third sample, counted from the start, so the dots hold still along the path.
                if ((samples - (TRAIL - 1 - k)) % 3 !== 0) continue;
                const tx = trail[k * 2] ?? Number.NaN;
                if (Number.isNaN(tx)) continue;
                const ty = trail[k * 2 + 1] ?? 0;
                if (ty < HEIGHT * 0.62) continue;
                grid.put(toCellX(tx), toCellY(ty), k > TRAIL * 0.6 ? "·" : ".", TONE.faint);
            }
        }

        function drawBody(s: number): void {
            for (let i = 0; i < NODES; i++) {
                cellX[i] = toCellX(x[i] ?? 0) + 0.5;
                cellY[i] = toCellY(y[i] ?? 0);
            }

            // Fill each cell of the lattice by how squashed it is, so compression shows as density.
            for (const quad of QUADS) {
                const [a, b, c, d] = quad;
                const ax = x[a] ?? 0;
                const ay = y[a] ?? 0;
                const area =
                    0.5 *
                    Math.abs(
                        ((x[c] ?? 0) - ax) * ((y[b] ?? 0) - (y[d] ?? 0)) -
                            ((y[c] ?? 0) - ay) * ((x[b] ?? 0) - (x[d] ?? 0)),
                    );
                const ratio = area / QUAD_AREA;
                const glyph = ratio < 0.84 ? "▒" : ratio < 1.1 ? "░" : ":";
                const tone = ratio < 0.94 ? TONE.dim : TONE.faint;
                let left = Infinity;
                let right = -Infinity;
                let top = Infinity;
                let bottom = -Infinity;
                for (const corner of quad) {
                    left = Math.min(left, cellX[corner] ?? 0);
                    right = Math.max(right, cellX[corner] ?? 0);
                    top = Math.min(top, cellY[corner] ?? 0);
                    bottom = Math.max(bottom, cellY[corner] ?? 0);
                }
                for (let row = Math.floor(top); row <= bottom; row++) {
                    const py = row + 0.5;
                    for (let col = Math.floor(left); col <= right; col++) {
                        const px = col + 0.5;
                        // Even-odd crossings against the quad's four edges.
                        let inside = false;
                        for (let e = 0; e < 4; e++) {
                            const p = quad[e] ?? 0;
                            const q = quad[(e + 1) % 4] ?? 0;
                            const y0 = cellY[p] ?? 0;
                            const y1 = cellY[q] ?? 0;
                            if (y0 > py !== y1 > py) {
                                const x0 = cellX[p] ?? 0;
                                const cross = x0 + ((py - y0) / (y1 - y0)) * ((cellX[q] ?? 0) - x0);
                                if (px < cross) inside = !inside;
                            }
                        }
                        if (inside) grid.put(col, row, glyph, tone);
                    }
                }
            }

            for (const spring of SPRINGS) {
                if (!spring.structural || spring.outer) continue;
                const { a, b } = spring;
                stroke(cellX[a] ?? 0, cellY[a] ?? 0, cellX[b] ?? 0, cellY[b] ?? 0, TONE.faint);
            }
            for (const spring of SPRINGS) {
                if (!spring.outer) continue;
                const { a, b } = spring;
                stroke(cellX[a] ?? 0, cellY[a] ?? 0, cellX[b] ?? 0, cellY[b] ?? 0, TONE.tint);
            }
            for (let i = 0; i < NODES; i++) {
                const c = i % ACROSS;
                const r = Math.floor(i / ACROSS);
                const edge = c === 0 || r === 0 || c === ACROSS - 1 || r === UP - 1;
                const corner = (c === 0 || c === ACROSS - 1) && (r === 0 || r === UP - 1);
                grid.put(
                    cellX[i] ?? 0,
                    cellY[i] ?? 0,
                    edge ? "●" : "•",
                    corner ? TONE.text : edge ? TONE.tint : TONE.dim,
                );
            }

            // While pressed, show the force bearing down on the side facing up.
            const force = press(s);
            if (force > 0) {
                const reach = 0.6 + (force / PRESS_FORCE) * 0.9;
                for (const i of upperSide()) {
                    const ax = cellX[i] ?? 0;
                    const ay = cellY[i] ?? 0;
                    grid.vline(ax, ay - reach - 0.4, ay - 1, "│", TONE.rose);
                    grid.put(ax, ay - 1, "↓", TONE.rose);
                }
            }
        }

        function drawHud(s: number): void {
            let kineticNow = 0;
            let potential = 0;
            for (let i = 0; i < NODES; i++) {
                kineticNow += 0.5 * MASS * ((vx[i] ?? 0) ** 2 + (vy[i] ?? 0) ** 2);
                potential += MASS * GRAVITY * (y[i] ?? 0);
            }
            // The block leaves through the top, behind the HUD.
            grid.fill(0, 0, cols, 1, " ");
            let end = grid.text(0, 0, "t ", TONE.faint);
            end = grid.text(end, 0, `${s.toFixed(2)}s`, TONE.text);
            end = grid.text(end + 2, 0, "KE ", TONE.faint);
            end = grid.text(end, 0, `${kineticNow.toFixed(1).padStart(4)}J`, TONE.tint);
            end = grid.text(end + 2, 0, "PE ", TONE.faint);
            end = grid.text(end, 0, `${potential.toFixed(1).padStart(4)}J`, TONE.muted);

            const specs = `dt 1/${STEPS_PER_SECOND} · ${NODES} nodes · ${SPRINGS.length} springs`;
            const short = `${NODES} nodes · ${SPRINGS.length} springs`;
            const room = cols - end - 2;
            const right = room >= 14 + specs.length ? specs : room >= 12 + short.length ? short : "";
            const sparkWidth = Math.min(SPARK, room - (right.length > 0 ? right.length + 2 : 0));
            if (sparkWidth >= 8) {
                for (let k = 0; k < sparkWidth; k++) {
                    const sample = spark[SPARK - sparkWidth + k] ?? 0;
                    const level = Math.min(8, Math.round(Math.sqrt(sample / SPARK_FULL) * 8));
                    const glyph = level === 0 ? "▁" : (SPARK_GLYPHS[level] ?? "█");
                    grid.put(end + 2 + k, 0, glyph, level === 0 ? TONE.faint : TONE.dim);
                }
            }
            grid.textRight(cols, 0, right, TONE.faint);

            if (!status) return;
            const row = rows - 1;
            const [comX, comY] = centre();
            let low = Infinity;
            let high = -Infinity;
            let touching = 0;
            let momentum = 0;
            let inertia = 0;
            for (let i = 0; i < NODES; i++) {
                const ny = y[i] ?? 0;
                low = Math.min(low, ny);
                high = Math.max(high, ny);
                if (ny < 0.004) touching++;
                const rx = (x[i] ?? 0) - comX;
                const ry = ny - comY;
                momentum += rx * (vy[i] ?? 0) - ry * (vx[i] ?? 0);
                inertia += rx * rx + ry * ry;
            }
            const spin = momentum / inertia;
            // Measured against the block's rest height whichever way up it has landed.
            const upright = upperSide().length === ACROSS ? HEIGHT : WIDTH;
            const squash = Math.round(Math.max(0, 1 - (high - low) / upright) * 100);
            let state = "";
            let detail = "";
            const force = press(s);
            if (force > 0) {
                state = "press";
                detail = `F ${force.toFixed(0)} N ↓  squash ${squash}%`;
            } else if ((s >= HOP && s < HOP + 0.25) || (s >= LAUNCH && s < LAUNCH + 0.35)) {
                state = "release";
                const kick = s >= LAUNCH ? LAUNCH_KICK : HOP_KICK;
                const impulse = NODES * MASS * Math.hypot(kick.vx, kick.vy);
                detail = `J ${impulse.toFixed(1)} N·s ↑  ω ${spin.toFixed(1)} rad/s`;
            } else if (touching === 0) {
                state = "airborne";
                detail = `h ${comY.toFixed(2)} m  ω ${spin.toFixed(1)} rad/s`;
            } else if (kineticNow > 0.08) {
                state = "contact";
                detail = `${touching}/${NODES} nodes down  squash ${squash}%`;
            } else {
                state = "at rest";
                detail = `sag ${squash}%  ΣF ≈ 0 N`;
            }
            let at = grid.text(0, row, "▸ ", TONE.tint);
            at = grid.text(at, row, state, TONE.text);
            grid.text(at + 2, row, detail, TONE.muted);
            const constants = `k ${STIFFNESS} N/m · c ${DAMPING} · μ ${FRICTION}`;
            if (cols - at - detail.length - 6 >= constants.length) grid.textRight(cols, row, constants, TONE.faint);
        }

        // Live one block's whole life up front: the plot shows all of it, the camera
        // centres where the block rests, and each block's sparkline opens on the last
        // one's final readings so the loop is seamless.
        let restX = 0;
        reset();
        while (step < Math.ceil(LIFE / DT) - 1) {
            advance(false);
            if (step === Math.round(HOP_PRESS / DT) || step === Math.round(LAUNCH_PRESS / DT)) {
                restX += centre()[0] / 2;
            }
            if (chartWidth === 0) continue;
            const c = Math.min(chartWidth - 1, Math.floor(((step * DT) / LIFE) * chartWidth));
            let total = kinetic();
            for (let i = 0; i < NODES; i++) total += MASS * GRAVITY * (y[i] ?? 0);
            for (const spring of SPRINGS) {
                const stretch =
                    Math.hypot((x[spring.b] ?? 0) - (x[spring.a] ?? 0), (y[spring.b] ?? 0) - (y[spring.a] ?? 0)) -
                    spring.rest;
                total += 0.5 * spring.stiffness * stretch * stretch;
            }
            chartKinetic[c] = Math.max(chartKinetic[c] ?? 0, kinetic());
            chartTotal[c] = Math.max(chartTotal[c] ?? 0, total);
        }
        sparkTail.set(spark);
        const floorWidth = (chartWidth > 0 ? chartLeft - 4 : cols) / scaleX;
        cameraX = restX - floorWidth / 2;

        return (time, pointer) => {
            pointing = pointer !== null;
            if (pointer !== null) {
                pokeX = pointer.x / scaleX + cameraX;
                pokeY = (floorRow - 0.5 - pointer.y) / scaleY;
            }
            catchUp(time);
            const s = step * DT;
            drawGround(s);
            if (chartWidth > 0) drawChart(s);
            drawTrail(s);
            drawBody(s);
            drawHud(s);
        };
    },
};
