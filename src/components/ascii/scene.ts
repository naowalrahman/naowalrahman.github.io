// What an ASCII scene is, and its build-time frame.
import { Grid } from "./grid";

/** The pointer's position over the grid, in cells (fractions allowed). */
export interface Pointer {
    readonly x: number;
    readonly y: number;
}

/** Draws the scene at `time` seconds into the grid it was created for, which arrives blank. */
export type Draw = (time: number, pointer: Pointer | null) => void;

export interface Scene {
    /**
     * A moment that shows the scene at its best: the build-time frame, the still
     * a card rests on until hovered, and where playback starts.
     */
    readonly poster: number;
    /**
     * Sets the scene up for `grid` and returns its drawing function. Called again
     * whenever the grid changes size. Times only move forward, so a scene may keep
     * state (a simulation) between calls, as long as it loops: catching up to any
     * time must cost at most one loop.
     */
    create(grid: Grid): Draw;
}

/** Cell proportions the build-time frame assumes; the browser measures the real ones. */
const POSTER_ASPECT = 1.66;

/** The scene's poster frame as HTML, for a grid of `cols` × `rows`. */
export function posterHTML(scene: Scene, cols: number, rows: number): string {
    const grid = new Grid(cols, rows, POSTER_ASPECT);
    scene.create(grid)(scene.poster, null);
    return grid.toHTML();
}
