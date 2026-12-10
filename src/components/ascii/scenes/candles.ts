// MALET: a live trading terminal. One-minute NVDA candles scroll left as the
// newest one forms, its close ticking and wicks stretching until it settles and
// the chart steps along. A moving average threads through the bodies, buy and
// sell signals mark the turns, and past the last candle the active model's
// forecast fans out as a dotted cone, the model cycling every few candles.
import { TONE, type Grid, type Tone } from "../grid";
import { hash, noise } from "../random";
import type { Scene } from "../scene";

/** Seconds a one-minute candle takes to form. */
const PERIOD = 1.4;
/** Candle index at time 0, so there's history behind the first frame. */
const ORIGIN = 4096;
/** Ticks a candle's price path is sampled at, for its live close and its wicks. */
const TICKS = 14;
/** Fraction of a period the chart takes to step left once a candle settles. */
const SLIDE = 0.12;
/** Fraction of a period the price range takes to ease to the new candle's. */
const RESCALE = 0.6;
/** Candles the moving average spans. */
const AVERAGE = 9;
/** Candles each model's forecast stays up, and seconds its cone takes to fan out. */
const MODEL_SPAN = 3;
const FAN = 0.7;

const MODELS = ["LSTM", "GRU", "CNN", "Transformer"] as const;
/** The longest model name, so the call keeps its place as models change. */
const CALL_NAME = Math.max(...MODELS.map((name) => name.length));
/** The model row: "model", then each name padded into a tab. */
const TABS_WIDTH = MODELS.reduce((width, name) => width + name.length + 2, 6);
/** Share of candles the model trades on. */
const SIGNAL_RATE = 0.12;

/** Ring buffer size for settled candles; more candles than the widest chart shows. */
const CACHE = 256;

/** Dots at the top, middle and bottom of a cell, for lines drawn to a third of a row. */
const DOTS = ["'", "·", "."] as const;

function clamp01(t: number): number {
    return Math.min(1, Math.max(0, t));
}

function smooth(t: number): number {
    const c = clamp01(t);
    return c * c * (3 - 2 * c);
}

function signed(value: number, digits: number): string {
    return `${value >= 0 ? "+" : "-"}${Math.abs(value).toFixed(digits)}`;
}

/**
 * Candle i's close: octaves of smooth noise around $140 plus a little per-candle
 * jitter. Noise is bounded, so the walk wanders but always drifts back.
 */
function closeAt(i: number): number {
    return (
        182 +
        12 * (noise(i / 47, 0, 1) - 0.5) +
        6 * (noise(i / 13, 0, 2) - 0.5) +
        4 * (noise(i / 3.5, 0, 3) - 0.5) +
        2.2 * (hash(i, 4) - 0.5)
    );
}

/** How much candle i's price moves within the minute. */
function volatilityAt(i: number): number {
    return 0.25 + 0.55 * noise(i / 23, 5, 6);
}

/**
 * Candle i's price `s` of the way through its minute: a smooth bridge from open
 * to close with a stepped tick on top, pinned to both ends.
 */
function pathAt(i: number, s: number, open: number, close: number, volatility: number): number {
    const tick = Math.min(TICKS - 1, Math.floor(s * TICKS));
    const bridge = noise(s * 3, i, 9) - noise(0, i, 9) * (1 - s) - noise(3, i, 9) * s;
    const jitter = (hash(i, tick, 13) - 0.5) * Math.sin(Math.PI * s);
    return open + (close - open) * s + volatility * (2.2 * bridge + 0.5 * jitter);
}

/** A minute of the trading session, 9:30 to 16:00, as hh:mm. */
function clockAt(i: number): string {
    const minute = 570 + (((i % 390) + 390) % 390);
    return `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, "0")}`;
}

export const candles: Scene = {
    poster: 46.7,
    create(grid: Grid) {
        const { cols, rows } = grid;

        // Layout: header, an optional model row, the chart, volume, then the time axis.
        const tall = rows >= 15;
        const chartTop = tall ? 2 : 1;
        const volumeHeight = rows >= 14 ? 2 : 1;
        const timeRow = rows - 1;
        const volumeBottom = timeRow - 1;
        const chartBottom = volumeBottom - volumeHeight;
        const top2 = chartTop * 2;
        const height2 = (chartBottom - chartTop + 1) * 2;
        const axisX = cols - 9;
        const chartRight = axisX - 2;
        const coneWidth = Math.max(10, Math.min(24, Math.round(cols * 0.17)));
        const liveX = chartRight - coneWidth;
        const visible = Math.floor(liveX / 2) + 2;
        const horizon = Math.round(coneWidth / 2);
        const fadeWidth = Math.min(8, Math.floor(liveX / 6));

        const cacheIndex = new Int32Array(CACHE).fill(-1);
        const opens = new Float64Array(CACHE);
        const highs = new Float64Array(CACHE);
        const lows = new Float64Array(CACHE);
        const closes = new Float64Array(CACHE);
        const volumes = new Float64Array(CACHE);
        const averages = new Float64Array(CACHE);
        /** This frame's visible candles, newest first: column, open, high, low, close, average and volume. */
        const xs = new Int32Array(visible);
        const frameHigh = new Float64Array(visible);
        const frameLow = new Float64Array(visible);
        const frameOpen = new Float64Array(visible);
        const frameClose = new Float64Array(visible);
        const frameAverage = new Float64Array(visible);
        const frameVolume = new Float64Array(visible);
        const range = new Float64Array(2);

        /** Settles candle i into the cache and returns its slot. */
        function slot(i: number): number {
            const s = i & (CACHE - 1);
            if (cacheIndex[s] === i) return s;
            const open = closeAt(i - 1);
            const close = closeAt(i);
            const volatility = volatilityAt(i);
            let high = Math.max(open, close);
            let low = Math.min(open, close);
            for (let k = 1; k < TICKS; k++) {
                const price = pathAt(i, k / TICKS, open, close, volatility);
                high = Math.max(high, price);
                low = Math.min(low, price);
            }
            let sum = 0;
            for (let k = 0; k < AVERAGE; k++) sum += closeAt(i - k);
            cacheIndex[s] = i;
            opens[s] = open;
            closes[s] = close;
            highs[s] = high + volatility * 0.9 * hash(i, 6) ** 2;
            lows[s] = low - volatility * 0.9 * hash(i, 7) ** 2;
            averages[s] = sum / AVERAGE;
            volumes[s] = 0.08 + 0.4 * hash(i, 8) ** 1.5 + 0.5 * clamp01(Math.abs(close - open) / (3 * volatility));
            return s;
        }

        function modelAt(n: number): number {
            return Math.floor(n / MODEL_SPAN) % MODELS.length;
        }

        /** The model's predicted move over the horizon: mostly right, as a good model is. */
        function driftAt(n: number): number {
            return 0.7 * (closeAt(n + horizon) - closeAt(n)) + (hash(n, modelAt(n), 21) - 0.5) * 3 * volatilityAt(n);
        }

        function confidenceAt(n: number): number {
            return 0.55 + 0.4 * hash(n, modelAt(n), 22);
        }

        function spreadAt(n: number): number {
            return volatilityAt(n) * (1.5 + 4 * (1 - confidenceAt(n)));
        }

        /** The price range that fits candle n's chart and forecast, into `range`. */
        function targetRange(n: number): void {
            let low = Infinity;
            let high = -Infinity;
            for (let j = 0; j < visible; j++) {
                const s = slot(n - j);
                low = Math.min(low, lows[s] ?? 0);
                high = Math.max(high, highs[s] ?? 0);
            }
            const end = closeAt(n) + driftAt(n);
            low = Math.min(low, end - spreadAt(n));
            high = Math.max(high, end + spreadAt(n));
            const pad = (high - low) * 0.06;
            range[0] = low - pad;
            range[1] = high + pad;
        }

        return (time) => {
            const clock = time / PERIOD;
            const n = Math.floor(clock) + ORIGIN;
            const f = clock - Math.floor(clock);
            const shift = f < SLIDE / 2 ? 2 : f < SLIDE ? 1 : 0;

            // Ease the price range from the last candle's fit to this one's.
            targetRange(n - 1);
            const fromLow = range[0] ?? 0;
            const fromHigh = range[1] ?? 1;
            targetRange(n);
            const blend = smooth(f / RESCALE);
            const low = fromLow + ((range[0] ?? 0) - fromLow) * blend;
            const high = fromHigh + ((range[1] ?? 1) - fromHigh) * blend;
            const toHalfRow = (price: number): number => top2 + ((high - price) / (high - low)) * height2;

            // The live candle: its path so far sets the close, and the running extremes its wicks.
            const live = slot(n);
            const liveOpen = opens[live] ?? 0;
            const liveVolatility = volatilityAt(n);
            const price = pathAt(n, f, liveOpen, closes[live] ?? 0, liveVolatility);
            let liveHigh = Math.max(liveOpen, price);
            let liveLow = Math.min(liveOpen, price);
            for (let k = 1; k <= f * TICKS && k < TICKS; k++) {
                const tickPrice = pathAt(n, k / TICKS, liveOpen, closes[live] ?? 0, liveVolatility);
                liveHigh = Math.max(liveHigh, tickPrice);
                liveLow = Math.min(liveLow, tickPrice);
            }
            // The wicks stretch to the candle's final extremes as the minute closes, so it settles without a jump.
            const reach = smooth(f) ** 3;
            liveHigh += Math.max(0, (highs[live] ?? 0) - liveHigh) * reach;
            liveLow -= Math.max(0, liveLow - (lows[live] ?? 0)) * reach;

            for (let j = 0; j < visible; j++) {
                const s = slot(n - j);
                xs[j] = liveX - 2 * j + shift;
                frameOpen[j] = opens[s] ?? 0;
                frameHigh[j] = j === 0 ? liveHigh : (highs[s] ?? 0);
                frameLow[j] = j === 0 ? liveLow : (lows[s] ?? 0);
                frameClose[j] = j === 0 ? price : (closes[s] ?? 0);
                frameAverage[j] = (averages[s] ?? 0) + (j === 0 ? (price - (closes[s] ?? 0)) / AVERAGE : 0);
                frameVolume[j] = (volumes[s] ?? 0) * (j === 0 ? 0.15 + 0.85 * f : 1);
            }

            // Gridlines at round prices, faint behind everything, labelled on the axis.
            grid.vline(axisX, chartTop, chartBottom, "│", TONE.faint);
            const liveRow = Math.floor(toHalfRow(price) / 2);
            const rough = (high - low) / Math.max(2, (chartBottom - chartTop + 1) / 3);
            const magnitude = 10 ** Math.floor(Math.log10(rough));
            const nice = rough / magnitude;
            const step = magnitude * (nice < 1.5 ? 1 : nice < 3.5 ? 2 : nice < 7.5 ? 5 : 10);
            for (let level = Math.ceil(low / step) * step; level <= high; level += step) {
                const row = Math.floor(toHalfRow(level) / 2);
                if (row < chartTop || row > chartBottom) continue;
                for (let x = (liveX + shift + 1) % 4; x < chartRight; x += 4) grid.put(x, row, "·", TONE.faint);
                if (Math.abs(row - liveRow) <= 1) continue;
                grid.put(axisX, row, "┤", TONE.faint);
                grid.text(axisX + 2, row, level.toFixed(2), TONE.muted);
            }

            // Volume, and the time axis under it.
            for (let j = 0; j < visible; j++) {
                const x = xs[j] ?? 0;
                if (x < 0 || x > chartRight) continue;
                grid.barUp(
                    x,
                    volumeBottom,
                    (frameVolume[j] ?? 0) ** 2 * volumeHeight * 1.2,
                    j === 0 ? TONE.dim : TONE.faint,
                );
                const index = n - j;
                if (index % 10 === 0 && x - 2 >= 0 && x + 3 <= chartRight) {
                    grid.text(x - 2, timeRow, clockAt(index), TONE.faint);
                }
            }
            grid.text(axisX + 2, volumeBottom, "vol", TONE.faint);
            const seconds = Math.min(59, Math.floor((1 - f) * 60));
            grid.text(axisX + 2, timeRow, `0:${String(seconds).padStart(2, "0")}`, TONE.faint);

            // The moving average, a dotted honey thread drawn under the candles.
            for (let j = 0; j < visible - 1; j++) {
                const x = xs[j] ?? 0;
                for (let dx = 0; dx < 2; dx++) {
                    const col = x - dx;
                    if (col < 0 || col > chartRight) continue;
                    const value =
                        (frameAverage[j] ?? 0) + ((frameAverage[j + 1] ?? 0) - (frameAverage[j] ?? 0)) * dx * 0.5;
                    const y = toHalfRow(value) / 2;
                    const row = Math.floor(y);
                    if (row < chartTop || row > chartBottom) continue;
                    grid.put(
                        col,
                        row,
                        DOTS[Math.min(2, Math.floor((y - row) * 3))] ?? "·",
                        col < fadeWidth ? TONE.faint : TONE.honey,
                    );
                }
            }

            // Candles: wicks in quarter-cell strokes, bodies in half blocks.
            for (let j = 0; j < visible; j++) {
                const x = xs[j] ?? 0;
                if (x < 0 || x > chartRight) continue;
                const open = frameOpen[j] ?? 0;
                const close = frameClose[j] ?? 0;
                const up = close >= open;
                const tone: Tone = x < fadeWidth ? TONE.faint : up ? TONE.mint : TONE.rose;
                const wickTop = Math.floor(toHalfRow(frameHigh[j] ?? 0));
                const wickBottom = Math.floor(toHalfRow(frameLow[j] ?? 0));
                const bodyTop = Math.floor(toHalfRow(Math.max(open, close)));
                const bodyBottom = Math.max(bodyTop, Math.floor(toHalfRow(Math.min(open, close))) - 1);
                for (let y = wickTop; y <= wickBottom; y++) {
                    if (y >= bodyTop && y <= bodyBottom) continue;
                    const row = y >> 1;
                    const glyph = grid.glyphAt(x, row);
                    const both = glyph === "╵" || glyph === "╷" || glyph === "│";
                    grid.put(x, row, both ? "│" : (y & 1) === 0 ? "╵" : "╷", tone);
                }
                for (let y = bodyTop; y <= bodyBottom; y++) grid.pixel(x, y, tone);

                // The model's past calls: buy under the low before a rise, sell over the high before a fall.
                const index = n - j;
                if (j === 0 || x < fadeWidth || hash(index, 31) > SIGNAL_RATE) continue;
                const buy = closeAt(index + 3) > closeAt(index);
                const markRow = buy ? (wickBottom >> 1) + 1 : (wickTop >> 1) - 1;
                if (markRow >= chartTop && markRow <= chartBottom) {
                    grid.put(x, markRow, buy ? "▲" : "▼", buy ? TONE.mint : TONE.rose);
                }
            }

            // The forecast: a cone fanning out from the live price, re-drawn as each model takes over.
            const model = modelAt(n);
            const since = (n % MODEL_SPAN) + f;
            const fan = smooth((since * PERIOD) / FAN);
            const settle = smooth(f / 0.4);
            const drift = driftAt(n - 1) + (driftAt(n) - driftAt(n - 1)) * settle;
            const spread = spreadAt(n - 1) + (spreadAt(n) - spreadAt(n - 1)) * settle;
            const coneLeft = (xs[0] ?? 0) + 1;
            const coneLength = chartRight - coneLeft + 1;
            for (let k = 1; k <= coneLength * fan; k++) {
                const x = coneLeft + k - 1;
                const t = k / coneLength;
                const center = price + drift * t;
                const width = spread * Math.sqrt(t);
                const middle = toHalfRow(center) / 2;
                if (k % 2 === 1 && middle >= chartTop && middle < chartBottom + 1) {
                    grid.put(x, middle, DOTS[Math.min(2, Math.floor((middle % 1) * 3))] ?? "·", TONE.dim);
                }
                for (let side = -1; side <= 1; side += 2) {
                    const y = toHalfRow(center + side * width) / 2;
                    if (y < chartTop || y >= chartBottom + 1) continue;
                    grid.put(x, y, DOTS[Math.min(2, Math.floor((y % 1) * 3))] ?? "·", TONE.tint);
                }
            }

            // The axis: the forecast's target in the card's colour, the live price in a tag.
            const targetRow = Math.floor(toHalfRow(price + drift) / 2);
            if (fan > 0.95 && targetRow !== liveRow && targetRow >= chartTop && targetRow <= chartBottom) {
                grid.fill(axisX + 1, targetRow, cols - axisX - 1, 1, " ");
                grid.put(axisX, targetRow, "┤", TONE.tint);
                grid.text(axisX + 2, targetRow, (price + drift).toFixed(2), TONE.tint);
            }
            if (liveRow >= chartTop && liveRow <= chartBottom) {
                grid.put(axisX, liveRow, "◀", TONE.tint);
                grid.fill(axisX + 1, liveRow, cols - axisX - 1, 1, " ", TONE.invert);
                grid.text(axisX + 2, liveRow, price.toFixed(2), TONE.invert);
            }

            // Header: the ticker and its move over the last hour, with the price too when the call has its own row.
            let headerRight = grid.text(0, 0, "MALET", TONE.tint);
            headerRight = grid.text(headerRight + 1, 0, "▸", TONE.faint);
            headerRight = grid.text(headerRight + 1, 0, "NVDA", TONE.text);
            headerRight = grid.text(headerRight + 1, 0, "1m", TONE.faint) + 1;
            if (tall) headerRight = grid.text(headerRight + 1, 0, price.toFixed(2), TONE.text);
            const change = (price / closeAt(n - 60) - 1) * 100;
            const changeTone = change >= 0 ? TONE.mint : TONE.rose;
            headerRight = grid.text(headerRight + 1, 0, `${change >= 0 ? "▲" : "▼"}${signed(change, 2)}%`, changeTone);

            // The model's call sits over the cone, or at the end of the header when there's no row for it.
            const name = MODELS[model] ?? "LSTM";
            const rising = drift >= 0;
            const callRow = tall ? 1 : 0;
            const callLeft = grid.textRight(
                tall ? chartRight + 1 : cols,
                callRow,
                confidenceAt(n).toFixed(2),
                TONE.text,
            );
            grid.put(callLeft - 2, callRow, rising ? "▲" : "▼", rising ? TONE.mint : TONE.rose);
            const typed = Math.ceil(clamp01((since * PERIOD) / 0.4) * name.length);
            grid.textRight(callLeft - 3, callRow, name.slice(0, typed), TONE.tint);
            const callStart = callLeft - 3 - CALL_NAME;

            // Backtest stats fill what the header has left, most telling first.
            const stats: readonly (readonly [string, string, Tone])[] = [
                ["pnl", `${signed(6 + 14 * noise(n / 40, 1, 41), 1)}%`, TONE.mint],
                ["sharpe", (1.2 + noise(n / 60, 1, 42)).toFixed(2), TONE.text],
                ["win", `${Math.round(52 + 12 * noise(n / 50, 1, 43))}%`, TONE.text],
            ];
            let statsRight = tall ? cols : callStart - 2;
            for (const [label, value, tone] of stats) {
                if (statsRight - label.length - value.length - 1 < headerRight + 3) break;
                statsRight = grid.textRight(statsRight, 0, value, tone);
                statsRight = grid.textRight(statsRight - 1, 0, label, TONE.faint) - 2;
            }
            if (!tall || callStart - 2 < TABS_WIDTH) return;

            // Every model as a tab, the active one lit, then the latest fill if it fits.
            let tab = grid.text(0, callRow, "model", TONE.faint) + 1;
            MODELS.forEach((label, i) => {
                const active = i === model;
                if (active) grid.fill(tab, callRow, label.length + 2, 1, " ", TONE.invert);
                grid.text(tab + 1, callRow, label, active ? TONE.invert : TONE.faint);
                tab += label.length + 2;
            });
            for (let j = 1; j < visible; j++) {
                const index = n - j;
                if (hash(index, 31) > SIGNAL_RATE) continue;
                const buy = closeAt(index + 3) > closeAt(index);
                const quantity = 25 * (2 + Math.floor(hash(index, 32) * 8));
                const fill = `${buy ? "BUY" : "SELL"} ${quantity} @ ${closeAt(index).toFixed(2)}`;
                const left = tab + 2;
                if (left + fill.length + 9 > callStart - 2) break;
                const fresh = j === 1 && f < 0.75;
                if (fresh) grid.fill(left, callRow, fill.length + 9, 1, " ", TONE.select);
                grid.text(left + 1, callRow, "filled", fresh ? TONE.select : TONE.faint);
                grid.text(left + 8, callRow, fill, fresh ? TONE.select : buy ? TONE.mint : TONE.rose);
                break;
            }
        };
    },
};
