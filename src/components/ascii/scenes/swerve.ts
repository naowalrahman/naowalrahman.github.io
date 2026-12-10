// Jim, reteP, Izzi: StuyPulse's swerve robot, seen from above, running a
// five-note autonomous routine. It strafes between the notes and the speaker
// while spinning to face each one, and every module's arrow points where that
// wheel is really travelling: the chassis velocity plus its share of the spin.
// Vision brackets the next note, shots fly into the speaker, and the routine
// loops with the fifteen-second auto period.
import { TONE, type Grid, type Tone } from "../grid";
import { hash } from "../random";
import type { Scene } from "../scene";

/** Seconds in the autonomous period, and in one loop of the scene. */
const PERIOD = 15;

/** Note positions, as fractions of the field across and down: the wing notes, then the centre line. */
const NOTES = [
    { name: "W1", u: 0.33, v: 0.29 },
    { name: "W2", u: 0.33, v: 0.5 },
    { name: "W3", u: 0.33, v: 0.71 },
    { name: "C1", u: 0.85, v: 0.09 },
    { name: "C2", u: 0.85, v: 0.3 },
    { name: "C3", u: 0.85, v: 0.5 },
    { name: "C4", u: 0.85, v: 0.7 },
    { name: "C5", u: 0.85, v: 0.91 },
] as const;

const CENTER_LINE = 0.85;

interface Waypoint {
    /** Seconds into the auto. */
    readonly t: number;
    readonly u: number;
    readonly v: number;
    /** The note intaken here; without one, the robot shoots here unless it is parking. */
    readonly note?: number;
    /** When vision locks onto that note. */
    readonly acquire?: number;
    /** Where the robot waits out the end of the period, facing the speaker. */
    readonly park?: boolean;
}

/** The routine: the preload, then each note driven over and shot on the move. */
const ROUTE: readonly Waypoint[] = [
    { t: 0.4, u: 0.16, v: 0.5 },
    { t: 1.9, u: 0.33, v: 0.5, note: 1, acquire: 14.6 },
    { t: 3.1, u: 0.2, v: 0.36 },
    { t: 4.3, u: 0.33, v: 0.29, note: 0, acquire: 3.3 },
    { t: 5.4, u: 0.46, v: 0.3 },
    { t: 7.3, u: 0.85, v: 0.3, note: 4, acquire: 5.5 },
    { t: 9.3, u: 0.5, v: 0.44 },
    { t: 11.0, u: 0.33, v: 0.71, note: 2, acquire: 9.5 },
    { t: 12.4, u: 0.19, v: 0.62 },
    { t: 13.9, u: 0.15, v: 0.51, park: true },
];

/** Seconds a shot takes to reach the speaker. */
const FLIGHT = 0.32;
/** When intaken notes are put back for the next match, and the preload loaded. */
const RESPAWN = 13.9;
const PRELOAD = 14.4;

/** The field's size in metres, wall to just past the centre line, for the readouts. */
const FIELD_LENGTH = 9.7;
const FIELD_WIDTH = 8.21;
/** Each module's offset from the robot's centre, in metres. */
const MODULE_OFFSET = 0.29;
const MAX_SPEED = 4.6;

/** Arrows by direction, clockwise on screen from pointing right. */
const ARROWS = "→↘↓↙←↖↑↗";

const MODULES = [
    { name: "FL", forward: 1, left: 1 },
    { name: "FR", forward: 1, left: -1 },
    { name: "BL", forward: -1, left: 1 },
    { name: "BR", forward: -1, left: -1 },
] as const;

const PANEL_WIDTH = 28;
const PANEL_MIN_COLS = 86;

/** Seconds either side of a moment, for measuring velocity off the spline. */
const STEP = 0.01;
/** Seconds of driving the trail shows behind the robot. */
const TRAIL = 1.6;

/** The robot's four sides as (forward, across) corner pairs in half-widths; the front side last, so it wins its corners. */
const SIDES = [
    [-1, -1, 1, -1],
    [-1, 1, -1, -1],
    [1, 1, -1, 1],
    [1, -1, 1, 1],
] as const;

interface Pose {
    x: number;
    y: number;
    heading: number;
}

interface LogEntry {
    readonly t: number;
    readonly shot: boolean;
    readonly label: string;
    readonly detail: string;
}

function arrow(dx: number, dy: number): string {
    const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return ARROWS[(sector + 8) % 8] ?? "·";
}

/** The shortest signed turn from angle `a` to angle `b`. */
function turn(a: number, b: number): number {
    return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/** Seconds from `from` forward to `to`, around the loop. */
function since(from: number, to: number): number {
    return (((to - from) % PERIOD) + PERIOD) % PERIOD;
}

/** A readout with a sign column, so the digits never jump sideways. */
function signed(value: number): string {
    const text = Math.abs(value).toFixed(1);
    return value < -0.05 ? `-${text}` : ` ${text}`;
}

export const swerve: Scene = {
    poster: 2.75,
    create(grid: Grid) {
        const { cols, rows, aspect } = grid;
        const panel = cols >= PANEL_MIN_COLS;
        const fieldCols = panel ? cols - PANEL_WIDTH - 2 : cols;
        // The field's inside, in world units: columns across, and rows scaled by the aspect down,
        // so the robot can turn without stretching.
        const insideWidth = fieldCols - 2;
        const insideHeight = (rows - 2) * aspect;
        const worldX = (u: number): number => 1 + u * insideWidth;
        const worldY = (v: number): number => (1 + v * (rows - 2)) * aspect;
        const side = Math.min(13, Math.max(6, insideHeight * 0.37));
        const half = side / 2;
        let turnCos = 1;
        let turnSin = 0;
        const speakerX = 0;
        const speakerY = worldY(0.5);
        const speakerRow = Math.floor(speakerY / aspect);

        // The route as keyframes, padded with the last one before and the first two after, so every
        // segment has neighbours for its tangents.
        const count = ROUTE.length;
        const times = new Float64Array(count + 3);
        const xs = new Float64Array(count + 3);
        const ys = new Float64Array(count + 3);
        const headings = new Float64Array(count + 3);
        const raw = ROUTE.map((point, i) => {
            const note = point.note === undefined ? undefined : NOTES[point.note];
            const x = worldX(note?.u ?? point.u);
            const y = worldY(note?.v ?? point.v);
            if (note === undefined) return { x, y, heading: Math.atan2(speakerY - y, speakerX - x) };
            // Intake first: face along the approach from the previous waypoint.
            const previous = ROUTE[(i + count - 1) % count] ?? point;
            return { x, y, heading: Math.atan2(y - worldY(previous.v), x - worldX(previous.u)) };
        });
        let heading = raw[0]?.heading ?? 0;
        const unwrapped = raw.map((point) => (heading += turn(heading, point.heading)));
        // Whole turns the robot makes over one loop, so the heading carries on seamlessly into the next.
        const last = unwrapped[count - 1] ?? 0;
        const fullTurn = Math.round((last + turn(last, raw[0]?.heading ?? 0) - (unwrapped[0] ?? 0)) / (Math.PI * 2));
        for (let j = 0; j < count + 3; j++) {
            const i = (j - 1 + count) % count;
            const lap = Math.floor((j - 1) / count);
            const point = raw[i];
            times[j] = (ROUTE[i]?.t ?? 0) + lap * PERIOD;
            xs[j] = point?.x ?? 0;
            ys[j] = point?.y ?? 0;
            headings[j] = (unwrapped[i] ?? 0) + lap * fullTurn * Math.PI * 2;
        }
        const tangent = (values: Float64Array, j: number): number =>
            ((values[j + 1] ?? 0) - (values[j - 1] ?? 0)) / ((times[j + 1] ?? 1) - (times[j - 1] ?? 0));
        const tx = Float64Array.from(xs, (_, j) => (j > 0 && j < count + 2 ? tangent(xs, j) : 0));
        const ty = Float64Array.from(ys, (_, j) => (j > 0 && j < count + 2 ? tangent(ys, j) : 0));
        const th = Float64Array.from(headings, (_, j) => (j > 0 && j < count + 2 ? tangent(headings, j) : 0));
        const start = times[1] ?? 0;

        /** The robot's pose at `time`: a cubic Hermite spline through the keyframes, position and heading alike. */
        function pose(time: number, out: Pose): void {
            let clock = start + since(start, time);
            if (clock >= start + PERIOD) clock -= PERIOD;
            let j = 1;
            while (j < count && (times[j + 1] ?? Infinity) <= clock) j++;
            const t0 = times[j] ?? 0;
            const span = (times[j + 1] ?? t0 + 1) - t0;
            const s = (clock - t0) / span;
            const s2 = s * s;
            const s3 = s2 * s;
            const a = 2 * s3 - 3 * s2 + 1;
            const b = (s3 - 2 * s2 + s) * span;
            const c = -2 * s3 + 3 * s2;
            const d = (s3 - s2) * span;
            out.x = a * (xs[j] ?? 0) + b * (tx[j] ?? 0) + c * (xs[j + 1] ?? 0) + d * (tx[j + 1] ?? 0);
            out.y = a * (ys[j] ?? 0) + b * (ty[j] ?? 0) + c * (ys[j + 1] ?? 0) + d * (ty[j + 1] ?? 0);
            out.heading = a * (headings[j] ?? 0) + b * (th[j] ?? 0) + c * (headings[j + 1] ?? 0) + d * (th[j + 1] ?? 0);
        }

        const here: Pose = { x: 0, y: 0, heading: 0 };
        const ahead: Pose = { x: 0, y: 0, heading: 0 };
        const behind: Pose = { x: 0, y: 0, heading: 0 };
        const velocity = { x: 0, y: 0, spin: 0 };
        function measure(time: number): void {
            pose(time + STEP, ahead);
            pose(time - STEP, behind);
            velocity.x = (ahead.x - behind.x) / (2 * STEP);
            velocity.y = (ahead.y - behind.y) / (2 * STEP);
            velocity.spin = (ahead.heading - behind.heading) / (2 * STEP);
        }
        /** Field-relative chassis speeds in m/s and rad/s, y and ω counterclockwise-positive as on the robot. */
        const chassis = { vx: 0, vy: 0, omega: 0 };
        function readouts(): void {
            chassis.vx = (velocity.x / insideWidth) * FIELD_LENGTH;
            chassis.vy = (-velocity.y / insideHeight) * FIELD_WIDTH;
            chassis.omega = -velocity.spin;
        }

        // The whole route as a sparse dotted line, a dot every few units along it so it reads as one
        // thread. The dots the robot passed in the last moment light up as its trail.
        const routeCells: number[] = [];
        const routeTimes: number[] = [];
        let travelled = Infinity;
        pose(start, behind);
        for (let i = 1; i <= 2400; i++) {
            const time = start + (i / 2400) * PERIOD;
            pose(time, here);
            travelled += Math.hypot(here.x - behind.x, here.y - behind.y);
            behind.x = here.x;
            behind.y = here.y;
            if (travelled < 3) continue;
            travelled = 0;
            const col = Math.floor(here.x);
            const row = Math.floor(here.y / aspect);
            if (row < 1 || row > rows - 2 || col < 1 || col > fieldCols - 2) continue;
            routeCells.push(row * cols + col);
            routeTimes.push(time % PERIOD);
        }

        // What happened when, for the log, the scoreboard and the shots in flight.
        const shots = ROUTE.filter((point) => point.note === undefined && point.park !== true);
        const events: LogEntry[] = [];
        for (const point of ROUTE) {
            if (point.park === true) continue;
            if (point.note !== undefined) {
                const confidence = 0.88 + hash(point.note, 7) * 0.09;
                events.push({
                    t: point.t,
                    shot: false,
                    label: `intake ${NOTES[point.note]?.name ?? ""}`,
                    detail: confidence.toFixed(2),
                });
            } else {
                const number = shots.indexOf(point) + 1;
                const metres = Math.hypot(point.u * FIELD_LENGTH, (point.v - 0.5) * FIELD_WIDTH);
                events.push({
                    t: point.t,
                    shot: true,
                    label: `shot ${number}/${shots.length}`,
                    detail: `${metres.toFixed(1)} m`,
                });
            }
        }

        function noteVisible(index: number, clock: number): boolean {
            const pick = ROUTE.find((point) => point.note === index);
            if (pick === undefined) return true;
            return clock < pick.t - 0.1 || clock >= RESPAWN + index * 0.12;
        }

        function holding(clock: number): boolean {
            if (clock >= PRELOAD || clock < (ROUTE[0]?.t ?? 0)) return true;
            let held = false;
            for (const point of ROUTE) if (point.t <= clock && point.park !== true) held = point.note !== undefined;
            return held;
        }

        function drawField(clock: number): void {
            const right = fieldCols - 1;
            // Carpet seams, sparse enough to read as texture rather than as a path.
            for (let row = 2; row < rows - 1; row += 3) {
                for (let col = 4; col < right - 1; col += 8) grid.put(col, row, "+", TONE.faint);
            }
            const centre = Math.floor(worldX(CENTER_LINE));
            grid.vline(centre, 1, rows - 2, "¦", TONE.faint);
            grid.box(0, 0, fieldCols, rows, TONE.muted, "round");
            // The subwoofer: a low bumper in front of the speaker.
            const reach = Math.max(2, Math.round(side * 0.35));
            grid.hline(1, reach, speakerRow - 2, "─", TONE.faint);
            grid.hline(1, reach, speakerRow + 2, "─", TONE.faint);
            grid.vline(reach, speakerRow - 1, speakerRow + 1, "│", TONE.faint);
            grid.put(reach, speakerRow - 2, "╮", TONE.faint);
            grid.put(reach, speakerRow + 2, "╯", TONE.faint);
            routeCells.forEach((cell, i) => {
                const trail = since(routeTimes[i] ?? 0, clock) < TRAIL;
                grid.put(cell % cols, Math.floor(cell / cols), "·", trail ? TONE.dim : TONE.faint);
            });
        }

        function drawSpeaker(clock: number): void {
            let flash = 0;
            for (const shot of shots) {
                const after = since(shot.t + FLIGHT, clock);
                if (after < 0.5) flash = 1 - after / 0.5;
            }
            const tone: Tone = flash > 0.5 ? TONE.text : flash > 0 ? TONE.honey : TONE.muted;
            grid.vline(0, speakerRow - 1, speakerRow + 1, "┃", tone);
            if (flash > 0.3) grid.put(1, speakerRow, "+", TONE.honey);
        }

        function drawNotes(clock: number): void {
            NOTES.forEach((note, i) => {
                if (!noteVisible(i, clock)) return;
                const col = Math.floor(worldX(note.u));
                const row = Math.floor(worldY(note.v) / aspect);
                const back = since(RESPAWN + i * 0.12, clock);
                const glyph = back < 0.2 ? "·" : "○";
                grid.put(col, row, glyph, back < 0.45 ? TONE.text : TONE.honey);
            });
        }

        /** In the half second before a shot, a dashed aim line marching from the robot to the speaker. */
        function drawAim(clock: number): void {
            for (const shot of shots) {
                const until = since(clock, shot.t);
                if (until > 0.5) continue;
                const fromRow = here.y / aspect;
                const dx = 1.5 - here.x;
                const dy = speakerRow + 0.5 - fromRow;
                const angle = ((Math.atan2(dy * aspect, dx) * 180) / Math.PI + 180) % 180;
                const stroke = angle < 22.5 || angle >= 157.5 ? "-" : angle < 67.5 ? "\\" : angle < 112.5 ? "|" : "/";
                const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
                const phase = Math.floor(until * 24);
                const tone: Tone = until < 0.18 ? TONE.tint : TONE.dim;
                for (let step = 0; step <= steps; step++) {
                    if ((step + phase) % 3 === 0) continue;
                    grid.put(here.x + (dx * step) / steps, fromRow + (dy * step) / steps, stroke, tone);
                }
            }
        }

        function drawShots(time: number, clock: number): void {
            for (const shot of shots) {
                const flown = since(shot.t, clock);
                if (flown > FLIGHT) continue;
                pose(time - flown, behind);
                const k = flown / FLIGHT;
                const fromRow = behind.y / aspect;
                const x = behind.x + (speakerX + 1 - behind.x) * k;
                const y = fromRow + (speakerRow + 0.5 - fromRow) * k;
                const dx = (speakerX + 1 - behind.x) / 12;
                const dy = (speakerRow + 0.5 - fromRow) / 12;
                grid.put(x - dx * 2, y - dy * 2, "·", TONE.dim);
                grid.put(x - dx, y - dy, "•", TONE.honey);
                grid.put(x, y, "○", TONE.honey);
            }
        }

        /** Vision's bracket on the note the robot is going for, tightening as it locks on. */
        function drawVision(clock: number): void {
            for (const point of ROUTE) {
                if (point.note === undefined || point.acquire === undefined) continue;
                const locked = since(point.acquire, clock);
                if (locked >= since(point.acquire, point.t - 0.12)) continue;
                const note = NOTES[point.note];
                if (note === undefined) continue;
                const col = Math.floor(worldX(note.u));
                const row = Math.floor(worldY(note.v) / aspect);
                const pull = Math.max(0, 1 - locked / 0.4);
                const spreadX = 2 + Math.round(pull * pull * 3);
                const spreadY = 1 + Math.round(pull * pull * 1);
                const tone: Tone = pull > 0 ? TONE.dim : TONE.tint;
                grid.put(col - spreadX, row - spreadY, "┌", tone);
                grid.put(col + spreadX, row - spreadY, "┐", tone);
                grid.put(col - spreadX, row + spreadY, "└", tone);
                grid.put(col + spreadX, row + spreadY, "┘", tone);
                const jitter = (hash(point.note, Math.floor(clock * 5)) - 0.5) * 0.03;
                const confidence = Math.min(0.99, 0.88 + hash(point.note, 7) * 0.09 + jitter).toFixed(2);
                // The label goes on the bracket's far side from the robot, or beside it, and never over it.
                const robotAbove = here.y / aspect < row;
                for (let attempt = 0; attempt < 4; attempt++) {
                    const vertical = attempt < 2;
                    const below = vertical && (attempt === 0) === robotAbove;
                    const labelRow = vertical ? (below ? row + spreadY + 1 : row - spreadY - 1) : row;
                    const labelCol = vertical
                        ? Math.min(fieldCols - 11, Math.max(1, col - 4))
                        : attempt === 2
                          ? col + spreadX + 2
                          : col - spreadX - 11;
                    if (labelRow < 1 || labelRow > rows - 2 || labelCol < 1 || labelCol + 9 > fieldCols - 2) continue;
                    let clear = true;
                    for (let i = 0; i < 9 && clear; i++) {
                        clear = !insideRobot(labelCol + i + 0.5, (labelRow + 0.5) * aspect, 1.5);
                    }
                    if (!clear) continue;
                    grid.text(labelCol, labelRow, "note ", TONE.faint);
                    grid.text(labelCol + 5, labelRow, confidence, pull > 0 ? TONE.muted : TONE.text);
                    break;
                }
            }
        }

        /** Whether world point (x, y) is within `margin` of the robot's square. */
        function insideRobot(x: number, y: number, margin: number): boolean {
            const dx = x - here.x;
            const dy = y - here.y;
            const forward = dx * turnCos + dy * turnSin;
            const across = -dx * turnSin + dy * turnCos;
            return Math.max(Math.abs(forward), Math.abs(across)) <= half + margin;
        }

        /**
         * The robot: its turned square filled cell by cell, its outline traced in half-block pixels so the
         * sides stay one stroke thick at any heading, the front side bright. Each module's arrow sits just
         * outside its corner.
         */
        function drawRobot(clock: number): void {
            const reach = half * Math.SQRT2 + 1;
            const top = Math.max(1, Math.floor((here.y - reach) / aspect));
            const bottom = Math.min(rows - 2, Math.ceil((here.y + reach) / aspect));
            const left = Math.max(1, Math.floor(here.x - reach));
            const right = Math.min(fieldCols - 2, Math.ceil(here.x + reach));
            for (let row = top; row <= bottom; row++) {
                for (let col = left; col <= right; col++) {
                    if (insideRobot(col + 0.5, (row + 0.5) * aspect, 0)) grid.put(col, row, "▒", TONE.dim);
                }
            }
            // Pixels are a column wide and half a row tall; sampling each side every 0.4 pixel leaves no gaps.
            const pixelHeight = aspect / 2;
            for (const [fromForward, fromAcross, toForward, toAcross] of SIDES) {
                const x0 = here.x + (fromForward * turnCos - fromAcross * turnSin) * half;
                const y0 = here.y + (fromForward * turnSin + fromAcross * turnCos) * half;
                const x1 = here.x + (toForward * turnCos - toAcross * turnSin) * half;
                const y1 = here.y + (toForward * turnSin + toAcross * turnCos) * half;
                const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) / pixelHeight) / 0.4);
                const tone: Tone = fromForward === 1 && toForward === 1 ? TONE.text : TONE.tint;
                for (let step = 0; step <= steps; step++) {
                    const x = x0 + ((x1 - x0) * step) / steps;
                    const y = y0 + ((y1 - y0) * step) / steps;
                    const row = Math.floor(y / aspect);
                    if (x < 1 || x >= fieldCols - 1 || row < 1 || row > rows - 2) continue;
                    grid.pixel(x, y / pixelHeight, tone);
                }
            }
            for (const module of MODULES) {
                const forward = module.forward * half;
                const across = -module.left * half;
                const dx = forward * turnCos - across * turnSin;
                const dy = forward * turnSin + across * turnCos;
                // The wheel moves with the chassis, plus the spin carrying it around the centre.
                const vx = velocity.x - velocity.spin * dy;
                const vy = velocity.y + velocity.spin * dx;
                const glyph = Math.hypot(vx, vy) > 0.6 ? arrow(vx, vy) : "·";
                // Step out along the diagonal until the arrow's cell is clear of the body.
                const reachOut = Math.hypot(dx, dy);
                for (let step = 0.4; step < 5; step += 0.4) {
                    const col = Math.floor(here.x + dx + (dx / reachOut) * step);
                    const row = Math.floor((here.y + dy + (dy / reachOut) * step) / aspect);
                    if (insideRobot(col + 0.5, (row + 0.5) * aspect, 0.9)) continue;
                    if (col >= 1 && col <= fieldCols - 2 && row >= 1 && row <= rows - 2)
                        grid.put(col, row, glyph, TONE.text);
                    break;
                }
            }
            if (holding(clock)) grid.put(here.x, here.y / aspect, "○", TONE.honey);
        }

        function drawBorders(clock: number): void {
            const right = fieldCols - 1;
            const remaining = Math.ceil(PERIOD - clock - 1e-6);
            let col = grid.text(2, 0, " ", TONE.muted);
            col = grid.text(col, 0, "AUTO", TONE.invert);
            col = grid.text(col, 0, ` 0:${String(remaining).padStart(2, "0")}`, TONE.text);
            col = grid.text(col, 0, ` · ${shots.length}-note `, TONE.muted);
            const full = ` vx ${signed(chassis.vx)}  vy ${signed(chassis.vy)} m/s  ω ${signed(chassis.omega)} rad/s `;
            const compact = ` vx ${signed(chassis.vx)} vy ${signed(chassis.vy)} ω ${signed(chassis.omega)} `;
            const minimal = ` ${Math.hypot(chassis.vx, chassis.vy).toFixed(1)} m/s ω ${signed(chassis.omega)} `;
            const room = fieldCols - col - 2;
            const speeds = room >= full.length ? full : room >= compact.length ? compact : minimal;
            if (fieldCols - col >= speeds.length + 2) {
                const from = grid.textRight(right - 1, 0, speeds, TONE.muted);
                // The numbers in the readout are brighter than their labels.
                for (let i = 0; i < speeds.length; i++) {
                    const glyph = speeds[i] ?? " ";
                    if ((glyph >= "0" && glyph <= "9") || glyph === "." || glyph === "-")
                        grid.paint(from + i, 0, TONE.text);
                }
            }
            col = grid.text(2, rows - 1, " 694 ", TONE.tint);
            grid.text(col, rows - 1, "Izzi ", TONE.muted);
            let scored = 0;
            for (const shot of shots) if (clock >= shot.t + FLIGHT) scored++;
            grid.textRight(right - 1, rows - 1, ` scored ${scored}/${shots.length} `, TONE.muted);
            grid.textRight(right - 2, rows - 1, `${scored}/${shots.length}`, scored > 0 ? TONE.text : TONE.muted);
        }

        function drawPanel(time: number, clock: number): void {
            const left = fieldCols + 2;
            const right = cols;
            let y = 0;
            grid.text(left, y, "setpoint gen", TONE.tint);
            grid.textRight(right, y, "50 Hz", TONE.faint);
            y += 1;
            grid.hline(left, right - 1, y, "─", TONE.faint);
            y += 1;
            if (rows >= 16) {
                grid.text(left, y, "mod  angle", TONE.faint);
                grid.textRight(right, y, "m/s", TONE.faint);
                y += 1;
            }

            // Robot-relative module states, each flipped to within 90° of forward as the real controller does.
            const facing = -here.heading;
            const cos = Math.cos(facing);
            const sin = Math.sin(facing);
            const forwardSpeed = chassis.vx * cos + chassis.vy * sin;
            const leftSpeed = -chassis.vx * sin + chassis.vy * cos;
            const barWidth = PANEL_WIDTH - 17;
            for (const module of MODULES) {
                const vx = forwardSpeed - chassis.omega * module.left * MODULE_OFFSET;
                const vy = leftSpeed + chassis.omega * module.forward * MODULE_OFFSET;
                let angle = (Math.atan2(vy, vx) * 180) / Math.PI;
                let speed = Math.hypot(vx, vy);
                if (Math.abs(angle) > 90) {
                    angle -= Math.sign(angle) * 180;
                    speed = -speed;
                }
                grid.text(left, y, module.name, TONE.muted);
                grid.put(left + 3, y, Math.abs(speed) < 0.05 ? "·" : arrow(-vy, -vx), TONE.tint);
                grid.textRight(left + 9, y, `${Math.round(angle)}°`, TONE.text);
                // Lines rather than block bars, so the four rows stay separate.
                const filled = Math.round(Math.min(1, Math.abs(speed) / MAX_SPEED) * barWidth);
                grid.hline(left + 10, left + 9 + barWidth, y, "─", TONE.faint);
                if (filled > 0) grid.hline(left + 10, left + 9 + filled, y, "━", TONE.tint);
                grid.textRight(right, y, signed(speed), TONE.text);
                y += 1;
            }
            y += 1;

            // Chassis speed over the last few seconds.
            const graphHeight = rows >= 16 ? 3 : 2;
            const graphWidth = PANEL_WIDTH - 9;
            const base = y + graphHeight - 1;
            for (let i = 0; i < graphWidth; i++) {
                measure(time - (graphWidth - 1 - i) * 0.16);
                readouts();
                const speed = Math.hypot(chassis.vx, chassis.vy);
                grid.barUp(
                    left + 4 + i,
                    base,
                    (speed / MAX_SPEED) * graphHeight,
                    i === graphWidth - 1 ? TONE.tint : TONE.dim,
                );
            }
            measure(time);
            readouts();
            grid.text(left, base - graphHeight + 1, "|v|", TONE.muted);
            grid.textRight(right, base, Math.hypot(chassis.vx, chassis.vy).toFixed(1), TONE.text);
            y = base + 2;

            // The log, newest first.
            for (let i = events.length - 1; i >= 0 && y < rows; i--) {
                const event = events[i];
                if (event === undefined || event.t > clock) continue;
                const fresh = clock - event.t < 0.8;
                if (fresh) grid.fill(left, y, PANEL_WIDTH, 1, " ", TONE.select);
                grid.text(left, y, event.t.toFixed(1).padStart(4, " "), fresh ? TONE.select : TONE.faint);
                grid.text(
                    left + 5,
                    y,
                    event.shot ? "»" : "✓",
                    fresh ? TONE.select : event.shot ? TONE.honey : TONE.tint,
                );
                grid.text(left + 7, y, event.label, fresh ? TONE.select : TONE.muted);
                grid.textRight(right, y, event.detail, fresh ? TONE.select : TONE.faint);
                y += 1;
            }
        }

        return (time) => {
            const clock = since(0, time);
            pose(time, here);
            turnCos = Math.cos(here.heading);
            turnSin = Math.sin(here.heading);
            measure(time);
            readouts();
            drawField(clock);
            drawSpeaker(clock);
            drawAim(clock);
            drawNotes(clock);
            drawVision(clock);
            drawShots(time, clock);
            drawRobot(clock);
            drawBorders(clock);
            if (panel) drawPanel(time, clock);
        };
    },
};
