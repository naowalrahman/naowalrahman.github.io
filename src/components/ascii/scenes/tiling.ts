// Dotfiles: a Hyprland desktop that tiles itself under a waybar. Windows open by
// splitting the focused one dwindle-style and close back into their sibling,
// every rectangle springing to its new place, and whole workspaces slide out
// sideways as the next slides in. On workspace 1 yay upgrades the system in
// foot while btop graphs the load; tofi launches Firefox, dunst announces the
// finished upgrade and Firefox closes again. Workspace 2 runs fastfetch, then a
// second foot opens for a git log before the view slides home.
import { TONE, type Grid, type Tone } from "../grid";
import { hash } from "../random";
import type { Scene } from "../scene";

/** Seconds in one loop of the desktop. */
const LOOP = 15;
/** Seconds a window takes to settle into a new layout, and a workspace to slide across. */
const MOVE = 0.45;
const SLIDE = 0.6;
/** Seconds per typed character. */
const KEY = 0.07;
/** Seconds for the focused border's gradient to run once around it. */
const BORDER_LAP = 2.5;

const EIGHTHS_UP = " ▁▂▃▄▅▆▇█";

type WinId = "term" | "btop" | "firefox" | "fetch" | "git";

const TITLES: Record<WinId, string> = { term: "foot", btop: "btop", firefox: "firefox", fetch: "foot", git: "foot" };

interface Rect {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

/** A layout the desktop springs to at `at` seconds into the loop. */
interface Key {
    readonly at: number;
    readonly ws: number;
    readonly focus: WinId;
    readonly wins: readonly (readonly [WinId, Rect])[];
}

type Seg = readonly [string, Tone];

interface Entry {
    /** When the line appears in the terminal. */
    readonly at: number;
    readonly segs: readonly Seg[];
    /** A prompt whose command is typed out from `start`. */
    readonly input?: { readonly cmd: string; readonly start: number };
    /** A pacman progress bar that fills over this many seconds. */
    readonly progress?: number;
}

/** Pure's two-line prompt: the directory and git status, then the caret line. */
function prompt(at: number, dir: string, cmd: string, start: number, took = ""): Entry[] {
    const status: Seg[] = [[dir, TONE.accent]];
    if (dir !== "~") status.push([" main*", TONE.faint]);
    if (took !== "") status.push([` ${took}`, TONE.honey]);
    return [
        { at, segs: status },
        { at, segs: [], input: { cmd, start } },
    ];
}

/** The workspace-1 terminal is wiped by a `clear` typed at the end of the loop, at this moment. */
const CLEARED = 0.9;
const UPGRADES = [
    "linux",
    "mesa",
    "hyprland",
    "aquamarine",
    "waybar",
    "foot",
    "firefox",
    "zsh",
    "tmux",
    "btop",
    "dunst",
    "tofi",
    "pipewire",
    "wireplumber",
];
const UPGRADE_START = 2.75;
const UPGRADE_STEP = 0.25;

const TERM: readonly Entry[] = [
    ...prompt(CLEARED, "~/dotfiles", "yay -Syu", 1.1),
    {
        at: 2.0,
        segs: [
            [":: ", TONE.accent],
            ["Synchronizing databases...", TONE.text],
        ],
    },
    { at: 2.15, segs: [[" core is up to date", TONE.muted]] },
    {
        at: 2.3,
        segs: [
            [" extra", TONE.muted],
            ["   8.4 MiB  12 MiB/s", TONE.faint],
        ],
    },
    {
        at: 2.5,
        segs: [
            [":: ", TONE.accent],
            ["Starting full upgrade...", TONE.text],
        ],
    },
    ...UPGRADES.map((name, i): Entry => ({
        at: UPGRADE_START + i * UPGRADE_STEP,
        segs: [
            [`(${i + 1}/${UPGRADES.length}) `, TONE.faint],
            [name, TONE.muted],
        ],
        progress: UPGRADE_STEP,
    })),
    {
        at: 6.35,
        segs: [
            [":: ", TONE.accent],
            ["Running post-transaction hooks", TONE.text],
        ],
    },
    { at: 6.55, segs: [[" (1/2) Reloading hyprland", TONE.muted]] },
    ...prompt(7.0, "~/dotfiles", "clear", LOOP + 0.3, "5s"),
];

const ARCH = [
    "      /\\      ",
    "     /  \\     ",
    "    /\\   \\    ",
    "   /      \\   ",
    "  /   ,,   \\  ",
    " /   |  |  -\\ ",
    "/_-''    ''-_\\",
];
const ARCH_WIDTH = 14;

const SPECS: readonly (readonly Seg[])[] = [
    [
        ["naowal", TONE.tint],
        ["@", TONE.faint],
        ["arch", TONE.tint],
    ],
    [["───────────", TONE.faint]],
    [
        ["os     ", TONE.tint],
        ["Arch Linux", TONE.muted],
    ],
    [
        ["kernel ", TONE.tint],
        ["6.12.4-arch1", TONE.muted],
    ],
    [
        ["wm     ", TONE.tint],
        ["Hyprland 0.45", TONE.muted],
    ],
    [
        ["shell  ", TONE.tint],
        ["zsh 5.9", TONE.muted],
    ],
    [
        ["term   ", TONE.tint],
        ["foot 1.19", TONE.muted],
    ],
    [
        ["███", TONE.tint],
        ["███", TONE.accent],
        ["███", TONE.mint],
        ["███", TONE.honey],
        ["███", TONE.text],
    ],
];

const FETCH_OUTPUT = 10.3;
const FETCH_STEP = 0.04;

/** fastfetch on workspace 2, with the Arch logo beside the specs when the window is wide enough. */
function fetchSession(logo: boolean): readonly Entry[] {
    const output = SPECS.map((specs, i): Entry => ({
        at: FETCH_OUTPUT + i * FETCH_STEP,
        segs: logo ? [[`${ARCH[i] ?? " ".repeat(ARCH_WIDTH)}  `, TONE.tint], ...specs] : specs,
    }));
    return [
        ...prompt(0, "~", "fastfetch", 9.5),
        ...output,
        ...prompt(FETCH_OUTPUT + SPECS.length * FETCH_STEP + 0.1, "~", "", LOOP),
    ];
}

const FETCH_WIDE = fetchSession(true);
const FETCH_NARROW = fetchSession(false);
const FETCH_WIDE_MIN = ARCH_WIDTH + 2 + 19;

const COMMITS = [
    ["e4f2a91", "hypr: rose gradient borders"],
    ["7c03b5e", "waybar: battery module"],
    ["1a9d0c2", "tofi: match pure prompt"],
    ["b58e317", "foot: font size 11"],
    ["0d6c4fa", "zsh: lazy-load zinit"],
    ["93ab2e8", "tmux: vi copy mode"],
] as const;

const GIT_OUTPUT = 12.55;

const GIT: readonly Entry[] = [
    ...prompt(0, "~/dotfiles", "git log --oneline", 11.2),
    ...COMMITS.map(([sha, message], i): Entry => ({
        at: GIT_OUTPUT + i * FETCH_STEP,
        segs: [
            [`${sha} `, TONE.honey],
            [message, TONE.muted],
        ],
    })),
    ...prompt(GIT_OUTPUT + COMMITS.length * FETCH_STEP + 0.1, "~/dotfiles", "", LOOP),
];

/** The dotfiles repo on GitHub, as Firefox shows it: folder, last commit, age. */
const REPO = [
    ["hypr", "rose gradient borders", "2d"],
    ["waybar", "battery module", "4d"],
    ["foot", "font size 11", "1w"],
    ["zsh", "lazy-load zinit", "1w"],
    ["tmux", "vi copy mode", "2w"],
    ["tofi", "match pure prompt", "3w"],
    ["dunst", "rounded corners", "1mo"],
    ["btop", "rose theme", "1mo"],
] as const;

const LAUNCHABLE = ["firefox", "foot", "fastfetch", "btop", "thunar", "pavucontrol", "spotify", "obs"];

/** tofi opens, "fir" is typed a key at a time, and Enter launches Firefox. */
const TOFI_OPEN = 2.6;
const TOFI_KEYS = 2.9;
const TOFI_KEY = 0.2;
const TOFI_ENTER = 3.65;
const FIREFOX_OPEN = 3.85;
const FIREFOX_CLOSE = 8.0;

/** dunst slides in when the upgrade lands and back out before the workspace switch. */
const DUNST_IN = 6.7;
const DUNST_OUT = 8.9;

function clamp01(t: number): number {
    return Math.min(1, Math.max(0, t));
}

function easeOut(t: number): number {
    return 1 - (1 - clamp01(t)) ** 3;
}

function easeInOut(t: number): number {
    const c = clamp01(t);
    return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

/** Hyprland's springy bezier: a touch of overshoot before settling. */
function easeOutBack(t: number): number {
    const c = clamp01(t) - 1;
    return 1 + 2 * c * c * c + c * c;
}

/** Whether `time` lies in [from, to). */
function during(time: number, from: number, to: number): boolean {
    return time >= from && time < to;
}

/** CPU load in [0, 1] for a quarter-second sample; the 60 samples a loop repeat seamlessly. */
function cpuAt(sample: number): number {
    const i = ((sample % 60) + 60) % 60;
    const time = i / 4;
    const jitter = 0.5 * hash(i, 1) + 0.5 * hash((i + 59) % 60, 1);
    let busy = 0;
    if (during(time, 2.0, 6.5)) busy += 0.45;
    if (during(time, FIREFOX_OPEN, 5.0)) busy += 0.2;
    if (during(time, 10.0, 10.75) || during(time, 12.5, 13.0)) busy += 0.25;
    return Math.min(0.97, 0.08 + 0.16 * jitter + busy * (0.7 + 0.3 * hash(i, 2)));
}

/** Memory in use: Firefox takes a share while it's open. */
function memAt(time: number): number {
    return 0.38 + 0.09 * (easeOut((time - FIREFOX_OPEN) / 0.8) - easeOut((time - FIREFOX_CLOSE) / 0.6));
}

function percent(value: number): string {
    return `${Math.round(value * 100)}`.padStart(2, " ");
}

export const tiling: Scene = {
    /** Mid-upgrade, with Firefox loaded and btop in full view. */
    poster: 5.3,
    create(grid: Grid) {
        const { cols, rows, aspect } = grid;
        const gap = cols >= 90 ? 2 : 1;
        const area: Rect = { x: 1, y: 1, w: cols - 2, h: rows - 1 };

        /** Dwindle: a window splits side by side when wide enough, otherwise top and bottom. */
        function split(r: Rect): [Rect, Rect] {
            if (r.w > r.h * aspect * 1.9) {
                const w = Math.floor((r.w - gap) / 2);
                return [
                    { x: r.x, y: r.y, w, h: r.h },
                    { x: r.x + w + gap, y: r.y, w: r.w - w - gap, h: r.h },
                ];
            }
            const h = Math.floor(r.h / 2);
            return [
                { x: r.x, y: r.y, w: r.w, h },
                { x: r.x, y: r.y + h, w: r.w, h: r.h - h },
            ];
        }

        const [termAlone, btop] = split(area);
        const [termShared, firefox] = split(termAlone);
        const [fetchShared, git] = split(area);
        const home: Key = {
            at: 13.4,
            ws: 1,
            focus: "term",
            wins: [
                ["term", termAlone],
                ["btop", btop],
            ],
        };
        // The loop opens on `home`, the last layout, so the first key is Firefox launching.
        const KEYS: readonly Key[] = [
            {
                at: FIREFOX_OPEN,
                ws: 1,
                focus: "firefox",
                wins: [
                    ["term", termShared],
                    ["firefox", firefox],
                    ["btop", btop],
                ],
            },
            { at: FIREFOX_CLOSE, ws: 1, focus: "term", wins: home.wins },
            { at: 9.0, ws: 2, focus: "fetch", wins: [["fetch", area]] },
            {
                at: 10.9,
                ws: 2,
                focus: "git",
                wins: [
                    ["fetch", fetchShared],
                    ["git", git],
                ],
            },
            home,
        ];

        // Content draws only inside the current window's interior.
        let clipLeft = 0;
        let clipTop = 0;
        let clipRight = 0;
        let clipBottom = 0;

        function put(x: number, y: number, glyph: string, tone: Tone): void {
            if (x >= clipLeft && x < clipRight && y >= clipTop && y < clipBottom) grid.put(x, y, glyph, tone);
        }

        /** Writes clipped text, ending in an ellipsis where it runs past the window, and returns the column after it. */
        function write(x: number, y: number, text: string, tone: Tone): number {
            if (y < clipTop || y >= clipBottom) return x + text.length;
            for (let i = 0; i < text.length; i++) {
                const col = x + i;
                if (col >= clipRight) return col;
                if (col === clipRight - 1 && i < text.length - 1) {
                    grid.put(col, y, "…", TONE.faint);
                    return clipRight;
                }
                if (col >= clipLeft) grid.put(col, y, text[i] ?? " ", tone);
            }
            return x + text.length;
        }

        function drawSession(
            entries: readonly Entry[],
            time: number,
            x: number,
            y: number,
            w: number,
            h: number,
            focused: boolean,
        ): void {
            let shown = 0;
            while (shown < entries.length && (entries[shown]?.at ?? Infinity) <= time) shown++;
            const first = Math.max(0, shown - h);
            for (let i = first; i < shown; i++) {
                const entry = entries[i];
                if (entry === undefined) continue;
                const row = y + i - first;
                let col = x;
                for (const [text, tone] of entry.segs) col = write(col, row, text, tone);
                if (entry.input !== undefined) {
                    const { cmd, start } = entry.input;
                    const typed = time < start ? 0 : Math.min(cmd.length, Math.floor((time - start) / KEY) + 1);
                    col = write(col, row, "› ", TONE.tint);
                    col = write(col, row, cmd.slice(0, typed), TONE.text);
                    const typing = typed > 0 && typed < cmd.length;
                    if (i === shown - 1 && focused && (typing || Math.floor(time * 2) % 2 === 0)) {
                        put(col, row, " ", TONE.invert);
                    }
                }
                if (entry.progress !== undefined && w >= 36) {
                    // pacman's own bar, in ASCII so the stacked rows stay separate lines.
                    const done = clamp01((time - entry.at) / entry.progress);
                    const active = done < 1;
                    const barX = x + w - 15;
                    put(barX, row, "[", TONE.faint);
                    for (let c = 0; c < 8; c++) {
                        const filled = c < Math.round(done * 8);
                        put(barX + 1 + c, row, filled ? "#" : "-", filled && active ? TONE.tint : TONE.faint);
                    }
                    put(barX + 9, row, "]", TONE.faint);
                    const label = `${Math.round(done * 100)}%`;
                    write(x + w - label.length, row, label, active ? TONE.text : TONE.faint);
                }
            }
        }

        function drawBtop(time: number, x: number, y: number, w: number, h: number): void {
            const sample = Math.floor(time * 4);
            const load = cpuAt(sample);
            write(x, y, "cpu", TONE.tint);
            if (w >= 22) write(x + 4, y, "3.8 GHz", TONE.faint);
            const right = x + w;
            write(right - 4, y, `${percent(load)}%`, TONE.text);

            const below = h >= 9 ? 3 : h >= 6 ? 2 : h >= 4 ? 1 : 0;
            const graph = h - 1 - below;
            const bottom = y + graph;
            for (let c = 0; c < w; c++) {
                const height = cpuAt(sample - (w - 1 - c)) * graph;
                for (let r = 0; r < graph; r++) {
                    const fill = height - r;
                    if (fill <= 0) break;
                    const glyph = fill >= 1 ? "█" : (EIGHTHS_UP[Math.round(fill * 8)] ?? " ");
                    put(x + c, bottom - r, glyph, r < graph / 3 ? TONE.dim : TONE.tint);
                }
            }

            let row = bottom + 1;
            if (below >= 1) {
                const mem = memAt(time);
                const track = w - 9;
                write(x, row, "mem", TONE.faint);
                for (let c = 0; c < track; c++) put(x + 4 + c, row, "─", TONE.faint);
                for (let c = 0; c < Math.round(mem * track); c++) put(x + 4 + c, row, "━", TONE.tint);
                write(right - 4, row, `${percent(mem)}%`, TONE.muted);
                row++;
            }
            if (below >= 2) {
                const downloading = during(time, 2.0, 6.0);
                const down = downloading ? `${(8 + 6 * hash(sample % 60, 3)).toFixed(1)}M` : "3K";
                const end = write(x, row, "net ", TONE.faint);
                write(write(end, row, `↓ ${down}`, downloading ? TONE.text : TONE.muted), row, "  ↑ 1K", TONE.muted);
                row++;
            }
            if (below >= 3) {
                let name = "Hyprland";
                let share = 0.04;
                if (during(time, 2.0, 6.5)) [name, share] = ["pacman", 0.31 + 0.1 * hash(sample % 60, 4)];
                else if (during(time, FIREFOX_OPEN, FIREFOX_CLOSE)) [name, share] = ["firefox", 0.12];
                else if (during(time, 10.0, 10.75)) [name, share] = ["fastfetch", 0.18];
                write(write(x, row, "top ", TONE.faint), row, name, TONE.muted);
                write(right - 4, row, `${percent(share)}%`, TONE.muted);
            }
        }

        function drawFirefox(time: number, x: number, y: number, w: number, h: number): void {
            const right = x + w;
            for (let c = 0; c < Math.min(w, 13); c++) put(x + c, y, " ", TONE.select);
            write(x, y, " dotfiles  × ", TONE.select);
            write(x + 14, y, "r/unixporn", TONE.faint);
            let row = y + 1;
            if (h >= 6) {
                const url =
                    w >= 37 ? "github.com/naowalrahman/dotfiles" : w >= 26 ? "naowalrahman/dotfiles" : "dotfiles";
                write(write(x, row, "← → ", TONE.faint), row, url, TONE.muted);
                row++;
            }
            const loaded = clamp01((time - (FIREFOX_OPEN + 0.05)) / 0.8);
            for (let c = 0; c < w; c++) {
                put(
                    x + c,
                    row,
                    c < loaded * w && loaded < 1 ? "━" : "─",
                    c < loaded * w && loaded < 1 ? TONE.tint : TONE.faint,
                );
            }
            row++;

            // The page fills in top to bottom, then scrolls a line at a time to the folders.
            const page = 3 + REPO.length;
            const view = y + h - row;
            const reach = Math.max(0, Math.min(5, page - view));
            const scroll = Math.min(reach, Math.max(0, Math.floor((time - 5.4) / 0.2)));
            for (let i = 0; i < view; i++) {
                const line = i + scroll;
                if (time < FIREFOX_OPEN + 0.25 + line * 0.06) continue;
                const r = row + i;
                if (line === 0) {
                    write(
                        write(write(x, r, "naowalrahman", TONE.accent), r, " / ", TONE.faint),
                        r,
                        "dotfiles",
                        TONE.text,
                    );
                } else if (line === 1) {
                    write(x, r, "main · 214 commits", TONE.faint);
                } else {
                    const folder = REPO[line - 3];
                    if (folder === undefined) continue;
                    const [name, message, age] = folder;
                    write(write(x, r, "▸ ", TONE.faint), r, name, TONE.accent);
                    if (w >= 18) write(right - age.length, r, age, TONE.faint);
                    if (w >= 28) {
                        // The message gives way to the age column rather than running into it.
                        const edge = clipRight;
                        clipRight = Math.min(edge, right - 4);
                        write(x + 10, r, message, TONE.faint);
                        clipRight = edge;
                    }
                }
            }
        }

        function drawContent(id: WinId, time: number, focused: boolean): void {
            const w = clipRight - clipLeft;
            const h = clipBottom - clipTop;
            const pad = w >= 16 ? 1 : 0;
            const x = clipLeft + pad;
            const inner = w - 2 * pad;
            if (id === "term") drawSession(TERM, time < CLEARED ? time + LOOP : time, x, clipTop, inner, h, focused);
            else if (id === "fetch") {
                drawSession(inner >= FETCH_WIDE_MIN ? FETCH_WIDE : FETCH_NARROW, time, x, clipTop, inner, h, focused);
            } else if (id === "git") drawSession(GIT, time, x, clipTop, inner, h, focused);
            else if (id === "btop") drawBtop(time, clipLeft, clipTop, w, h);
            else drawFirefox(time, clipLeft, clipTop, w, h);
        }

        function drawWindow(
            id: WinId,
            x: number,
            y: number,
            w: number,
            h: number,
            focused: boolean,
            time: number,
        ): void {
            const left = Math.round(x);
            const top = Math.round(y);
            const width = Math.round(x + w) - left;
            const height = Math.round(y + h) - top;
            if (width < 3 || height < 3) return;
            grid.fill(left + 1, top + 1, width - 2, height - 2, " ");
            grid.box(left, top, width, height, focused ? TONE.tint : TONE.faint, "round");

            if (focused) {
                // A gradient chases around the border: a bright head, then accent fading back into tint.
                const right = left + width - 1;
                const bottom = top + height - 1;
                const perimeter = 2 * (width + height) - 4;
                for (let p = 0; p < perimeter; p++) {
                    const phase = (((p / perimeter - time / BORDER_LAP) % 1) + 1) % 1;
                    if (phase >= 0.45) continue;
                    let cx = left;
                    let cy = top;
                    if (p < width) cx = left + p;
                    else if (p < width + height - 1) [cx, cy] = [right, top + p - width + 1];
                    else if (p < 2 * width + height - 2) [cx, cy] = [right - (p - (width + height - 2)), bottom];
                    else cy = bottom - (p - (2 * width + height - 3));
                    grid.paint(cx, cy, phase < 0.04 ? TONE.text : TONE.accent);
                }
            }

            const title = TITLES[id];
            if (width >= title.length + 8) grid.text(left + 2, top, ` ${title} `, focused ? TONE.text : TONE.faint);

            clipLeft = left + 1;
            clipTop = top + 1;
            clipRight = left + width - 1;
            clipBottom = top + height - 1;
            drawContent(id, time, focused);
        }

        /** Draws a layout's windows shifted `dx` columns, the focused one last so it sits on top. */
        function drawLayout(key: Key, dx: number, time: number): void {
            for (const [id, r] of key.wins) {
                if (id !== key.focus) drawWindow(id, r.x + dx, r.y, r.w, r.h, false, time);
            }
            for (const [id, r] of key.wins) {
                if (id === key.focus) drawWindow(id, r.x + dx, r.y, r.w, r.h, true, time);
            }
        }

        function rectOf(key: Key, id: WinId): Rect | undefined {
            for (const [other, r] of key.wins) if (other === id) return r;
            return undefined;
        }

        /** Tweens each window from its last place (or popping in from its centre) to its new one. */
        function drawTween(prev: Key, key: Key, since: number, time: number): void {
            const t = since / MOVE;
            const spring = easeOutBack(t);
            const areaRight = area.x + area.w;
            const areaBottom = area.y + area.h;

            // A closing window shrinks towards its centre and is gone halfway through.
            if (t < 0.5) {
                for (const [id, r] of prev.wins) {
                    if (rectOf(key, id) !== undefined) continue;
                    const s = 1 - 0.4 * easeOut(t * 2);
                    drawWindow(id, r.x + (r.w * (1 - s)) / 2, r.y + (r.h * (1 - s)) / 2, r.w * s, r.h * s, false, time);
                }
            }
            for (let pass = 0; pass < 2; pass++) {
                for (const [id, to] of key.wins) {
                    if ((id === key.focus) !== (pass === 1)) continue;
                    const from = rectOf(prev, id) ?? {
                        x: to.x + to.w * 0.2,
                        y: to.y + to.h * 0.2,
                        w: to.w * 0.6,
                        h: to.h * 0.6,
                    };
                    const left = Math.max(area.x, from.x + (to.x - from.x) * spring);
                    const top = Math.max(area.y, from.y + (to.y - from.y) * spring);
                    const right = Math.min(areaRight, from.x + from.w + (to.x + to.w - from.x - from.w) * spring);
                    const bottom = Math.min(areaBottom, from.y + from.h + (to.y + to.h - from.y - from.h) * spring);
                    drawWindow(id, left, top, right - left, bottom - top, pass === 1, time);
                }
            }
        }

        function drawBar(time: number, workspace: number, focus: WinId): void {
            for (let n = 1; n <= 4; n++) grid.text(1 + (n - 1) * 3, 0, ` ${n} `, n <= 2 ? TONE.muted : TONE.faint);
            const highlight = Math.round(1 + (workspace - 1) * 3);
            for (let c = 0; c < 3; c++) grid.paint(highlight + c, 0, TONE.invert);

            const clock = Math.floor(cols / 2) - 2;
            grid.text(clock, 0, "12:34", TONE.text);
            const title = TITLES[focus];
            if (clock - 16 >= title.length) grid.text(15, 0, title, TONE.faint);

            const sample = Math.floor(time * 4);
            // Modules drop from the right as the bar narrows: memory first, then the sparkline.
            const room = cols - 1 - (clock + 7);
            const showSpark = room >= 20;
            const showMem = room >= 29;
            let x = cols - 1 - (showSpark ? (showMem ? 29 : 20) : 16);
            x = grid.text(x, 0, "cpu ", TONE.faint);
            x = grid.text(x, 0, `${percent(cpuAt(sample))}%`, TONE.muted);
            if (showSpark) {
                x++;
                for (let i = 2; i >= 0; i--) {
                    const level = Math.max(1, Math.round(cpuAt(sample - i) * 8));
                    grid.put(x++, 0, EIGHTHS_UP[level] ?? "█", TONE.tint);
                }
            }
            if (showMem) {
                x = grid.text(x + 2, 0, "mem ", TONE.faint);
                x = grid.text(x, 0, `${percent(memAt(time))}%`, TONE.muted);
            }
            x = grid.text(x + 2, 0, "bat ", TONE.faint);
            grid.text(x, 0, "76%", TONE.muted);
        }

        /** Overlays set their own clip, so their text clips to their box too. */
        function clipTo(left: number, top: number, width: number, height: number): void {
            clipLeft = left + 1;
            clipTop = top + 1;
            clipRight = left + width - 1;
            clipBottom = top + height - 1;
            grid.fill(clipLeft, clipTop, width - 2, height - 2, " ");
        }

        function drawTofi(time: number): void {
            const grow = 0.7 + 0.3 * easeOut((time - TOFI_OPEN) / 0.15);
            const width = Math.round(Math.min(30, cols - 10) * grow);
            const height = Math.round(Math.min(7, area.h - 2) * grow);
            const left = Math.round(area.x + (area.w - width) / 2);
            const top = Math.round(area.y + (area.h - height) / 2);
            clipTo(left, top, width, height);
            grid.box(left, top, width, height, TONE.tint, "round");

            const typed = time < TOFI_KEYS ? 0 : Math.min(3, Math.floor((time - TOFI_KEYS) / TOFI_KEY) + 1);
            const query = "fir".slice(0, typed);
            const x = clipLeft + 1;
            const end = write(write(x, clipTop, "› ", TONE.tint), clipTop, query, TONE.text);
            if (time >= TOFI_ENTER || typed > 0 || Math.floor(time * 2) % 2 === 0) put(end, clipTop, " ", TONE.invert);

            let row = clipTop + 1;
            for (const name of LAUNCHABLE) {
                const match = name.indexOf(query);
                if (match < 0) continue;
                const selected = row === clipTop + 1;
                const tone = selected ? (time >= TOFI_ENTER ? TONE.invert : TONE.select) : TONE.muted;
                if (selected) for (let c = clipLeft; c < clipRight; c++) put(c, row, " ", tone);
                write(x, row, name, tone);
                if (!selected && query.length > 0) write(x + match, row, query, TONE.tint);
                row++;
            }
        }

        function drawDunst(time: number): void {
            const shown = easeOut((time - DUNST_IN) / 0.35) - easeInOut((time - DUNST_OUT) / 0.3);
            if (shown <= 0) return;
            const width = Math.min(28, Math.floor(cols * 0.55));
            const left = cols - 1 - width + Math.round((1 - shown) * (width + 2));
            const top = area.y;
            clipTo(left, top, width, 4);
            grid.box(left, top, width, 4, TONE.dim, "round");
            const x = clipLeft + 1;
            write(x, clipTop, "yay", TONE.text);
            write(clipRight - 4, clipTop, "now", TONE.faint);
            const end = write(x, clipTop + 1, "✓ ", TONE.mint);
            write(end, clipTop + 1, width >= 26 ? "14 packages upgraded" : "14 upgraded", TONE.muted);
        }

        return (now) => {
            const time = ((now % LOOP) + LOOP) % LOOP;
            let index = KEYS.length - 1;
            for (let i = 0; i < KEYS.length; i++) if ((KEYS[i]?.at ?? Infinity) <= time) index = i;
            const key = KEYS[index] ?? home;
            const prev = KEYS[(index + KEYS.length - 1) % KEYS.length] ?? home;
            const since = time >= key.at ? time - key.at : time + LOOP - key.at;

            let workspace = key.ws;
            if (prev.ws !== key.ws && since < SLIDE) {
                // Moving up a workspace slides the old one out to the left; moving down, to the right.
                // Whole-cell offsets keep each window's width steady as it slides.
                const p = easeInOut(since / SLIDE);
                const shift = Math.round(p * cols);
                const dir = key.ws > prev.ws ? 1 : -1;
                drawLayout(prev, -dir * shift, time);
                drawLayout(key, dir * (cols - shift), time);
                workspace = prev.ws + (key.ws - prev.ws) * p;
            } else if (prev.ws === key.ws && since < MOVE) {
                drawTween(prev, key, since, time);
            } else {
                drawLayout(key, 0, time);
            }

            if (during(time, TOFI_OPEN, FIREFOX_OPEN)) drawTofi(time);
            drawDunst(time);
            drawBar(time, workspace, key.focus);
        };
    },
};
