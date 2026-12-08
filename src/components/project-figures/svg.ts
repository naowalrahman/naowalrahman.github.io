// Geometry shared by the project figures. Every figure draws into the same
// WIDTH × HEIGHT viewBox at build time, so pages ship only the resulting shapes.

export const WIDTH = 400;
export const HEIGHT = 220;

export type Point = readonly [x: number, y: number];

/** One decimal place keeps path data short without visible rounding. */
export function round(value: number): number {
    return Math.round(value * 10) / 10;
}

/** The item at `index`, which the caller knows exists. */
export function itemAt<T>(list: readonly T[], index: number): T {
    const item = list[index];
    if (item === undefined) throw new RangeError(`No item at index ${index} of ${list.length}`);
    return item;
}

/** A deterministic random source (mulberry32), so every build draws the same figure. */
export function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Straight segments through `points`. */
export function polyline(points: readonly Point[]): string {
    return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${round(x)} ${round(y)}`).join("");
}

/** A smooth curve through `points` (Catmull–Rom as cubic Béziers), optionally closed into a loop. */
export function spline(points: readonly Point[], closed = false): string {
    const count = points.length;
    const point = (i: number): Point =>
        itemAt(points, closed ? ((i % count) + count) % count : Math.min(Math.max(i, 0), count - 1));

    const [startX, startY] = point(0);
    let d = `M${round(startX)} ${round(startY)}`;
    for (let i = 0; i < (closed ? count : count - 1); i++) {
        const [x0, y0] = point(i - 1);
        const [x1, y1] = point(i);
        const [x2, y2] = point(i + 1);
        const [x3, y3] = point(i + 2);
        d +=
            `C${round(x1 + (x2 - x0) / 6)} ${round(y1 + (y2 - y0) / 6)} ` +
            `${round(x2 - (x3 - x1) / 6)} ${round(y2 - (y3 - y1) / 6)} ${round(x2)} ${round(y2)}`;
    }
    return closed ? `${d}Z` : d;
}
