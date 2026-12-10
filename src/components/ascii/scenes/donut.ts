// Munchy: a frosted donut with sprinkles spins beside the day's food log. A
// meal is typed into quick-add and logged every couple of seconds, the totals
// and macro bars counting up to match, until the day fills and starts over.
import { BIG_HEIGHT, bigText, bigWidth } from "../font";
import { TONE, type Grid, type Tone } from "../grid";
import { hash } from "../random";
import type { Scene } from "../scene";

/** Surface brightness from unlit to facing the light. */
const LUMINANCE = ".,-~:;=!*#$@";

/** Tube radius, ring radius and the camera's distance, in the torus's own units. */
const TUBE = 1;
const RING = 2;
const DISTANCE = 5;

const SPRINKLE_TONES: readonly Tone[] = [TONE.mint, TONE.accent, TONE.text, TONE.honey];

interface Food {
    readonly name: string;
    readonly kcal: number;
    readonly protein: number;
    readonly carbs: number;
    readonly fat: number;
}

const FOODS: readonly Food[] = [
    { name: "oat latte", kcal: 190, protein: 4, carbs: 28, fat: 7 },
    { name: "greek yogurt", kcal: 130, protein: 17, carbs: 6, fat: 4 },
    { name: "chicken bowl", kcal: 640, protein: 48, carbs: 62, fat: 18 },
    { name: "glazed donut", kcal: 452, protein: 5, carbs: 51, fat: 25 },
    { name: "protein shake", kcal: 160, protein: 30, carbs: 6, fat: 2 },
    { name: "salmon + rice", kcal: 590, protein: 38, carbs: 55, fat: 22 },
];

const GOAL = { kcal: 2200, protein: 150, carbs: 250, fat: 70 } as const;
const MACROS = ["protein", "carbs", "fat"] as const;

/** Seconds between meals, how long typing one takes, and how long its numbers count up. */
const INTERVAL = 1.9;
const TYPING = 0.8;
const COUNT_UP = 0.7;
/** A day: every meal, then a pause on the full log. */
const DAY = INTERVAL * FOODS.length + 2.5;

const PANEL_MIN = 24;
const PANEL_MAX = 46;

function easeOut(t: number): number {
    const clamped = Math.min(1, Math.max(0, t));
    return 1 - (1 - clamped) ** 3;
}

function thousands(value: number): string {
    return Math.round(value).toLocaleString("en-US");
}

/** The day's totals at `clock` seconds into it, the latest meal still counting up. */
function totals(clock: number): Food {
    const sum = { name: "", kcal: 0, protein: 0, carbs: 0, fat: 0 };
    FOODS.forEach((food, i) => {
        const share = easeOut((clock - (i * INTERVAL + TYPING)) / COUNT_UP);
        sum.kcal += food.kcal * share;
        sum.protein += food.protein * share;
        sum.carbs += food.carbs * share;
        sum.fat += food.fat * share;
    });
    return sum;
}

export const donut: Scene = {
    poster: 7.4,
    create(grid: Grid) {
        const { cols, rows, aspect } = grid;
        const depth = new Float32Array(cols * rows);

        // The donut fills the height; the log takes the rest of the width when there's room.
        const radius = (rows - 1) / 2;
        const donutWidth = Math.ceil(radius * aspect * 2.3);
        const panelWidth = Math.min(PANEL_MAX, cols - donutWidth - 3);
        const panel = panelWidth >= PANEL_MIN;
        const centerX = panel ? Math.max(radius * aspect * 1.15, (cols - panelWidth - 3) / 2) : cols / 2;
        const centerY = rows / 2 - (panel ? 0 : 0.5);
        const scaleY = (radius * DISTANCE) / (TUBE + RING) / 1.12;
        const scaleX = scaleY * aspect;

        // Sample the surface densely enough that neighbouring samples land in neighbouring cells.
        const thetaSteps = Math.ceil(radius * 11);
        const phiSteps = Math.ceil(radius * 34);
        const theta = Array.from({ length: thetaSteps }, (_, i) => (i / thetaSteps) * Math.PI * 2);
        const phi = Array.from({ length: phiSteps }, (_, i) => (i / phiSteps) * Math.PI * 2);
        const sinTheta = theta.map(Math.sin);
        const cosTheta = theta.map(Math.cos);
        const sinPhi = phi.map(Math.sin);
        const cosPhi = phi.map(Math.cos);
        // Frosting covers the top of the tube down to a wavy, dripping edge.
        const frostEdge = phi.map((angle) => -0.3 + 0.22 * Math.sin(angle * 5) + 0.1 * Math.sin(angle * 13 + 1));

        function drawDonut(time: number): void {
            depth.fill(0);
            // Phased so the poster frame catches the donut tipped toward the viewer, its hole showing.
            const a = 1.86 + time * 0.85;
            const b = time * 0.4 - 2.08;
            const sinA = Math.sin(a);
            const cosA = Math.cos(a);
            const sinB = Math.sin(b);
            const cosB = Math.cos(b);

            for (let i = 0; i < thetaSteps; i++) {
                const st = sinTheta[i] ?? 0;
                const ct = cosTheta[i] ?? 0;
                const circleX = RING + TUBE * ct;
                const circleY = TUBE * st;
                const sprinkleRow = Math.floor((i / thetaSteps) * 16);
                const nearRowMiddle = Math.abs((((i / thetaSteps) * 16) % 1) - 0.5) < 0.3;

                for (let j = 0; j < phiSteps; j++) {
                    const sp = sinPhi[j] ?? 0;
                    const cp = cosPhi[j] ?? 0;
                    const x = circleX * (cosB * cp + sinA * sinB * sp) - circleY * cosA * sinB;
                    const y = circleX * (sinB * cp - sinA * cosB * sp) + circleY * cosA * cosB;
                    const inverseZ = 1 / (DISTANCE + cosA * circleX * sp + circleY * sinA);
                    const col = Math.floor(centerX + scaleX * inverseZ * x);
                    const row = Math.floor(centerY - scaleY * inverseZ * y);
                    if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
                    const cell = row * cols + col;
                    if (inverseZ <= (depth[cell] ?? 0)) continue;
                    depth[cell] = inverseZ;

                    const light = cp * ct * sinB - cosA * ct * sp - sinA * st + cosB * (cosA * st - ct * sinA * sp);
                    const level = light > 0 ? Math.min(LUMINANCE.length - 1, Math.floor(light * 8)) : 0;
                    const glyph = LUMINANCE[level] ?? ".";
                    if (level <= 1) {
                        grid.put(col, row, glyph, TONE.faint);
                        continue;
                    }

                    let tone: Tone = level >= 10 ? TONE.text : TONE.tint;
                    if (-st > (frostEdge[j] ?? 0)) {
                        tone = level >= 10 ? TONE.text : TONE.rose;
                        const sprinkleCol = Math.floor((j / phiSteps) * 60);
                        const spot = hash(sprinkleRow, sprinkleCol, 3);
                        const nearColMiddle = Math.abs((((j / phiSteps) * 60) % 1) - 0.5) < 0.32;
                        if (spot < 0.4 && nearRowMiddle && nearColMiddle) {
                            tone = SPRINKLE_TONES[Math.floor(spot * 10) % SPRINKLE_TONES.length] ?? TONE.text;
                        }
                    }
                    grid.put(col, row, glyph, level <= 3 ? TONE.muted : tone);
                }
            }
        }

        function drawPanel(time: number): void {
            const left = cols - panelWidth - 1;
            const right = cols - 1;
            const clock = time % DAY;
            const logged = FOODS.filter((_, i) => clock >= i * INTERVAL + TYPING).length;
            const sum = totals(clock);
            const tall = rows >= 16;
            let y = 0;

            grid.text(left, y, "munchy", TONE.tint);
            grid.text(left + 7, y, "· today", TONE.faint);
            grid.textRight(right, y, `${logged}/${FOODS.length}${panelWidth >= 32 ? " meals" : ""}`, TONE.faint);
            y += 1;
            grid.hline(left, right - 1, y, "─", TONE.faint);
            y += 1;

            // Calories: big digits when there's room for them.
            const kcal = thousands(sum.kcal);
            if (tall && panelWidth >= bigWidth("0,000")) {
                bigText(grid, left, y, kcal, TONE.tint);
                const goal = `/ ${thousands(GOAL.kcal)} kcal`;
                const label = bigWidth("0,000") + goal.length + 2 <= panelWidth ? goal : "kcal";
                grid.textRight(right, y + BIG_HEIGHT - 1, label, TONE.faint);
                y += BIG_HEIGHT + 1;
            } else {
                const end = grid.text(left, y, kcal, TONE.tint);
                grid.text(end + 1, y, `/ ${thousands(GOAL.kcal)} kcal`, TONE.faint);
                y += 1;
            }
            const meter = panelWidth - 6;
            const filled = Math.min(1, sum.kcal / GOAL.kcal) * meter;
            grid.hline(left, left + meter - 1, y, "─", TONE.faint);
            grid.hline(left, left + Math.round(filled) - 1, y, "━", TONE.tint);
            grid.textRight(right, y, `${Math.round((sum.kcal / GOAL.kcal) * 100)}%`, TONE.muted);
            y += tall ? 2 : 1;

            // Macro gauges, drawn as lines so the three rows stay apart.
            const gauge = panelWidth - 13;
            for (const macro of MACROS) {
                const share = Math.min(1, sum[macro] / GOAL[macro]);
                grid.text(left, y, macro, TONE.muted);
                grid.hline(left + 8, left + 7 + gauge, y, "─", TONE.faint);
                if (share > 0)
                    grid.hline(left + 8, left + 7 + Math.max(1, Math.round(share * gauge)), y, "━", TONE.tint);
                grid.textRight(right, y, `${Math.round(sum[macro])}g`, TONE.text);
                y += 1;
            }
            y += 1;

            // Quick-add, then the log, newest first, as space allows.
            const typingIndex = Math.floor(clock / INTERVAL);
            const typing = FOODS[typingIndex];
            const into = clock - typingIndex * INTERVAL;
            let prompt = "";
            if (typing !== undefined && into < TYPING) {
                prompt = typing.name.slice(0, Math.ceil((into / (TYPING * 0.85)) * typing.name.length));
            }
            const cursorOn = Math.floor(time * 2.5) % 2 === 0 || prompt.length > 0;
            const end = grid.text(left, y, "› ", TONE.tint);
            const typed = grid.text(end, y, prompt, TONE.text);
            if (prompt.length === 0) grid.text(end + 1, y, "add a meal", TONE.faint);
            if (cursorOn) grid.put(typed, y, " ", TONE.invert);
            y += 1;

            for (let i = logged - 1; i >= 0 && y < rows; i--, y++) {
                const food = FOODS[i];
                if (food === undefined) continue;
                const age = clock - (i * INTERVAL + TYPING);
                const fresh = age < 0.9;
                const tone = fresh ? TONE.select : TONE.muted;
                if (fresh) grid.fill(left, y, panelWidth, 1, " ", TONE.select);
                grid.text(left, y, "+", fresh ? TONE.select : TONE.tint);
                const room = panelWidth - 11;
                const name = food.name.length > room ? `${food.name.slice(0, room - 1)}…` : food.name;
                grid.text(left + 2, y, name, tone);
                grid.textRight(right, y, `${food.kcal} kcal`, fresh ? TONE.select : TONE.faint);
            }
        }

        /** Without room for the log, the latest meal sits under the donut. */
        function drawCaption(time: number): void {
            const clock = time % DAY;
            const latest = FOODS.filter((_, i) => clock >= i * INTERVAL + TYPING).length - 1;
            const food = FOODS[Math.max(0, latest)];
            if (food === undefined || latest < 0) return;
            const line = `+ ${food.name}  ${food.kcal} kcal`;
            grid.text(Math.floor((cols - line.length) / 2), rows - 1, line, TONE.muted);
            grid.put(Math.floor((cols - line.length) / 2), rows - 1, "+", TONE.tint);
        }

        return (time) => {
            drawDonut(time);
            if (panel) drawPanel(time);
            else drawCaption(time);
        };
    },
};
