// Aucta: a live auction room. The current bid stands in big digits that roll
// over like an odometer whenever a bid lands, every second or two, and each
// bid winds the soft-close countdown back up. When it finally runs out (going
// once, going twice…) the price rolls over to SOLD, the winner is named, and
// the next lot opens. Three lots, then the room starts over.
import { BIG_HEIGHT, bigText, bigWidth } from "../font";
import { TONE, type Grid, type Tone } from "../grid";
import { hash, noise } from "../random";
import type { Scene } from "../scene";

interface Bid {
    /** Seconds after the lot opens. */
    readonly at: number;
    readonly bidder: string;
    readonly amount: number;
}

interface Lot {
    readonly number: string;
    readonly name: string;
    readonly year: string;
    readonly opening: number;
    /** The lowest price the seller will take; the lot sells only once a bid meets it. */
    readonly reserve: number;
    readonly bids: readonly Bid[];
}

// Each lot holds a carry (…975 → 2,000) somewhere, so the odometer gets to ripple.
const LOTS: readonly Lot[] = [
    {
        number: "042",
        name: "Leica M3",
        year: "1954",
        opening: 1650,
        reserve: 1800,
        bids: [
            { at: 0.9, bidder: "@mira", amount: 1700 },
            { at: 2.1, bidder: "@kenji", amount: 1750 },
            { at: 3.3, bidder: "@mira", amount: 1825 },
            { at: 4.6, bidder: "@oskar", amount: 1900 },
            { at: 5.8, bidder: "@mira", amount: 1975 },
            // A snipe during "going twice".
            { at: 9.1, bidder: "@kenji", amount: 2000 },
        ],
    },
    {
        number: "043",
        name: "Eames Lounge",
        year: "1956",
        opening: 4200,
        reserve: 4600,
        bids: [
            { at: 0.9, bidder: "@juno", amount: 4300 },
            { at: 2.0, bidder: "@theo", amount: 4450 },
            { at: 3.4, bidder: "@ade", amount: 4500 },
            { at: 4.5, bidder: "@juno", amount: 4650 },
            { at: 5.9, bidder: "@theo", amount: 4850 },
            { at: 7.0, bidder: "@juno", amount: 5000 },
        ],
    },
    {
        number: "044",
        name: "Omega Speedmaster",
        year: "1969",
        opening: 6800,
        reserve: 7200,
        bids: [
            { at: 0.9, bidder: "@ade", amount: 6900 },
            { at: 2.2, bidder: "@lena", amount: 7000 },
            { at: 3.3, bidder: "@oskar", amount: 7250 },
            { at: 4.8, bidder: "@ade", amount: 7500 },
            { at: 6.1, bidder: "@lena", amount: 7600 },
        ],
    },
];

/** Countdown seconds a bid restores, and countdown seconds per real second: the room's clock runs hot. */
const RESET = 10;
const SPEED = 2.5;
const GOING_ONCE = 6;
const GOING_TWICE = 3;
/** Seconds a sold lot stays up before the next one opens. */
const HOLD = 2.4;
/** Seconds a letter takes to roll over, and the delay between neighbouring letters. */
const ROLL = 0.38;
const STAGGER = 0.07;
/** Seconds freshly rolled digits stay bright, a new feed row slides in, and it stays highlighted. */
const FRESH = 0.9;
const SLIDE = 0.25;
const HIGHLIGHT = 1;
/** Seconds a step in the price chart takes to rise. */
const RISE = 0.3;
/** Feed column offsets: bidders are at most 6 characters. */
const PRICE_COLUMN = 8;
const PANEL_MIN = 26;
/** Rows the price chart may take, so it never outweighs the bid. */
const CHART_MAX = 6;
const PANEL_MAX = 36;
/** Rows of room vitals under the feed, and the rows the feed keeps above them (six bids and the opening). */
const VITALS = 5;
const FEED_MIN = 7;
/** Partial cells in eighths, for the chart's stepped edge. */
const EIGHTHS = " ▁▂▃▄▅▆▇█";
/** Seconds between samples of the watcher count. */
const SAMPLE = 1.7;

/** How many people are watching during the `step`th sample. */
function watchers(step: number): number {
    return 32 + Math.floor(noise(step * 0.45, 0, 7) * 14);
}

function money(amount: number): string {
    return `$${amount.toLocaleString("en-US")}`;
}

interface Slot {
    readonly lot: Lot;
    readonly start: number;
    /** Seconds from opening until the hammer falls. */
    readonly span: number;
    /** The opening price, then the price after each bid, formatted. */
    readonly prices: readonly string[];
    readonly gains: readonly string[];
    readonly final: number;
    /** The reserve, formatted, and the index of the bid that meets it. */
    readonly reserve: string;
    readonly reserveAt: number;
}

const SCHEDULE: readonly Slot[] = (() => {
    let start = 0;
    return LOTS.map((lot) => {
        const last = lot.bids[lot.bids.length - 1];
        const span = (last?.at ?? 0) + RESET / SPEED;
        const slot: Slot = {
            lot,
            start,
            span,
            prices: [money(lot.opening), ...lot.bids.map((bid) => money(bid.amount))],
            gains: lot.bids.map((bid, i) => `↑ +${bid.amount - (lot.bids[i - 1]?.amount ?? lot.opening)}`),
            final: last?.amount ?? lot.opening,
            reserve: money(lot.reserve),
            reserveAt: lot.bids.findIndex((bid) => bid.amount >= lot.reserve),
        };
        start += span + HOLD;
        return slot;
    });
})();

const CYCLE = SCHEDULE.reduce((sum, slot) => sum + slot.span + HOLD, 0);

/** The widest the big price (or SOLD) gets. */
const BID_WIDTH = Math.max(bigWidth("SOLD"), ...SCHEDULE.flatMap((slot) => slot.prices.map(bigWidth)));

function easeOut(t: number): number {
    const clamped = Math.min(1, Math.max(0, t));
    return 1 - (1 - clamped) ** 3;
}

/** The lot's price at `clock` seconds after opening, each step rising over RISE seconds. */
function priceAt(lot: Lot, clock: number): number {
    let price = lot.opening;
    for (const bid of lot.bids) {
        if (clock < bid.at) break;
        price += (bid.amount - price) * easeOut((clock - bid.at) / RISE);
    }
    return price;
}

/**
 * Writes `to` in the big font, rolling each letter that differs from `from`
 * up and out while its replacement rolls in from below, right to left like a
 * carry rippling up an odometer. `age` is seconds since the change.
 */
function rollText(grid: Grid, x: number, y: number, from: string, to: string, age: number, tone: Tone, fresh: Tone) {
    const length = Math.max(from.length, to.length);
    // Strings of different lengths lay out differently, so every letter rolls.
    const relaid = from.length !== to.length;
    let rank = 0;
    for (let i = 0; i < length; i++) if (relaid || from[i] !== to[i]) rank++;
    let fromX = x;
    let toX = x;
    for (let i = 0; i < length; i++) {
        const old = from[i];
        const next = to[i];
        if (!relaid && old === next && next !== undefined) {
            bigText(grid, toX, y, next, tone);
        } else {
            rank--;
            const delay = rank * STAGGER;
            const shift = Math.round(easeOut((age - delay) / ROLL) * (BIG_HEIGHT + 1));
            if (old !== undefined) bigText(grid, fromX, y - shift, old, tone, y, y + BIG_HEIGHT);
            if (next !== undefined) {
                const settled = age > delay + ROLL + FRESH;
                bigText(grid, toX, y + BIG_HEIGHT + 1 - shift, next, settled ? tone : fresh, y, y + BIG_HEIGHT);
            }
        }
        if (old !== undefined) fromX += bigWidth(old) + 1;
        if (next !== undefined) toX += bigWidth(next) + 1;
    }
}

export const auction: Scene = {
    poster: 9.75,
    create(grid: Grid) {
        const { cols, rows } = grid;

        // The feed takes the right side when the bid still fits beside it.
        const panelWidth = Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, cols * 0.34)));
        const panel = cols - panelWidth - 3 >= BID_WIDTH + 4;
        const feedX = cols - panelWidth - 1;
        const leftEnd = panel ? feedX - 3 : cols - 1;
        const bidX = 1;
        // The countdown sits in a box at the far end of the bid's row, or inline before the bar when it can't.
        const timerX = Math.max(bidX + BID_WIDTH + 2, leftEnd + 1 - "going twice…".length);
        const timerBox = timerX + "going twice…".length <= leftEnd + 1;
        // The bid and the timer box share rows 3–5, with "going twice…" under the box.
        const barRow = 7;
        const infoRow = barRow + 1;
        const areaTop = infoRow + 2;
        const area = rows - areaTop;
        // Without the panel, a compact feed comes first and the chart only joins it when there's height to spare.
        const besideFeed = panel ? area : area - 4;
        const chart = besideFeed >= 3;
        const feedRows = panel ? 0 : chart ? 3 : area;
        const chartHeight = Math.min(CHART_MAX, besideFeed);
        // Under the feed, the room's vitals fill the rest of the column when there's height for both.
        const spare = rows - 4 - FEED_MIN;
        const vitals = panel && spare >= 2 ? Math.min(VITALS, spare) : 0;
        const feedBottom = vitals > 0 ? rows - vitals - 1 : rows;

        function drawHeader(slot: Slot, clock: number, now: number): void {
            const { lot } = slot;
            let x = grid.text(1, 0, `lot #${lot.number}`, TONE.faint);
            grid.text(x + 1, 0, "·", TONE.faint);
            const full = `${lot.name} (${lot.year})`;
            const watching = `${watchers(Math.floor(now / SAMPLE))} watching`;
            let name = x + 3 + full.length <= cols - 1 ? full : lot.name;
            name = name.slice(0, Math.ceil((clock / 0.4) * name.length));
            x = grid.text(x + 3, 0, name, TONE.muted);
            if (x + 2 + watching.length <= cols - 1) grid.textRight(cols - 1, 0, watching, TONE.faint);
            grid.hline(0, cols - 1, 1, "─", TONE.faint);
        }

        /** One row of the bid feed: who, how much, by how much; the newest slides in highlighted. */
        function drawEntry(
            x: number,
            width: number,
            y: number,
            bid: Bid,
            price: string,
            gain: string,
            age: number,
            depth: number,
            won: boolean,
        ): void {
            const slide = Math.round((1 - easeOut(age / SLIDE)) * width);
            const left = x + slide;
            const right = x + width + slide;
            const lit = won || age < HIGHLIGHT;
            if (lit) {
                grid.fill(left - 1, y, width + 1, 1, " ", TONE.select);
                grid.text(left, y, bid.bidder, TONE.select);
                grid.text(left + PRICE_COLUMN, y, price, TONE.select);
                grid.textRight(right, y, won ? "✓ won" : gain, TONE.select);
                return;
            }
            const latest = depth === 0;
            const old = depth >= 3;
            grid.text(left, y, bid.bidder, latest ? TONE.text : old ? TONE.faint : TONE.muted);
            grid.text(left + PRICE_COLUMN, y, price, latest ? TONE.text : old ? TONE.faint : TONE.muted);
            grid.textRight(right, y, gain, latest ? TONE.tint : TONE.faint);
        }

        function drawFeed(
            slot: Slot,
            clock: number,
            landed: number,
            sold: boolean,
            x: number,
            width: number,
            top: number,
            bottom: number,
        ): void {
            let y = top;
            for (let i = landed - 1; i >= 0 && y < bottom; i--, y++) {
                const bid = slot.lot.bids[i];
                if (bid === undefined) continue;
                const depth = landed - 1 - i;
                const price = slot.prices[i + 1] ?? "";
                const gain = slot.gains[i] ?? "";
                drawEntry(x, width, y, bid, price, gain, clock - bid.at, depth, sold && depth === 0);
            }
            if (panel && y < bottom) grid.text(x, y, `opened at ${slot.prices[0] ?? ""}`, TONE.faint);
        }

        /**
         * The lot's price so far as a stepped line, with a faint hatch beneath it
         * rather than a solid fill, and the current price riding the leading edge.
         */
        function drawChart(slot: Slot, clock: number, price: string, x0: number, x1: number): void {
            const width = x1 - x0;
            const bottom = rows - 1;
            const low = slot.lot.opening;
            const lead = Math.min(width - 1, Math.floor((Math.min(clock, slot.span) / slot.span) * (width - 1)));
            let topRow = bottom;
            for (let col = 0; col < width; col++) {
                const x = x0 + col;
                if (col > lead) {
                    grid.put(x, bottom, "┈", TONE.faint);
                    continue;
                }
                const value = priceAt(slot.lot, (col / (width - 1)) * slot.span);
                const height = 0.5 + ((value - low) / (slot.final - low)) * (chartHeight - 0.5);
                const whole = Math.floor(height);
                const part = Math.round((height - whole) * 8);
                topRow = bottom - (part > 0 ? whole : whole - 1);
                if ((x & 1) === 0 && topRow < bottom) grid.vline(x, topRow + 1, bottom, "│", TONE.faint);
                grid.put(x, topRow, part > 0 ? (EIGHTHS[part] ?? "█") : "█", col === lead ? TONE.text : TONE.tint);
            }
            if (x0 + lead + 3 + price.length <= x1) grid.text(x0 + lead + 1, topRow, ` ${price} `, TONE.muted);
            else grid.textRight(x1, topRow - 1, price, TONE.muted);
        }

        /** The room's vitals under the feed: who's watching, the reserve, the bidders, and the site's speed. */
        function drawVitals(slot: Slot, index: number, clock: number, landed: number, now: number): void {
            const right = cols - 1;
            let y = rows - vitals - 1;
            grid.hline(feedX - 1, right, y, "─", TONE.faint);
            grid.put(feedX - 2, y, "├", TONE.faint);
            y++;

            const step = Math.floor(now / SAMPLE);
            const spark = panelWidth - 15;
            grid.text(feedX, y, "watching", TONE.faint);
            for (let k = 0; k < spark; k++) {
                const level = (watchers(step - spark + 1 + k) - 31) / 14;
                grid.barUp(feedX + 10 + k, y, level, k === spark - 1 ? TONE.tint : TONE.dim);
            }
            grid.textRight(right, y, String(watchers(step)), TONE.text);
            if (++y >= rows) return;

            // Meeting the reserve is its own small moment, highlighted like a new bid.
            const metBid = slot.lot.bids[slot.reserveAt];
            const met = metBid !== undefined && landed > slot.reserveAt;
            const lit = met && clock - metBid.at < HIGHLIGHT;
            if (lit) grid.fill(feedX - 1, y, panelWidth + 1, 1, " ", TONE.select);
            grid.text(feedX, y, "reserve", lit ? TONE.select : TONE.faint);
            const reserve = grid.textRight(right, y, slot.reserve, lit ? TONE.select : TONE.muted);
            grid.textRight(reserve - 1, y, met ? "✓ met" : "not met", lit ? TONE.select : met ? TONE.mint : TONE.faint);
            if (++y >= rows) return;

            let bidders = 0;
            for (let i = 0; i < landed; i++) {
                const name = slot.lot.bids[i]?.bidder;
                let seen = false;
                for (let j = 0; j < i; j++) seen ||= slot.lot.bids[j]?.bidder === name;
                if (!seen) bidders++;
            }
            grid.text(feedX, y, "bidders", TONE.faint);
            grid.textRight(right, y, `${bidders} in the room`, TONE.muted);
            if (++y >= rows) return;

            grid.text(feedX, y, "latency", TONE.faint);
            grid.textRight(right, y, `p95 ${31 + Math.floor(hash(index, landed, 5) * 14)}ms`, TONE.muted);
            if (++y >= rows) return;

            grid.text(feedX, y, "pagespeed", TONE.faint);
            const score = grid.textRight(right, y, "100", TONE.mint);
            grid.textRight(score - 1, y, "✓", TONE.mint);
        }

        return (time) => {
            const now = ((time % CYCLE) + CYCLE) % CYCLE;
            let index = 0;
            while (index < SCHEDULE.length - 1 && now >= (SCHEDULE[index + 1]?.start ?? CYCLE)) index++;
            const slot = SCHEDULE[index];
            if (slot === undefined) return;
            const { lot } = slot;
            const clock = now - slot.start;
            const sold = clock >= slot.span;
            let landed = 0;
            while (landed < lot.bids.length && clock >= (lot.bids[landed]?.at ?? Infinity)) landed++;
            const lastAt = landed === 0 ? 0 : (lot.bids[landed - 1]?.at ?? 0);
            const leader = lot.bids[landed - 1];
            const price = slot.prices[landed] ?? "";
            const remaining = sold ? 0 : Math.max(0, RESET - (clock - lastAt) * SPEED);
            const sinceBid = clock - lastAt;
            const soldAge = clock - slot.span;

            drawHeader(slot, clock, now);

            // The label over the bid, and the size of the latest raise popping up beside it.
            grid.text(bidX, 2, sold ? "hammer price" : "current bid", TONE.faint);
            if (!sold && landed > 0 && sinceBid < 2) {
                const pop = sinceBid < 0.5 ? TONE.text : sinceBid < 1.3 ? TONE.tint : TONE.dim;
                grid.text(bidX + 13, 2, slot.gains[landed - 1] ?? "", pop);
            }

            // The big price, rolling over on each bid and to SOLD at the hammer.
            if (sold) {
                const flash = soldAge < 1.6 && Math.sin(soldAge * Math.PI * 2.5) < 0 ? TONE.tint : TONE.text;
                rollText(grid, bidX, 3, price, "SOLD", soldAge, flash, flash);
            } else {
                const from = landed === 0 ? "SOLD" : (slot.prices[landed - 1] ?? "");
                rollText(grid, bidX, 3, from, price, sinceBid, TONE.tint, TONE.text);
            }

            // The countdown: a box ticking down, and a bar draining under the bid.
            const going = remaining <= GOING_TWICE ? "going twice…" : remaining <= GOING_ONCE ? "going once…" : "";
            const clockText = `00:${String(Math.ceil(remaining)).padStart(2, "0")}`;
            const tense = !sold && remaining <= GOING_TWICE;
            // Each tick lands with a thump once it's going twice.
            const thump = tense && Math.ceil(remaining) - remaining < 0.12 * SPEED;
            const fresh = !sold && sinceBid < 0.5;
            const digits = sold ? TONE.faint : tense ? TONE.honey : TONE.text;
            let barX = bidX;
            if (timerBox) {
                grid.text(timerX, 2, sold ? "closed" : "closes in", TONE.faint);
                const frame = tense ? TONE.honey : fresh ? TONE.tint : TONE.muted;
                grid.box(timerX, 3, 9, 3, frame, thump ? "heavy" : "round");
                grid.text(timerX + 2, 4, clockText, digits);
                if (sold) grid.text(timerX, 6, "✓ sold", TONE.mint);
                else if (going !== "") grid.text(timerX, 6, going, TONE.honey);
            } else {
                barX = grid.text(bidX, barRow, clockText, digits) + 1;
            }
            // A bid winds the bar back up from wherever it had drained to; a new lot fills it from empty.
            const before =
                landed === 0 ? 0 : Math.max(0, RESET - (lastAt - (lot.bids[landed - 2]?.at ?? 0)) * SPEED) / RESET;
            const fill = fresh ? before + (1 - before) * easeOut(sinceBid / 0.3) : remaining / RESET;
            const barEnd = leftEnd - 1;
            const filled = barX + Math.round(fill * (barEnd - barX + 1)) - 1;
            grid.hline(barX, barEnd, barRow, "─", TONE.faint);
            if (filled >= barX) grid.hline(barX, filled, barRow, "━", tense ? TONE.honey : TONE.tint);

            // Who leads, or who won.
            if (sold && leader !== undefined) {
                let x = grid.text(bidX, infoRow, "✓", TONE.mint);
                x = grid.text(x + 1, infoRow, "sold to", TONE.muted);
                x = grid.text(x + 1, infoRow, leader.bidder, TONE.tint);
                x = grid.text(x + 1, infoRow, "for", TONE.muted);
                grid.text(x + 1, infoRow, price, TONE.text);
            } else if (!timerBox && going !== "") {
                grid.text(bidX, infoRow, going, TONE.honey);
            } else {
                let x = bidX;
                if (leader !== undefined) {
                    x = grid.text(x, infoRow, leader.bidder, TONE.tint);
                    x = grid.text(x + 1, infoRow, "leads ·", TONE.faint) + 1;
                }
                const tally = landed === 0 ? "no bids yet" : landed === 1 ? "1 bid" : `${landed} bids`;
                x = grid.text(x, infoRow, tally, TONE.faint);
                const next = `· next ≥ ${money((leader?.amount ?? lot.opening - 50) + 50)}`;
                if (x + 1 + next.length < leftEnd) grid.text(x + 1, infoRow, next, TONE.faint);
            }

            if (panel) {
                grid.put(feedX - 2, 1, "┬", TONE.faint);
                grid.vline(feedX - 2, 2, rows - 1, "│", TONE.faint);
                grid.text(feedX, 2, "bid feed", TONE.muted);
                grid.textRight(cols - 1, 2, landed === 1 ? "1 bid" : `${landed} bids`, TONE.faint);
                drawFeed(slot, clock, landed, sold, feedX, panelWidth, 3, feedBottom);
                if (vitals > 0) drawVitals(slot, index, clock, landed, now);
            } else if (feedRows > 0) {
                const width = Math.min(PANEL_MIN, leftEnd - bidX);
                drawFeed(slot, clock, landed, sold, bidX, width, areaTop, areaTop + feedRows);
            }
            if (chart) drawChart(slot, clock, price, bidX, leftEnd);
        };
    },
};
