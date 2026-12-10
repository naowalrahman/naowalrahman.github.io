// EcoVentures: a topographic map of the Rockies, drawn as contour lines only,
// the contours slowly breathing in and out. Wildfire haze drifts across it on
// a north-easterly wind, past streaks of moving air, and each destination's
// air quality reading rises and falls as the haze passes over it. A traveller
// tours the destinations along a dotted route, pausing at each one.
import { TONE, type Grid, type Tone } from "../grid";
import { hash, noise } from "../random";
import type { Scene } from "../scene";

/** Seconds before everything (tour, haze, wind, breathing) repeats. */
const LOOP = 32;

/** Contour intervals from the lowest point on the map to the highest, and how many lines apart the index contours are. */
const LEVELS = 7;
const INDEX_EVERY = 4;

/** A mountain: centre as a fraction of the map, height, and spread in map heights. */
interface Peak {
    readonly x: number;
    readonly y: number;
    readonly height: number;
    readonly spreadX: number;
    readonly spreadY: number;
}

const PEAKS: readonly Peak[] = [
    { x: 0.27, y: 0.45, height: 1, spreadX: 0.5, spreadY: 0.38 },
    { x: 0.72, y: 0.55, height: 0.8, spreadX: 0.42, spreadY: 0.4 },
    { x: 0.52, y: 0.05, height: 0.35, spreadX: 0.3, spreadY: 0.25 },
    { x: 0.97, y: 0.1, height: 0.4, spreadX: 0.3, spreadY: 0.3 },
];

/** A destination: position as a fraction of the map, and its air quality with no haze over it. */
interface Place {
    readonly name: string;
    readonly x: number;
    readonly y: number;
    readonly clean: number;
}

const TOUR: readonly Place[] = [
    { name: "Banff", x: 0.08, y: 0.8, clean: 18 },
    { name: "Lake Louise", x: 0.42, y: 0.3, clean: 12 },
    { name: "Jasper", x: 0.66, y: 0.12, clean: 9 },
    { name: "Canmore", x: 0.6, y: 0.86, clean: 22 },
];

const SHORT_TOUR: readonly Place[] = [
    { name: "Banff", x: 0.1, y: 0.82, clean: 18 },
    { name: "Lake Louise", x: 0.3, y: 0.28, clean: 12 },
    { name: "Canmore", x: 0.66, y: 0.58, clean: 22 },
];

/** A haze plume: where it starts its drift, its row as a fraction of the map, and its half-size in map heights. */
interface Plume {
    readonly start: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly strength: number;
}

const PLUMES: readonly Plume[] = [
    { start: 0.05, y: 0.18, width: 0.45, height: 0.24, strength: 1.05 },
    { start: 0.45, y: 0.62, width: 0.525, height: 0.26, strength: 1.15 },
    { start: 0.8, y: 0.42, width: 0.3, height: 0.16, strength: 0.7 },
];

/** Glyphs a wind streak is drawn in, head first; the wind blows right to left. */
const STREAK = "≈~~-- -";

/** Of each leg of the tour, the share spent resting at the destination before setting off. */
const DWELL = 0.24;

/** Arrows by heading, starting east and turning clockwise on screen. */
const ARROWS = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"] as const;

interface Box {
    readonly left: number;
    readonly right: number;
    readonly row: number;
}

export const topo: Scene = {
    poster: 11.2,
    create(grid: Grid) {
        const { cols, rows, aspect } = grid;
        const top = 1;
        const height = rows - top;
        const unit = height * aspect;

        // Elevation at every cell's centre.
        const elevation = new Float32Array(cols * rows);
        let summit = { col: 0, row: 0, height: -Infinity };
        let lowest = Infinity;
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const u = (col + 0.5) / unit;
                const v = (row + 0.5 - top) / unit;
                let h = 0.2 * noise(u * 2, v * 2, 7);
                for (const peak of PEAKS) {
                    const dx = (u - (peak.x * cols) / unit) / peak.spreadX;
                    const dy = (v - (peak.y * height) / unit) / peak.spreadY;
                    h += peak.height * Math.exp(-(dx * dx + dy * dy));
                }
                elevation[row * cols + col] = h;
                if (row >= top) lowest = Math.min(lowest, h);
                if (h > summit.height && row > top + 1 && row < rows - 2 && col > 2 && col < cols - 12) {
                    summit = { col, row, height: h };
                }
            }
        }
        // Narrow maps squeeze the same mountains together, so they get one line fewer.
        const interval = (summit.height - lowest) / (cols < 72 ? LEVELS - 1 : LEVELS);

        // The slope never changes (breathing lifts the whole map at once), so each cell's contour glyph is fixed.
        // A line running more across than down is found between a cell and the ones above and below it, a steep
        // one between a cell and its sides: testing only that way keeps every line one stroke thick.
        const glyphs: string[] = [];
        const shallow = new Uint8Array(cols * rows);
        const at = (c: number, r: number) =>
            elevation[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))] ?? 0;
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const slopeX = at(col + 1, row) - at(col - 1, row);
                const slopeY = at(col, row + 1) - at(col, row - 1);
                shallow[row * cols + col] = Math.abs(slopeY) > Math.abs(slopeX) ? 1 : 0;
                const angle = ((Math.atan2(slopeX, -slopeY / aspect) * 180) / Math.PI + 180) % 180;
                // Lines are drawn on their uphill side, so a level line with the slope falling away below sits
                // at the foot of its cell.
                const level = slopeY < 0 ? "_" : "-";
                glyphs.push(angle < 22.5 || angle >= 157.5 ? level : angle < 67.5 ? "\\" : angle < 112.5 ? "|" : "/");
            }
        }
        const bands = new Int16Array(cols * rows);
        const haze = new Float32Array(cols * rows);

        const places = cols >= 66 && rows >= 14 ? TOUR : SHORT_TOUR;
        const pins = places.map((place) => ({
            ...place,
            col: Math.round(1 + place.x * (cols - 3)),
            row: Math.round(top + 1 + place.y * (height - 2)),
        }));

        // Labels sit right of their pin, or left when they would run off the map or crowd an earlier label.
        const labels: Box[] = [];
        for (const pin of pins) {
            const width = pin.name.length + 9;
            const right = { left: pin.col + 2, right: pin.col + 1 + width, row: pin.row };
            const left = { left: pin.col - 1 - width, right: pin.col - 2, row: pin.row };
            const crowded = labels.some(
                (box) => Math.abs(box.row - pin.row) <= 1 && box.left <= right.right + 2 && box.right >= right.left - 2,
            );
            labels.push(right.right <= cols - 2 && !crowded ? right : left);
        }

        // Cells the pins and their labels own, which the ripple and traveller keep clear of.
        const taken = new Uint8Array(cols * rows);
        labels.forEach((box, i) => {
            const pin = pins[i];
            for (let col = Math.max(0, box.left - 1); col <= Math.min(cols - 1, box.right + 1); col++) {
                taken[box.row * cols + col] = 1;
            }
            if (pin === undefined) return;
            for (let col = Math.max(0, pin.col - 1); col <= Math.min(cols - 1, pin.col + 1); col++) {
                taken[pin.row * cols + col] = 1;
            }
        });

        // The route: a gentle curve between each pair of destinations, dotted at even spacing.
        const SAMPLES = 120;
        const legs = pins.map((from, i) => {
            const to = pins[(i + 1) % pins.length] ?? from;
            const dx = to.col - from.col;
            const dy = (to.row - from.row) * aspect;
            const bend = i % 2 === 0 ? 0.22 : -0.22;
            const control = {
                x: (from.col + to.col) / 2 - dy * bend,
                y: (from.row + to.row) / 2 + (dx * bend) / aspect,
            };
            const xs = new Float32Array(SAMPLES + 1);
            const ys = new Float32Array(SAMPLES + 1);
            const along = new Float32Array(SAMPLES + 1);
            for (let s = 0; s <= SAMPLES; s++) {
                const t = s / SAMPLES;
                const a = (1 - t) * (1 - t);
                const b = 2 * (1 - t) * t;
                const c = t * t;
                xs[s] = a * from.col + b * control.x + c * to.col;
                ys[s] = a * from.row + b * control.y + c * to.row;
                if (s > 0) {
                    const step = Math.hypot(
                        (xs[s] ?? 0) - (xs[s - 1] ?? 0),
                        ((ys[s] ?? 0) - (ys[s - 1] ?? 0)) * aspect,
                    );
                    along[s] = (along[s - 1] ?? 0) + step;
                }
            }
            return { xs, ys, along, length: along[SAMPLES] ?? 0 };
        });
        const starts = legs.map((_, i) => legs.slice(0, i).reduce((sum, leg) => sum + leg.length, 0));
        const routeLength = legs.reduce((sum, leg) => sum + leg.length, 0);

        const dots: { col: number; row: number; at: number }[] = [];
        legs.forEach((leg, i) => {
            let next = 0;
            for (let s = 0; s <= SAMPLES; s++) {
                const at = leg.along[s] ?? 0;
                if (at < next) continue;
                next = at + 2;
                const col = Math.round(leg.xs[s] ?? 0);
                const row = Math.round(leg.ys[s] ?? 0);
                const last = dots[dots.length - 1];
                if (last !== undefined && last.col === col && last.row === row) continue;
                if (pins.some((pin) => Math.abs(pin.col - col) <= 1 && pin.row === row)) continue;
                dots.push({ col, row, at: (starts[i] ?? 0) + at });
            }
        });

        // Wind streaks, more on bigger maps, each at its own pace.
        const streaks = Array.from({ length: Math.round((cols * height) / 260) + 2 }, (_, i) => ({
            row: top + 1 + Math.floor(hash(i, 1, 5) * (height - 2)),
            start: hash(i, 2, 5),
            laps: 2 + Math.floor(hash(i, 3, 5) * 2),
            length: 4 + Math.floor(hash(i, 4, 5) * 4),
        }));

        const summitLabel = `▲ ${Math.round(2400 + summit.height * 900).toLocaleString("en-US")}`;
        const summitBox: Box = {
            left: summit.col,
            right: summit.col + summitLabel.length - 1,
            row: summit.row,
        };
        const showSummit =
            !labels.some(
                (box) =>
                    box.row >= summitBox.row - 1 &&
                    box.row <= summitBox.row + 1 &&
                    box.left <= summitBox.right + 1 &&
                    box.right >= summitBox.left - 1,
            ) &&
            !pins.some(
                (pin) =>
                    Math.abs(pin.row - summitBox.row) <= 1 &&
                    pin.col >= summitBox.left - 2 &&
                    pin.col <= summitBox.right + 2,
            );
        if (showSummit)
            taken.fill(1, summitBox.row * cols + summitBox.left - 1, summitBox.row * cols + summitBox.right + 2);

        function drawHaze(phase: number): void {
            haze.fill(0);
            for (let p = 0; p < PLUMES.length; p++) {
                const plume = PLUMES[p];
                if (plume === undefined) continue;
                const radiusX = plume.width * unit;
                const radiusY = plume.height * height;
                const span = cols + radiusX * 3;
                // One crossing per loop, leftward and a little south: a wind from the north-east.
                const progress = (plume.start + phase) % 1;
                const centerX = cols + radiusX * 1.5 - progress * span;
                const centerY = top + plume.y * height + progress * height * 0.22 - height * 0.1;
                const swirl = phase * Math.PI * 2;
                const left = Math.max(0, Math.floor(centerX - radiusX * 1.3));
                const right = Math.min(cols - 1, Math.ceil(centerX + radiusX * 1.3));
                const upper = Math.max(top, Math.floor(centerY - radiusY * 1.3));
                const lower = Math.min(rows - 1, Math.ceil(centerY + radiusY * 1.3));
                for (let row = upper; row <= lower; row++) {
                    const dy = (row - centerY) / radiusY;
                    for (let col = left; col <= right; col++) {
                        const dx = (col - centerX) / radiusX;
                        const reach = dx * dx + dy * dy;
                        if (reach > 1.7) continue;
                        // The billows ride with the plume and churn slowly on a circle through noise space.
                        const billow = noise(
                            dx * 2.4 + Math.cos(swirl) * 0.8,
                            dy * 1.6 + Math.sin(swirl) * 0.8,
                            31 + p,
                        );
                        const amount = plume.strength * Math.exp(-reach * 1.6) * (0.35 + billow * 0.9);
                        const cell = row * cols + col;
                        haze[cell] = (haze[cell] ?? 0) + amount;
                    }
                }
            }
        }

        function drawContours(phase: number): void {
            const breath = Math.sin(phase * Math.PI * 2) * interval * 0.3;
            for (let i = 0; i < bands.length; i++) {
                bands[i] = Math.floor(((elevation[i] ?? 0) - lowest + breath) / interval);
            }
            for (let row = top; row < rows; row++) {
                for (let col = 0; col < cols; col++) {
                    const cell = row * cols + col;
                    const band = bands[cell] ?? 0;
                    const edge =
                        shallow[cell] === 1
                            ? (row > top && (bands[cell - cols] ?? band) < band) ||
                              (row < rows - 1 && (bands[cell + cols] ?? band) < band)
                            : (col > 0 && (bands[cell - 1] ?? band) < band) ||
                              (col < cols - 1 && (bands[cell + 1] ?? band) < band);
                    if (!edge) continue;
                    const smog = haze[cell] ?? 0;
                    let tone: Tone = band % INDEX_EVERY === 0 ? TONE.tint : TONE.faint;
                    if (smog > 0.85) tone = TONE.rose;
                    else if (smog > 0.45) tone = TONE.honey;
                    grid.put(col, row, glyphs[cell] ?? "-", tone);
                }
            }
        }

        function fillHaze(phase: number): void {
            // The smoke's grain is fixed to the air, not the screen: it slides left with the wind, one lap a loop.
            const drift = cols + 24;
            const shift = Math.floor(phase * drift);
            for (let row = top; row < rows; row++) {
                for (let col = 0; col < cols; col++) {
                    const smog = haze[row * cols + col] ?? 0;
                    if (smog < 0.3 || grid.glyphAt(col, row) !== " ") continue;
                    const grain = hash((col + shift) % drift, row, 3);
                    const density = Math.min(0.55, (smog - 0.3) * 0.8);
                    if (grain >= density) continue;
                    if (smog > 0.85) grid.put(col, row, grain < density * 0.45 ? "•" : ":", TONE.rose);
                    else grid.put(col, row, smog > 0.6 && grain < density * 0.4 ? ":" : "·", TONE.honey);
                }
            }
        }

        function drawWind(phase: number): void {
            for (const streak of streaks) {
                const span = cols + streak.length + 8;
                const head = Math.floor(cols + 4 - ((streak.start + phase * streak.laps) % 1) * span);
                for (let i = 0; i < streak.length; i++) {
                    const col = head + i;
                    const glyph = STREAK[Math.floor((i / streak.length) * STREAK.length)] ?? "-";
                    if (glyph === " ") continue;
                    grid.put(col, streak.row, glyph, i === 0 ? TONE.muted : TONE.faint);
                }
            }
        }

        /** Where the traveller is: which leg, how far along it, and its distance along the whole route. */
        function journey(phase: number): { leg: number; into: number; t: number; at: number } {
            const clock = phase * legs.length;
            const leg = Math.floor(clock) % legs.length;
            const into = clock - Math.floor(clock);
            const travel = Math.min(1, Math.max(0, (into - DWELL) / (1 - DWELL)));
            const t = travel * travel * (3 - 2 * travel);
            const path = legs[leg];
            const at = (starts[leg] ?? 0) + (path?.along[Math.round(t * SAMPLES)] ?? 0);
            return { leg, into, t, at };
        }

        function drawRoute(at: number): void {
            const trail = Math.min(routeLength * 0.4, 40);
            for (const dot of dots) {
                const behind = (at - dot.at + routeLength) % routeLength;
                const tone = behind < trail * 0.5 ? TONE.tint : behind < trail ? TONE.dim : TONE.faint;
                grid.put(dot.col, dot.row, "·", tone);
            }
        }

        function drawRipple(pin: { col: number; row: number }, age: number): void {
            if (age > 1.4) return;
            const radius = 1.5 + age * 6;
            const points = Math.ceil(radius * 3);
            for (let i = 0; i < points; i++) {
                const angle = (i / points) * Math.PI * 2;
                const col = Math.round(pin.col + Math.cos(angle) * radius);
                const row = Math.round(pin.row + (Math.sin(angle) * radius) / aspect);
                if (row < top || row >= rows || col < 0 || col >= cols || taken[row * cols + col] === 1) continue;
                grid.put(col, row, "·", age < 0.7 ? TONE.tint : TONE.dim);
            }
        }

        function drawPins(phase: number, leg: number, into: number): void {
            const here = into < DWELL ? leg : -1;
            if (here >= 0) {
                const pin = pins[here];
                if (pin !== undefined) drawRipple(pin, (into * LOOP) / legs.length);
            }

            pins.forEach((pin, i) => {
                const box = labels[i];
                if (box === undefined) return;
                // Read the air over the pin and its neighbours, so the number moves smoothly as haze passes.
                let smog = 0;
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -2; dx <= 2; dx++) smog += haze[(pin.row + dy) * cols + pin.col + dx] ?? 0;
                }
                const wobble = Math.sin((phase * 2 + i * 0.37) * Math.PI * 2) * 2;
                const aqi = Math.round(pin.clean + wobble + Math.max(0, smog / 15 - 0.08) * 150);
                const reading = String(aqi);
                const active = i === here;

                grid.fill(box.left - 1, box.row, box.right - box.left + 3, 1, " ");
                grid.put(pin.col - 1, pin.row, " ");
                grid.put(pin.col + 1, pin.row, " ");
                grid.put(pin.col, pin.row, "●", active ? TONE.text : TONE.tint);
                grid.text(box.left, box.row, pin.name, active ? TONE.text : TONE.muted);
                grid.text(box.right - 3 - reading.length, box.row, "AQI", TONE.faint);
                grid.text(
                    box.right + 1 - reading.length,
                    box.row,
                    reading,
                    aqi <= 50 ? TONE.mint : aqi <= 100 ? TONE.honey : TONE.rose,
                );
            });
        }

        function drawTraveller(leg: number, t: number): void {
            const path = legs[leg];
            if (path === undefined || t <= 0 || t >= 1) return;
            const s = Math.min(SAMPLES - 1, Math.floor(t * SAMPLES));
            const x = path.xs[s] ?? 0;
            const y = path.ys[s] ?? 0;
            const heading = Math.atan2(((path.ys[s + 1] ?? y) - y) * aspect, (path.xs[s + 1] ?? x) - x);
            const octant = Math.round((heading / (Math.PI * 2)) * 8 + 8) % 8;
            const col = Math.round(x);
            const row = Math.round(y);
            if (taken[row * cols + col] === 1) return;
            grid.put(col, row, ARROWS[octant] ?? "→", TONE.text);
        }

        function drawHeader(phase: number): void {
            const title = "ecoventures";
            const subtitle = " · air quality";
            const speed = Math.round(12 + Math.sin(phase * Math.PI * 6) * 1.6 + Math.sin(phase * Math.PI * 10) * 0.8);
            const wind = `wind ${speed} km/h NE`;
            const wide = cols >= title.length + subtitle.length + wind.length + 6;
            grid.fill(0, 0, cols, 1, " ");
            let end = grid.text(1, 0, title, TONE.tint);
            if (wide) end = grid.text(end, 0, subtitle, TONE.faint);
            const start = grid.textRight(cols - 1, 0, wind, TONE.muted);
            grid.text(start + 5, 0, String(speed), TONE.text);
            if (cols >= end + wind.length + 6) grid.put(start - 2, 0, "↙", TONE.tint);

            // The AQI key sits in the bottom corner on maps wide enough to spare it.
            const key = "● good ● fair ● poor";
            if (cols < 90) return;
            const left = cols - 1 - key.length;
            const row = rows - 1;
            if (labels.some((box) => box.row === row && box.right >= left - 2)) return;
            if (pins.some((pin) => pin.row === row && pin.col >= left - 2)) return;
            grid.fill(left - 1, row, key.length + 2, 1, " ");
            grid.text(left, row, key, TONE.faint);
            grid.put(left, row, "●", TONE.mint);
            grid.put(left + 7, row, "●", TONE.honey);
            grid.put(left + 14, row, "●", TONE.rose);
        }

        return (time) => {
            const phase = (((time % LOOP) + LOOP) % LOOP) / LOOP;
            const { leg, into, t, at } = journey(phase);
            drawHaze(phase);
            drawContours(phase);
            fillHaze(phase);
            drawWind(phase);
            drawRoute(at);
            if (showSummit) {
                grid.fill(summitBox.left - 1, summitBox.row, summitLabel.length + 2, 1, " ");
                grid.text(summitBox.left, summitBox.row, summitLabel, TONE.muted);
                grid.put(summitBox.left, summitBox.row, "▲", TONE.text);
            }
            drawPins(phase, leg, into);
            drawTraveller(leg, t);
            drawHeader(phase);
        };
    },
};
