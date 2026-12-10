// Competitive Programming: a randomized backtracker carves a maze, knocks out a
// few walls to make loops, then a search runs from S to G. Visited cells flood
// outward, brightest at the frontier and cooling with age, until the goal is
// reached and the route traces back from G in a heavy line. Each round is a new
// maze and a new algorithm (bfs, then a*, then dfs); a wipe sweeps each maze
// back to a bare lattice for the next, and three rounds make the loop.
import { TONE, type Grid, type Tone } from "../grid";
import { seeded } from "../random";
import type { Scene } from "../scene";

interface Algorithm {
    readonly name: string;
    readonly cost: string;
    /** What holds the frontier, named in the footer. */
    readonly frontier: string;
    /** How many steps a search through every cell may take, per cell: dfs also steps back out. */
    readonly stepsPerCell: number;
}

const ALGORITHMS: readonly Algorithm[] = [
    { name: "bfs", cost: "O(V+E)", frontier: "queue", stepsPerCell: 1 },
    { name: "a*", cost: "O(E log V)", frontier: "heap", stepsPerCell: 1 },
    { name: "dfs", cost: "O(V+E)", frontier: "stack", stepsPerCell: 2 },
];

/** Seconds per round, and where its phases begin. */
const ROUND = 5.4;
const LOOP = ROUND * ALGORITHMS.length;
const CARVE = 1.3;
const BRAID_END = 1.6;
const SEARCH_START = 1.75;
/** How long a search that visits every cell would take; quicker ones finish early. */
const SEARCH = 2.3;
const TRACE = 0.6;
const GLINT = 0.5;
const WIPE = 0.35;

/** Columns per maze cell: a 3-column corridor and one wall column. */
const CELL = 4;
const NEVER = 1e9;
const SEED = 1193;

/** Wall junctions by which arms they have: 1 up, 2 down, 4 left, 8 right. */
const WALLS = " ╵╷│╴┘┐┤╶└┌├─┴┬┼";
/** The route's runs and corners, by the same arms. */
const ROUTE = " ┃┃┃━┛┓┃━┗┏┃━━━━";
const SPARK = "▁▂▃▄▅▆▇█";

type Shade = readonly [age: number, glyph: string, tone: Tone];

/** How a visited cell cools: the first entry whose age (seconds) it is under. */
const COOLING: readonly Shade[] = [
    [0.1, "▓", TONE.tint],
    [0.3, "▒", TONE.tint],
    [0.65, "░", TONE.tint],
    [1.4, "░", TONE.dim],
    [Infinity, "░", TONE.faint],
];
/** The carver's stack (age 0) and the cells it has just finished with. */
const CARVING: readonly Shade[] = [
    [1, "░", TONE.dim],
    [Infinity, "░", TONE.faint],
];
/** How long a finished cell stays lit behind the carver. */
const CARVE_AFTERGLOW = 0.15;

interface Search {
    readonly algorithm: Algorithm;
    /** The step each cell is first visited, or NEVER. */
    readonly entered: Float32Array;
    /** The step dfs backs out of a cell; for the others, the step it is visited. */
    readonly left: Float32Array;
    /** The step each cell joins the frontier. */
    readonly seen: Float32Array;
    /** Per step: the cell being visited, how many are visited so far, and the frontier's size. */
    readonly heads: Int32Array;
    readonly visited: Uint16Array;
    readonly frontier: Uint16Array;
    readonly largest: number;
    /** Steps until the goal is visited. */
    readonly steps: number;
    /** Steps per second. */
    readonly rate: number;
    /** The route from S to G, and each route cell's arms, as in ROUTE. */
    readonly path: Int32Array;
    readonly arms: Uint8Array;
}

interface Round {
    /** Seconds into the round that the passage east (or south) of each cell opens, or NEVER. */
    readonly openEast: Float32Array;
    readonly openSouth: Float32Array;
    /** Seconds the carver first reaches each cell, and backs out of it. */
    readonly pushed: Float32Array;
    readonly popped: Float32Array;
    readonly carveHeads: Int32Array;
    /** Walls knocked out after carving, as cell * 2 + 1 for a cell's south wall or + 0 for its east one. */
    readonly braids: Int32Array;
    readonly start: number;
    readonly goal: number;
    readonly search: Search;
}

/** Fills `out` with the neighbours of `cell` (east, south, west, north) that `connected` admits; returns how many. */
function neighbours(
    cell: number,
    width: number,
    count: number,
    connected: (times: Float32Array, index: number) => boolean,
    openEast: Float32Array,
    openSouth: Float32Array,
    out: Int32Array,
): number {
    const x = cell % width;
    let n = 0;
    if (x < width - 1 && connected(openEast, cell)) out[n++] = cell + 1;
    if (cell + width < count && connected(openSouth, cell)) out[n++] = cell + width;
    if (x > 0 && connected(openEast, cell - 1)) out[n++] = cell - 1;
    if (cell >= width && connected(openSouth, cell - width)) out[n++] = cell - width;
    return n;
}

function search(
    algorithm: Algorithm,
    width: number,
    height: number,
    layout: Omit<Round, "search">,
    rand: () => number,
) {
    const count = width * height;
    const { start, goal, openEast, openSouth } = layout;
    const entered = new Float32Array(count).fill(NEVER);
    const left = new Float32Array(count).fill(NEVER);
    const seen = new Float32Array(count).fill(NEVER);
    const parent = new Int32Array(count).fill(-1);
    const cost = new Float32Array(count);
    const heads: number[] = [];
    const visited: number[] = [];
    const frontier: number[] = [];
    const around = new Int32Array(4);
    const open = (times: Float32Array, index: number) => (times[index] ?? NEVER) < NEVER;
    // Every algorithm keeps its frontier in `pending`; they differ in which cell leaves it next.
    const pending: number[] = [start];
    seen[start] = 0;
    let total = 0;

    if (algorithm.name === "dfs") {
        // Recursive dfs, unrolled: `pending` is the route being tried, and backing out is a step of its own.
        const order = new Int32Array(count * 4);
        const options = new Uint8Array(count);
        const tried = new Uint8Array(count);
        let cell = start;
        for (;;) {
            if ((entered[cell] ?? 0) === NEVER) {
                entered[cell] = heads.length;
                seen[cell] = heads.length;
                const n = neighbours(cell, width, count, open, openEast, openSouth, around);
                for (let i = 0; i < n; i++) {
                    const j = i + Math.floor(rand() * (n - i));
                    order[cell * 4 + i] = around[j] ?? 0;
                    around[j] = around[i] ?? 0;
                }
                options[cell] = n;
                total++;
            }
            heads.push(cell);
            visited.push(total);
            frontier.push(pending.length);
            if (cell === goal) break;
            let next = -1;
            while ((tried[cell] ?? 0) < (options[cell] ?? 0) && next < 0) {
                const candidate = order[cell * 4 + (tried[cell] ?? 0)] ?? 0;
                tried[cell] = (tried[cell] ?? 0) + 1;
                if ((entered[candidate] ?? 0) === NEVER) next = candidate;
            }
            if (next >= 0) {
                parent[next] = cell;
                pending.push(next);
                cell = next;
            } else {
                pending.pop();
                left[cell] = heads.length;
                cell = pending[pending.length - 1] ?? start;
            }
        }
    } else {
        const goalX = goal % width;
        const goalY = Math.floor(goal / width);
        for (;;) {
            let pick = 0;
            if (algorithm.name === "a*") {
                // Lowest f = g + h, ties to the cell nearer the goal; the frontier is small, so a scan will do.
                let best = Infinity;
                pending.forEach((cell, i) => {
                    const h = Math.abs((cell % width) - goalX) + Math.abs(Math.floor(cell / width) - goalY);
                    const f = ((cost[cell] ?? 0) + h) * 1000 + h;
                    if (f < best) {
                        best = f;
                        pick = i;
                    }
                });
            }
            const cell = pending.splice(pick, 1)[0] ?? goal;
            const step = heads.length;
            entered[cell] = step;
            left[cell] = step;
            heads.push(cell);
            total++;
            if (cell !== goal) {
                const n = neighbours(cell, width, count, open, openEast, openSouth, around);
                for (let i = 0; i < n; i++) {
                    const next = around[i] ?? 0;
                    if ((seen[next] ?? 0) !== NEVER) continue;
                    seen[next] = step;
                    cost[next] = (cost[cell] ?? 0) + 1;
                    parent[next] = cell;
                    pending.push(next);
                }
            }
            visited.push(total);
            frontier.push(pending.length);
            if (cell === goal || pending.length === 0) break;
        }
    }

    const route: number[] = [];
    for (let cell = goal; cell >= 0; cell = parent[cell] ?? -1) route.push(cell);
    route.reverse();
    const arms = new Uint8Array(route.length);
    route.forEach((cell, i) => {
        for (const other of [route[i - 1], route[i + 1]]) {
            if (other === cell - width) arms[i] = (arms[i] ?? 0) | 1;
            else if (other === cell + width) arms[i] = (arms[i] ?? 0) | 2;
            else if (other === cell - 1) arms[i] = (arms[i] ?? 0) | 4;
            else if (other === cell + 1) arms[i] = (arms[i] ?? 0) | 8;
        }
    });

    return {
        algorithm,
        entered,
        left,
        seen,
        heads: Int32Array.from(heads),
        visited: Uint16Array.from(visited),
        frontier: Uint16Array.from(frontier),
        largest: Math.max(1, ...frontier),
        steps: heads.length,
        rate: (count * algorithm.stepsPerCell) / SEARCH,
        path: Int32Array.from(route),
        arms,
    } satisfies Search;
}

function buildRound(width: number, height: number, index: number, algorithm: Algorithm): Round {
    const rand = seeded(SEED + index * 7919);
    const count = width * height;
    const openEast = new Float32Array(count).fill(NEVER);
    const openSouth = new Float32Array(count).fill(NEVER);
    const pushed = new Float32Array(count).fill(NEVER);
    const popped = new Float32Array(count).fill(NEVER);
    const carveHeads: number[] = [];
    const options = new Int32Array(4);
    const uncarved = (cell: number) => pushed[cell] === NEVER;

    // The backtracker, counted in steps: each step either carves into a new cell or backs out of one.
    const first = Math.floor(rand() * count);
    const stack = [first];
    pushed[first] = 0;
    carveHeads.push(first);
    while (stack.length > 0) {
        const cell = stack[stack.length - 1] ?? first;
        const x = cell % width;
        // The carver may step into any neighbour it hasn't reached yet.
        let n = 0;
        if (x < width - 1 && uncarved(cell + 1)) options[n++] = cell + 1;
        if (cell + width < count && uncarved(cell + width)) options[n++] = cell + width;
        if (x > 0 && uncarved(cell - 1)) options[n++] = cell - 1;
        if (cell >= width && uncarved(cell - width)) options[n++] = cell - width;
        const step = carveHeads.length;
        if (n === 0) {
            stack.pop();
            popped[cell] = step;
            carveHeads.push(stack[stack.length - 1] ?? cell);
            continue;
        }
        const next = options[Math.floor(rand() * n)] ?? cell;
        if (Math.abs(next - cell) === 1) openEast[Math.min(cell, next)] = step;
        else openSouth[Math.min(cell, next)] = step;
        pushed[next] = step;
        stack.push(next);
        carveHeads.push(next);
    }
    const seconds = CARVE / carveHeads.length;
    for (const times of [openEast, openSouth, pushed, popped]) {
        times.forEach((step, i) => {
            if (step !== NEVER) times[i] = step * seconds;
        });
    }

    // Knock a wall out of some dead ends, so there are loops for dfs to take the long way round.
    const braids: number[] = [];
    const wanted = Math.max(1, Math.round(count * 0.07));
    const open = (times: Float32Array, wall: number) => (times[wall] ?? NEVER) < NEVER;
    const shut = (times: Float32Array, wall: number) => !open(times, wall);
    const walls = new Int32Array(4);
    for (let tries = 0; tries < count * 4 && braids.length < wanted; tries++) {
        const cell = Math.floor(rand() * count);
        if (neighbours(cell, width, count, open, openEast, openSouth, options) !== 1) continue;
        const x = cell % width;
        let n = 0;
        if (x < width - 1 && shut(openEast, cell)) walls[n++] = cell * 2;
        if (cell + width < count && shut(openSouth, cell)) walls[n++] = cell * 2 + 1;
        if (x > 0 && shut(openEast, cell - 1)) walls[n++] = (cell - 1) * 2;
        if (cell >= width && shut(openSouth, cell - width)) walls[n++] = (cell - width) * 2 + 1;
        const wall = walls[Math.floor(rand() * n)];
        if (n === 0 || wall === undefined) continue;
        braids.push(wall);
        // Open it now so it isn't picked twice; its real time is set below.
        (wall % 2 === 1 ? openSouth : openEast)[wall >> 1] = 0;
    }
    braids.forEach((wall, i) => {
        (wall % 2 === 1 ? openSouth : openEast)[wall >> 1] =
            CARVE + ((i + 1) / (braids.length + 1)) * (BRAID_END - CARVE);
    });

    const layout = {
        openEast,
        openSouth,
        pushed,
        popped,
        carveHeads: Int32Array.from(carveHeads),
        braids: Int32Array.from(braids),
        start: Math.floor(rand() * height) * width,
        goal: Math.floor(rand() * height) * width + width - 1,
    };
    return { ...layout, search: search(algorithm, width, height, layout, rand) };
}

export const maze: Scene = {
    poster: 4.9,
    create(grid: Grid) {
        const { cols, rows } = grid;
        const width = Math.max(2, Math.floor((cols - 1) / CELL));
        const height = Math.max(2, Math.floor((rows - 2) / 2));
        const count = width * height;
        const left = Math.floor((cols - (width * CELL + 1)) / 2);
        const right = left + width * CELL + 1;
        const top = 1;
        const bottom = top + height * 2;
        const footer = bottom + 1 < rows ? bottom + 1 : -1;
        const rounds = ALGORITHMS.map((algorithm, i) => buildRound(width, height, i, algorithm));
        /** Each cell's age for shading, in seconds; Infinity leaves it blank. */
        const ages = new Float32Array(count);

        function shadeOf(age: number, palette: readonly Shade[]): Shade | undefined {
            return palette.find((shade) => age < shade[0]);
        }

        function drawWalls(round: Round, clock: number): void {
            const carved = (cell: number) => (round.pushed[cell] ?? NEVER) <= clock;
            for (let j = 0; j <= height; j++) {
                const y = top + j * 2;
                const above = (j - 1) * width;
                const below = j * width;
                for (let i = 0; i <= width; i++) {
                    const x = left + i * CELL;
                    // Each arm is a wall: on the border always, inside only while its passage is shut.
                    const up = j > 0 && (i === 0 || i === width || (round.openEast[above + i - 1] ?? 0) > clock);
                    const down = j < height && (i === 0 || i === width || (round.openEast[below + i - 1] ?? 0) > clock);
                    const west = i > 0 && (j === 0 || j === height || (round.openSouth[above + i - 1] ?? 0) > clock);
                    const east = i < width && (j === 0 || j === height || (round.openSouth[above + i] ?? 0) > clock);
                    // Walls brighten from the faint lattice as the carver reaches the cells beside them.
                    const westCarved =
                        i > 0 && ((j > 0 && carved(above + i - 1)) || (j < height && carved(below + i - 1)));
                    const eastCarved = i < width && ((j > 0 && carved(above + i)) || (j < height && carved(below + i)));
                    const arms = (up ? 1 : 0) | (down ? 2 : 0) | (west ? 4 : 0) | (east ? 8 : 0);
                    grid.put(x, y, WALLS[arms] ?? " ", westCarved || eastCarved ? TONE.muted : TONE.faint);
                    if (east) grid.hline(x + 1, x + CELL - 1, y, "─", eastCarved ? TONE.muted : TONE.faint);
                    if (down) {
                        const beside = (i > 0 && carved(below + i - 1)) || (i < width && carved(below + i));
                        grid.put(x, y + 1, "│", beside ? TONE.muted : TONE.faint);
                    }
                }
            }
        }

        /** Shades each cell by its age, and each open passage between two shaded cells by the older of them. */
        function drawCells(round: Round, clock: number, palette: readonly Shade[]): void {
            for (let cell = 0; cell < count; cell++) {
                const age = ages[cell] ?? Infinity;
                if (age === Infinity) continue;
                const x = left + (cell % width) * CELL + 1;
                const y = top + Math.floor(cell / width) * 2 + 1;
                const shade = shadeOf(age, palette);
                if (shade !== undefined) grid.hline(x, x + 2, y, shade[1], shade[2]);
                const eastAge = ages[cell + 1] ?? Infinity;
                if (cell % width < width - 1 && eastAge !== Infinity && (round.openEast[cell] ?? NEVER) <= clock) {
                    const passage = shadeOf(Math.max(age, eastAge), palette);
                    if (passage !== undefined) grid.put(x + 3, y, passage[1], passage[2]);
                }
                const southAge = ages[cell + width] ?? Infinity;
                if (southAge !== Infinity && (round.openSouth[cell] ?? NEVER) <= clock) {
                    const passage = shadeOf(Math.max(age, southAge), palette);
                    if (passage !== undefined) grid.hline(x, x + 2, y + 1, passage[1], passage[2]);
                }
                // Where four shaded cells meet with no wall between any of them, close the gap at the corner.
                const cornerAge = Math.max(age, eastAge, southAge, ages[cell + width + 1] ?? Infinity);
                if (
                    cornerAge !== Infinity &&
                    cell % width < width - 1 &&
                    Math.max(
                        round.openEast[cell] ?? NEVER,
                        round.openSouth[cell] ?? NEVER,
                        round.openEast[cell + width] ?? NEVER,
                        round.openSouth[cell + 1] ?? NEVER,
                    ) <= clock
                ) {
                    const corner = shadeOf(cornerAge, palette);
                    if (corner !== undefined) grid.put(x + 3, y + 1, corner[1], corner[2]);
                }
            }
        }

        function drawCarving(round: Round, clock: number): void {
            for (let cell = 0; cell < count; cell++) {
                const pushed = round.pushed[cell] ?? NEVER;
                const popped = round.popped[cell] ?? NEVER;
                ages[cell] = pushed > clock || popped + CARVE_AFTERGLOW < clock ? Infinity : popped <= clock ? 2 : 0;
            }
            drawCells(round, clock, CARVING);
            if (clock < CARVE) {
                const step = Math.floor((clock / CARVE) * round.carveHeads.length);
                const head = round.carveHeads[step] ?? 0;
                const x = left + (head % width) * CELL + 1;
                grid.hline(x, x + 2, top + Math.floor(head / width) * 2 + 1, "█", TONE.tint);
            }
            // Each knocked-out wall sparks as it goes.
            for (const wall of round.braids) {
                const cell = wall >> 1;
                const age = clock - ((wall % 2 === 1 ? round.openSouth : round.openEast)[cell] ?? 0);
                if (age < 0 || age > 0.35) continue;
                const x = left + (cell % width) * CELL + 1;
                const y = top + Math.floor(cell / width) * 2 + 1;
                const tone = age < 0.18 ? TONE.tint : TONE.dim;
                if (wall % 2 === 1) grid.hline(x, x + 2, y + 1, "·", tone);
                else grid.put(x + 3, y, "·", tone);
            }
        }

        function drawFlood(round: Round, clock: number, found: number): void {
            const run = round.search;
            const step = (clock - SEARCH_START) * run.rate;
            const dfs = run.algorithm.name === "dfs";
            for (let cell = 0; cell < count; cell++) {
                const entered = run.entered[cell] ?? NEVER;
                const gone = run.left[cell] ?? NEVER;
                // A cell still on dfs's stack stays warm: it's the route being tried.
                if (entered > step) ages[cell] = Infinity;
                else if (dfs && gone > step) ages[cell] = 0.2 + Math.max(0, clock - found);
                else ages[cell] = (step - (dfs ? gone : entered)) / run.rate;
            }
            drawCells(round, clock, COOLING);
            for (let cell = 0; cell < count; cell++) {
                if ((run.seen[cell] ?? NEVER) > step || (run.entered[cell] ?? NEVER) <= step) continue;
                grid.put(left + (cell % width) * CELL + 2, top + Math.floor(cell / width) * 2 + 1, "·", TONE.tint);
            }
            if (step < run.steps) {
                const head = run.heads[Math.floor(step)] ?? 0;
                const x = left + (head % width) * CELL + 1;
                grid.hline(x, x + 2, top + Math.floor(head / width) * 2 + 1, "█", TONE.tint);
            }
        }

        /** The route, drawn back from G as it's found, then swept by a glint from S. */
        function drawRoute(round: Round, clock: number, found: number): void {
            const { path, arms } = round.search;
            const shown = Math.min(path.length, Math.floor(((clock - found) / TRACE) * path.length) + 1);
            const glint = ((clock - found - TRACE) / GLINT) * (path.length + 6) - 3;
            for (let k = 0; k < shown; k++) {
                const i = path.length - 1 - k;
                const cell = path[i] ?? 0;
                const arm = arms[i] ?? 0;
                const x = left + (cell % width) * CELL + 1;
                const y = top + Math.floor(cell / width) * 2 + 1;
                const tone = Math.abs(i - glint) < 2.5 ? TONE.text : TONE.tint;
                if (k === shown - 1 && shown < path.length) {
                    grid.put(x, y, arm & 4 ? "━" : " ", tone);
                    grid.put(x + 1, y, "●", TONE.text);
                    grid.put(x + 2, y, arm & 8 ? "━" : " ", tone);
                    continue;
                }
                grid.put(x, y, arm & 4 ? "━" : " ", tone);
                grid.put(x + 1, y, ROUTE[arm] ?? "━", tone);
                grid.put(x + 2, y, arm & 8 ? "━" : " ", tone);
                // The passage back toward S, once the cell there is drawn too.
                if (i === 0) continue;
                const back = path[i - 1] ?? 0;
                if (back === cell - 1) grid.put(x - 1, y, "━", tone);
                else if (back === cell + 1) grid.put(x + 3, y, "━", tone);
                else {
                    // A vertical step crosses a wall row: clear the corridor either side of it too.
                    const gap = back === cell - width ? y - 1 : y + 1;
                    grid.put(x, gap, " ", tone);
                    grid.put(x + 1, gap, "┃", tone);
                    grid.put(x + 2, gap, " ", tone);
                }
            }
        }

        function drawEnds(round: Round, reached: boolean): void {
            for (const [cell, label] of [
                [round.start, "S"],
                [round.goal, "G"],
            ] as const) {
                const x = left + (cell % width) * CELL + 1;
                const y = top + Math.floor(cell / width) * 2 + 1;
                const tone = label === "G" && !reached ? TONE.select : TONE.invert;
                grid.hline(x, x + 2, y, " ", tone);
                grid.put(x + 1, y, label, tone);
            }
        }

        /** Sweeps the maze away left of `front`, leaving the bare lattice the next round carves from. */
        function drawWipe(front: number): void {
            for (let x = left; x < Math.min(right, front); x++) {
                const onWall = (x - left) % CELL === 0;
                for (let y = top; y <= bottom; y++) {
                    const j = (y - top) / 2;
                    let glyph = onWall ? "│" : " ";
                    if (Number.isInteger(j) && !onWall) glyph = "─";
                    else if (Number.isInteger(j)) {
                        const arms =
                            (j > 0 ? 1 : 0) | (j < height ? 2 : 0) | (x > left ? 4 : 0) | (x < right - 1 ? 8 : 0);
                        glyph = WALLS[arms] ?? "┼";
                    }
                    grid.put(x, y, glyph, front - x < 2 ? TONE.dim : TONE.faint);
                }
            }
        }

        function drawHeader(round: Round, clock: number, found: number): void {
            const run = round.search;
            let x = left;
            if (clock < SEARCH_START) {
                x = grid.text(x, 0, "maze", TONE.tint);
                x = grid.text(x, 0, " · ", TONE.faint);
                x = grid.text(x, 0, "backtracker", TONE.muted);
                x = grid.text(x, 0, " · ", TONE.faint);
                grid.text(x, 0, `${width}×${height}`, TONE.text);
                grid.textRight(right, 0, clock < CARVE ? "carving…" : "braiding…", TONE.faint);
                return;
            }
            const step = Math.min(run.steps - 1, Math.floor((clock - SEARCH_START) * run.rate));
            const traced = Math.min(1, (clock - found) / TRACE);
            // The complexity goes first when the line, at its longest, wouldn't leave room for the verdict.
            const { name, cost } = run.algorithm;
            const longest = name.length + cost.length + 2 * String(count).length + 27;
            x = grid.text(x, 0, name, TONE.tint);
            if (longest <= right - left) {
                x = grid.text(x, 0, " · ", TONE.faint);
                x = grid.text(x, 0, cost, TONE.muted);
            }
            x = grid.text(x, 0, " · visited ", TONE.faint);
            x = grid.text(x, 0, String(run.visited[step] ?? 0), TONE.text);
            x = grid.text(x, 0, " · dist ", TONE.faint);
            if (clock < found) x = grid.text(x, 0, "?", TONE.faint);
            else x = grid.text(x, 0, String(Math.round(traced * (run.path.length - 1))), TONE.text);
            const room = right - x - 1;
            if (clock < found) {
                if (room >= 9) grid.textRight(right, 0, "running…", TONE.faint);
            } else if (room >= 10) {
                const end = grid.textRight(right, 0, ` ${Math.max(1, Math.round(run.steps / 20))}ms`, TONE.faint);
                grid.textRight(end, 0, "✓ AC", TONE.mint);
            } else if (room >= 5) grid.textRight(right, 0, "✓ AC", TONE.mint);
        }

        /** Carving progress, then the frontier's size over the search as a sparkline. */
        function drawFooter(round: Round, index: number, clock: number): void {
            const run = round.search;
            const end = grid.textRight(right, footer, `test ${index + 1}/${ALGORITHMS.length}`, TONE.faint);
            if (clock < SEARCH_START) {
                let carved = 0;
                for (const time of round.pushed) if (time <= clock) carved++;
                const x = grid.text(grid.text(left, footer, "carved ", TONE.faint), footer, String(carved), TONE.text);
                grid.text(x, footer, `/${count}`, TONE.faint);
                return;
            }
            const x = grid.text(left, footer, `${run.algorithm.frontier} `, TONE.faint);
            const span = Math.min(40, end - x - 2);
            const step = (clock - SEARCH_START) * run.rate;
            // Columns cover the longest search the round allows, so a quick one leaves its line short.
            const budget = count * run.algorithm.stepsPerCell;
            for (let i = 0; i < span; i++) {
                const at = Math.floor((i / span) * budget);
                if (at > step || at >= run.steps) break;
                const size = (run.frontier[at] ?? 0) / run.largest;
                const next = Math.floor(((i + 1) / span) * budget);
                const tone = next > step || next >= run.steps ? TONE.tint : TONE.dim;
                grid.put(x + i, footer, SPARK[Math.round(size * (SPARK.length - 1))] ?? "▁", tone);
            }
        }

        return (time) => {
            const t = ((time % LOOP) + LOOP) % LOOP;
            const index = Math.min(ALGORITHMS.length - 1, Math.floor(t / ROUND));
            const round = rounds[index];
            if (round === undefined) return;
            const clock = t - index * ROUND;
            const found = SEARCH_START + (round.search.steps - 1) / round.search.rate;

            drawWalls(round, clock);
            if (clock < SEARCH_START) drawCarving(round, clock);
            else drawFlood(round, clock, found);
            if (clock >= found) drawRoute(round, clock, found);
            if (clock >= BRAID_END - 0.1) drawEnds(round, clock >= found);
            if (clock > ROUND - WIPE) drawWipe(left + ((clock - (ROUND - WIPE)) / WIPE) * (right - left + 2));
            drawHeader(round, clock, found);
            if (footer >= 0) drawFooter(round, index, clock);
        };
    },
};
