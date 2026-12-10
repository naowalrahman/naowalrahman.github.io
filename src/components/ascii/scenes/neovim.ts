// Naowal.nvim: a whole Neovim session on a loop. The dashboard's file picker
// fuzzy-finds lua/config/keymaps.lua; two lines are typed in insert mode at a
// typist's uneven pace while the supertab completion menu pops up, cycles and
// completes; :w writes the file, <leader>r asks which-key, and the custom runner
// prints every keymap into a split; then :qa, and nvim relaunches onto the dashboard.
import { bigText, bigWidth } from "../font";
import { TONE, type Grid, type Tone } from "../grid";
import { hash } from "../random";
import type { Scene } from "../scene";

const PATH = "lua/config/keymaps.lua";
const NAME = "keymaps.lua";

/** lua/config/keymaps.lua as it opens; the session types two more lines below its last. */
const FILE: readonly string[] = [
    "-- Keymaps are loaded on the VeryLazy event",
    "-- Docs: lazyvim.org/configuration/keymaps",
    "local map = vim.keymap.set",
    "",
    'map("i", "jk", "<Esc>", { desc = "Escape" })',
    'map("n", "<C-s>", "<cmd>w<cr><esc>")',
    'map("n", "<S-h>", "<cmd>bprevious<cr>")',
    'map("n", "<S-l>", "<cmd>bnext<cr>")',
    "",
    "-- move selected lines in visual mode",
    'map("v", "J", ":m \'>+1<cr>gv=gv")',
    'map("v", "K", ":m \'<-2<cr>gv=gv")',
    "",
    "-- supertab: accept, cycle or indent",
    'map("i", "<Tab>", function()',
    '  return require("config.supertab").tab()',
    "end, { expr = true })",
    'map("i", "<S-Tab>", function()',
    '  return require("config.supertab").back()',
    "end, { expr = true })",
    "",
    "-- <leader>r runs this file in a split",
];

/** The line the cursor was last left on, restored when the file opens. */
const RESUME_LINE = FILE.length - 1;

const KEYWORDS: Readonly<Record<string, true>> = {
    local: true,
    function: true,
    end: true,
    return: true,
    if: true,
    then: true,
};
const CONSTANTS: Readonly<Record<string, true>> = { true: true, false: true, nil: true, vim: true };

function isWordChar(char: string | undefined): boolean {
    return char !== undefined && /\w/.test(char);
}

/** A tone per character of a line of Lua, the way treesitter would colour it. */
function highlight(line: string): Uint8Array {
    const tones = new Uint8Array(line.length).fill(TONE.muted);
    let i = 0;
    while (i < line.length) {
        const char = line[i];
        if (char === "-" && line[i + 1] === "-") {
            tones.fill(TONE.faint, i);
            break;
        }
        if (char === '"') {
            const close = line.indexOf('"', i + 1);
            const end = close < 0 ? line.length : close + 1;
            tones.fill(TONE.mint, i, end);
            i = end;
        } else if (isWordChar(char)) {
            let end = i + 1;
            while (isWordChar(line[end])) end++;
            const word = line.slice(i, end);
            const tone = KEYWORDS[word]
                ? TONE.accent
                : CONSTANTS[word]
                  ? TONE.rose
                  : line[end] === "("
                    ? TONE.honey
                    : TONE.text;
            tones.fill(tone, i, end);
            i = end;
        } else {
            i++;
        }
    }
    return tones;
}

/** Highlighting by line; only a few dozen distinct lines are ever drawn, so it fills once and stays. */
const HIGHLIGHTS = new Map<string, Uint8Array>();

function tonesOf(line: string): Uint8Array {
    let tones = HIGHLIGHTS.get(line);
    if (tones === undefined) {
        tones = highlight(line);
        HIGHLIGHTS.set(line, tones);
    }
    return tones;
}

interface Item {
    readonly word: string;
    readonly kind: string;
}

const REQUIRE_ITEMS: readonly Item[] = [
    { word: "require", kind: "Function" },
    { word: "repeat", kind: "Keyword" },
    { word: "return", kind: "Keyword" },
    { word: "rawequal", kind: "Function" },
];

const RUNNER_ITEMS: readonly Item[] = [
    { word: "run", kind: "Method" },
    { word: "run_file", kind: "Method" },
    { word: "restart", kind: "Method" },
    { word: "root", kind: "Field" },
];

type Stroke = string | { readonly menu: readonly Item[] } | { readonly key: "tab" | "back" | "enter" };

/** Everything typed after `o`: text at a typist's pace, completion menus opening, and the keys that drive them. */
const SCRIPT: readonly Stroke[] = [
    "local run = re",
    { menu: REQUIRE_ITEMS },
    { key: "tab" },
    { key: "tab" },
    { key: "back" },
    '("config.runner").r',
    { menu: RUNNER_ITEMS },
    { key: "tab" },
    { key: "enter" },
    { key: "enter" },
    'map("n", "<leader>r", run)',
];

/** The buffer in insert mode just after one keystroke. */
interface Moment {
    /** Seconds after typing begins. */
    readonly at: number;
    /** The lines typed below the file so far. */
    readonly lines: readonly string[];
    readonly menu: readonly Item[] | null;
    /** The highlighted item, or -1 until Tab picks one. */
    readonly selected: number;
    /** The column the word being completed starts at, and how much of it was typed. */
    readonly column: number;
    readonly prefix: number;
}

const START: Moment = { at: 0, lines: [""], menu: null, selected: -1, column: 0, prefix: 0 };

/** The gap before `char`: quick inside words, slower for shifted symbols and new words, with the odd pause. */
function keyDelay(char: string, previous: string, n: number): number {
    let delay = 0.03 + hash(n, 5) * 0.04;
    if (!/[a-z]/.test(char)) delay += 0.02;
    if (previous === " ") delay += 0.03;
    if (hash(n, 9) < 0.05) delay += 0.16;
    return delay;
}

/** Plays SCRIPT into the buffer state after every keystroke. */
function compile(): Moment[] {
    const moments: Moment[] = [START];
    const lines = [""];
    let at = 0;
    let menu: readonly Item[] | null = null;
    let selected = -1;
    let column = 0;
    let prefix = 0;
    let previous = " ";
    let n = 0;
    const snapshot = (): void => {
        moments.push({ at, lines: [...lines], menu, selected, column, prefix });
    };
    for (const stroke of SCRIPT) {
        const last = lines.length - 1;
        const line = lines[last] ?? "";
        if (typeof stroke === "string") {
            for (const char of stroke) {
                at += keyDelay(char, previous, n++);
                previous = char;
                menu = null;
                lines[last] = (lines[last] ?? "") + char;
                snapshot();
            }
        } else if ("menu" in stroke) {
            // The menu opens a beat after the keystroke that asked for it.
            at += 0.12;
            column = line.length;
            while (isWordChar(line[column - 1])) column--;
            prefix = line.length - column;
            menu = stroke.menu;
            selected = -1;
            snapshot();
        } else if (stroke.key === "enter") {
            at += 0.26;
            // With an item highlighted, Enter accepts it; otherwise it starts a new line.
            if (menu !== null && selected >= 0) menu = null;
            else lines.push("");
            snapshot();
        } else {
            const count = menu?.length ?? 1;
            at += stroke.key === "tab" ? 0.36 : 0.42;
            selected = (selected + (stroke.key === "tab" ? 1 : count - 1)) % count;
            lines[last] = line.slice(0, column) + (menu?.[selected]?.word ?? "");
            snapshot();
        }
    }
    return moments;
}

const MOMENTS = compile();
const FINAL = MOMENTS[MOMENTS.length - 1] ?? START;

function bytes(lines: readonly string[]): number {
    return lines.reduce((sum, line) => sum + line.length + 1, 0);
}

const SAVED = [...FILE, ...FINAL.lines];
const OPENED_LONG = `"${PATH}" ${FILE.length}L, ${bytes(FILE)}B`;
const OPENED_SHORT = `"${NAME}" ${FILE.length}L, ${bytes(FILE)}B`;
const WRITTEN_LONG = `"${PATH}" ${SAVED.length}L, ${bytes(SAVED)}B written`;
const WRITTEN_SHORT = `"${NAME}" ${SAVED.length}L written`;

/** What the runner prints: its command, each keymap the file sets, then a summary. */
const KEYMAPS: readonly (readonly [string, string, string])[] = [
    ["i", "jk", "<Esc>"],
    ["n", "<C-s>", "<cmd>w<cr><esc>"],
    ["n", "<S-h>", "<cmd>bprevious<cr>"],
    ["n", "<S-l>", "<cmd>bnext<cr>"],
    ["v", "J", ":m '>+1<cr>gv=gv"],
    ["v", "K", ":m '<-2<cr>gv=gv"],
    ["i", "<Tab>", "supertab.tab"],
    ["i", "<S-Tab>", "supertab.back"],
    ["n", "<leader>r", "runner.run"],
];
const OUTPUT_LINES = KEYMAPS.length + 2;

const FILES: readonly string[] = [
    PATH,
    "lua/config/options.lua",
    "lua/plugins/runner.lua",
    "lua/plugins/supertab.lua",
    "lua/plugins/which-key.lua",
    "lua/config/lazy.lua",
    "lua/plugins/dashboard.lua",
    "lua/plugins/markdown.lua",
    "lua/config/autocmds.lua",
    "lua/plugins/colorscheme.lua",
    "init.lua",
    "lazy-lock.json",
    "stylua.toml",
];
const QUERY = "keym";

interface Match {
    readonly path: string;
    /** Bit i is set when the query matched the path's character i. */
    readonly mask: number;
}

function fuzzy(query: string): Match[] {
    const matches: Match[] = [];
    for (const path of FILES) {
        let mask = 0;
        let from = 0;
        for (const char of query) {
            const found = path.indexOf(char, from);
            if (found < 0) {
                mask = -1;
                break;
            }
            mask |= 1 << found;
            from = found + 1;
        }
        if (mask !== -1) matches.push({ path, mask });
    }
    return matches;
}

const MATCHES = Array.from({ length: QUERY.length + 1 }, (_, typed) => fuzzy(QUERY.slice(0, typed)));

// The session's timeline, in seconds from launch.
const PICK = 0.85;
const PICKER = 1.0;
const QUERY_TIMES = [1.25, 1.36, 1.5, 1.6];
const CONFIRM = 1.9;
const OPEN = 2.05;
const INSERT = OPEN + 0.45;
const TYPE_START = INSERT + 0.15;
const ESCAPE = TYPE_START + FINAL.at + 0.3;
const COLON = ESCAPE + 0.4;
const W_KEY = COLON + 0.15;
const WRITE = W_KEY + 0.22;
const LEADER = WRITE + 0.45;
const WHICH_KEY = LEADER + 0.2;
const R_KEY = WHICH_KEY + 0.45;
const RUN = R_KEY + 0.12;
const OUTPUT_TIMES = Array.from(
    { length: OUTPUT_LINES },
    (_, i) => RUN + 0.3 + i * 0.085 + hash(i, 3) * 0.04 + (i === OUTPUT_LINES - 1 ? 0.2 : 0),
);
const DONE = OUTPUT_TIMES[OUTPUT_LINES - 1] ?? RUN;
const QUIT = DONE + 0.7;
const QUIT_KEYS = [QUIT, QUIT + 0.13, QUIT + 0.23];
const EXIT = QUIT + 0.45;
const RELAUNCH = EXIT + 0.35;
const LOOP = RELAUNCH + 0.45;

/** The poster: the completion menu open, Tab having just landed on `require`. */
const POSTER =
    Math.round(
        (TYPE_START +
            (MOMENTS.find((moment) => moment.menu === REQUIRE_ITEMS && moment.selected === 0)?.at ?? 0) +
            0.2) *
            10,
    ) / 10;

/** The dashboard's menu, ranked so the shortest dashboards keep the first few. */
const MENU: readonly (readonly [key: string, label: string, rank: number])[] = [
    ["f", "Find file", 0],
    ["n", "New file", 4],
    ["r", "Recent files", 1],
    ["c", "Config", 2],
    ["s", "Restore session", 6],
    ["l", "Lazy", 5],
    ["q", "Quit", 3],
];

const RECENT: readonly (readonly [string, string])[] = [
    [NAME, "lua/config"],
    ["runner.lua", "lua/plugins"],
    ["options.lua", "lua/config"],
    ["supertab.lua", "lua/plugins"],
    ["init.lua", "~/.config/nvim"],
];
const PROJECTS = ["~/code/naowal.nvim", "~/code/naowalrahman.github.io"];

/** The explorer tree: depth, name, and whether it's an open folder, a closed one or a file. */
const TREE: readonly (readonly [number, string, "open" | "closed" | "file"])[] = [
    [0, "nvim", "open"],
    [1, "lua", "open"],
    [2, "config", "open"],
    [3, "autocmds.lua", "file"],
    [3, NAME, "file"],
    [3, "lazy.lua", "file"],
    [3, "options.lua", "file"],
    [2, "plugins", "closed"],
    [1, "init.lua", "file"],
    [1, "lazy-lock.json", "file"],
    [1, "stylua.toml", "file"],
];

const TABS = ["options.lua", NAME, "supertab.lua"];

const WHICH_KEY_ITEMS: readonly (readonly [string, string])[] = [
    ["b", "+buffer"],
    ["c", "+code"],
    ["f", "+file/find"],
    ["g", "+git"],
    ["q", "+quit/session"],
    ["r", "Run file"],
    ["s", "+search"],
    ["u", "+ui"],
];

const NUMBERS = Array.from({ length: 100 }, (_, i) => String(i));
const SPINNER = "-\\|/";
const NO_LINES: readonly string[] = [];
const GUTTER = 5;

/** How many of `times` have passed by `clock`. */
function passed(times: readonly number[], clock: number): number {
    let count = 0;
    while (count < times.length && clock >= (times[count] ?? Infinity)) count++;
    return count;
}

function momentAt(t: number): Moment {
    let found = START;
    for (const moment of MOMENTS) {
        if (moment.at > t) break;
        found = moment;
    }
    return found;
}

export const neovim: Scene = {
    poster: POSTER,
    create(grid: Grid) {
        const { cols, rows } = grid;

        // Editor chrome, dropped piece by piece as the grid narrows.
        const explorer = cols >= 78 ? 24 : 0;
        const tabs = cols >= 60;
        const wide = cols >= 70;
        const left = explorer;
        const codeX = left + GUTTER;
        const textTop = tabs ? 1 : 0;
        const statusRow = rows - 2;
        const textRows = statusRow - textTop;
        const menuRows = rows >= 15 ? 4 : 3;
        // The file opens scrolled so the first typed line has just enough room below it for the completion menu.
        const top0 = Math.max(0, RESUME_LINE + 1 - (textRows - menuRows - 3));
        const splitRows = Math.max(3, Math.round(textRows * 0.42));

        // The dashboard: logo over the menu, recent files beside them when there's room.
        const logoWidth = bigWidth("NAOWAL") + 6;
        const pane = cols >= 84;
        const paneWidth = 30;
        const menu = MENU.filter(([, , rank]) => rank < Math.max(4, Math.min(MENU.length, rows - 9)));
        const blockWidth = logoWidth + (pane ? 6 + paneWidth : 0);
        const blockHeight = menu.length + 7;
        const blockX = Math.floor((cols - blockWidth) / 2);
        const blockY = Math.max(0, Math.floor((rows - blockHeight) / 2));

        function lineAt(index: number, added: readonly string[]): string {
            return index < FILE.length ? (FILE[index] ?? "") : (added[index - FILE.length] ?? "");
        }

        function drawCode(x: number, y: number, line: string, right: number): void {
            const tones = tonesOf(line);
            for (let i = 0; i < line.length && x + i < right; i++) {
                const glyph = line[i] ?? " ";
                if (glyph !== " ") grid.put(x + i, y, glyph, (tones[i] ?? TONE.muted) as Tone);
            }
        }

        function dim(): void {
            for (let y = 0; y < rows; y++) {
                for (let x = 0; x < cols; x++) if (grid.glyphAt(x, y) !== " ") grid.paint(x, y, TONE.faint);
            }
        }

        function drawDashboard(clock: number): void {
            bigText(grid, blockX, blockY * 2, "NAOWAL", TONE.tint);
            grid.text(blockX + logoWidth - 5, blockY + 3, ".nvim", TONE.text);
            // A glint runs across the logo just after launch.
            if (clock < 1) {
                const glint = blockX - 4 + (clock / 0.8) * (logoWidth + 8);
                for (let row = 0; row < 4; row++) {
                    for (let x = Math.floor(glint + row - 1.5); x <= glint + row + 1.5; x++) {
                        if (grid.glyphAt(x, blockY + row) !== " ") grid.paint(x, blockY + row, TONE.text);
                    }
                }
            }

            menu.forEach(([key, label], i) => {
                const y = blockY + 5 + i;
                const pressed = i === 0 && clock >= PICK && clock < PICKER;
                if (pressed) grid.fill(blockX, y, logoWidth, 1, " ", TONE.select);
                grid.text(blockX + 1, y, label, pressed ? TONE.select : i === 0 ? TONE.text : TONE.muted);
                grid.put(blockX + logoWidth - 2, y, key, pressed ? TONE.select : i === 0 ? TONE.invert : TONE.tint);
            });

            const footer = blockY + blockHeight - 1;
            let x = Math.floor((cols - 38) / 2);
            x = grid.text(x, footer, "Neovim loaded ", TONE.faint);
            x = grid.text(x, footer, "42/57", TONE.tint);
            x = grid.text(x, footer, " plugins in ", TONE.faint);
            grid.text(x, footer, "38.21ms", TONE.tint);

            if (!pane) return;
            const paneX = blockX + logoWidth + 6;
            const recent = Math.min(RECENT.length, blockHeight - 7);
            grid.text(paneX, blockY, "Recent files", TONE.text);
            for (let i = 0; i < recent; i++) {
                const [name, dir] = RECENT[i] ?? ["", ""];
                grid.text(paneX + 2, blockY + 1 + i, name, TONE.muted);
                grid.text(paneX + 17, blockY + 1 + i, dir, TONE.faint);
            }
            grid.text(paneX, blockY + recent + 2, "Projects", TONE.text);
            PROJECTS.forEach((project, i) => grid.text(paneX + 2, blockY + recent + 3 + i, project, TONE.muted));
        }

        function drawPicker(clock: number): void {
            const typed = passed(QUERY_TIMES, clock);
            const matches = MATCHES[typed] ?? [];
            const preview = cols >= 90;
            const width = preview ? Math.min(cols - 8, 92) : Math.min(cols - 4, 44);
            const height = Math.min(rows - 2, 10);
            const x = Math.floor((cols - width) / 2);
            const y = Math.floor((rows - height) / 2);
            const listWidth = preview ? Math.min(40, Math.floor(width * 0.45)) : width - 1;

            grid.fill(x, y, width, height, " ");
            grid.box(x, y, width, height, TONE.muted, "round");
            grid.text(x + 2, y, " Find Files ", TONE.text);
            grid.hline(x + 1, x + listWidth - 1, y + 2, "─", TONE.faint);
            grid.put(x, y + 2, "├", TONE.muted);
            if (preview) {
                grid.vline(x + listWidth, y + 1, y + height - 2, "│", TONE.muted);
                grid.put(x + listWidth, y, "┬", TONE.muted);
                grid.put(x + listWidth, y + 2, "┤", TONE.muted);
                grid.put(x + listWidth, y + height - 1, "┴", TONE.muted);
                grid.text(x + listWidth + 2, y, ` ${NAME} `, TONE.text);
                for (let row = 0; row < height - 2; row++) {
                    drawCode(x + listWidth + 2, y + 1 + row, FILE[row] ?? "", x + width - 1);
                }
            } else {
                grid.put(x + width - 1, y + 2, "┤", TONE.muted);
            }

            const end = grid.text(x + 2, y + 1, "› ", TONE.tint);
            const cursor = grid.text(end, y + 1, QUERY.slice(0, typed), TONE.text);
            if (clock < CONFIRM) grid.put(cursor, y + 1, " ", TONE.invert);
            grid.textRight(x + listWidth - 1, y + 1, `${matches.length}/${FILES.length}`, TONE.faint);

            for (let i = 0; i < matches.length && i < height - 4; i++) {
                const match = matches[i];
                if (match === undefined) continue;
                const row = y + 3 + i;
                const chosen = i === 0 && clock >= CONFIRM;
                if (chosen) grid.fill(x + 1, row, listWidth - 1, 1, " ", TONE.select);
                if (i === 0) grid.put(x + 2, row, "›", chosen ? TONE.select : TONE.tint);
                const slash = match.path.lastIndexOf("/");
                for (let c = 0; c < match.path.length && x + 4 + c < x + listWidth - 1; c++) {
                    const tone = chosen
                        ? TONE.select
                        : (match.mask >> c) & 1
                          ? TONE.tint
                          : c <= slash
                            ? TONE.faint
                            : i === 0
                              ? TONE.text
                              : TONE.muted;
                    grid.put(x + 4 + c, row, match.path[c] ?? " ", tone);
                }
            }
        }

        function drawExplorer(modified: boolean): void {
            const width = explorer - 1;
            for (let i = 0; i < TREE.length && i < statusRow; i++) {
                const [depth, name, kind] = TREE[i] ?? [0, "", "file"];
                const x = 1 + depth * 2;
                if (name === NAME) {
                    grid.fill(0, i, width, 1, " ", TONE.select);
                    grid.text(x + 2, i, name, TONE.select);
                    if (modified) grid.put(width - 2, i, "●", TONE.select);
                } else if (kind === "file") {
                    grid.text(x + 2, i, name, TONE.muted);
                } else {
                    grid.put(x, i, kind === "open" ? "▼" : "▶", TONE.faint);
                    grid.text(x + 2, i, name, TONE.accent);
                }
            }
            grid.vline(width, 0, statusRow - 1, "│", TONE.faint);
        }

        function drawTabs(modified: boolean): void {
            let x = left;
            for (const name of TABS) {
                const width = name.length + 4;
                if (name === NAME) {
                    grid.put(x, 0, "▎", TONE.tint);
                    grid.fill(x + 1, 0, width, 1, " ", TONE.select);
                    grid.text(x + 2, 0, name, TONE.select);
                    grid.put(x + 3 + name.length, 0, modified ? "●" : "×", TONE.select);
                } else {
                    grid.text(x + 2, 0, name, TONE.faint);
                    grid.put(x + 3 + name.length, 0, "×", TONE.faint);
                }
                x += width + 1;
            }
        }

        function drawMenu(moment: Moment, cursorY: number, bottom: number): void {
            const items = moment.menu;
            if (items === null) return;
            let wordWidth = 0;
            let kindWidth = 0;
            for (const item of items) {
                wordWidth = Math.max(wordWidth, item.word.length);
                kindWidth = Math.max(kindWidth, item.kind.length);
            }
            // The words line up under the one being typed; the kinds go when there's no room for them.
            let inner = wordWidth + kindWidth + 5;
            let x = codeX + moment.column - 2;
            const kinds = x + inner + 2 <= cols;
            if (!kinds) inner = wordWidth + 2;
            x = Math.max(left, Math.min(x, cols - inner - 2));
            const count = Math.min(items.length, menuRows);
            const height = count + 2;
            const y = cursorY + 1 + height <= bottom ? cursorY + 1 : cursorY - height;

            grid.fill(x + 1, y + 1, inner, count, " ");
            grid.box(x, y, inner + 2, height, TONE.faint, "round");
            for (let i = 0; i < count; i++) {
                const item = items[i];
                if (item === undefined) continue;
                const row = y + 1 + i;
                if (i === moment.selected) {
                    grid.fill(x + 1, row, inner, 1, " ", TONE.select);
                    grid.text(x + 2, row, item.word, TONE.select);
                    if (kinds) grid.textRight(x + inner, row, item.kind, TONE.select);
                    continue;
                }
                grid.text(x + 2, row, item.word, TONE.text);
                for (let c = 0; c < moment.prefix; c++) grid.paint(x + 2 + c, row, TONE.tint);
                if (kinds) grid.textRight(x + inner, row, item.kind, TONE.faint);
            }
        }

        function drawWhichKey(clock: number): void {
            const count = Math.min(WHICH_KEY_ITEMS.length, textRows - 3);
            const width = 20;
            const x = cols - width - 1;
            const y = statusRow - count - 2;
            grid.fill(x + 1, y + 1, width - 2, count, " ");
            grid.box(x, y, width, count + 2, TONE.muted, "round");
            grid.text(x + 2, y, " <leader> ", TONE.faint);
            for (let i = 0; i < count; i++) {
                const [key, label] = WHICH_KEY_ITEMS[i] ?? ["", ""];
                const row = y + 1 + i;
                if (key === "r" && clock >= R_KEY) {
                    grid.fill(x + 1, row, width - 2, 1, " ", TONE.select);
                    grid.text(x + 2, row, key, TONE.select);
                    grid.text(x + 5, row, label, TONE.select);
                    continue;
                }
                grid.text(x + 2, row, key, TONE.tint);
                grid.text(x + 5, row, label, label.startsWith("+") ? TONE.accent : TONE.text);
            }
        }

        function drawRunner(clock: number, y: number, height: number): void {
            grid.hline(left, cols - 1, y, "─", TONE.faint);
            if (explorer > 0) grid.put(left - 1, y, "├", TONE.faint);
            const end = grid.text(left + 1, y, " runner ", TONE.tint);
            grid.text(end, y, `${NAME} `, TONE.muted);
            if (clock >= DONE) grid.textRight(cols - 1, y, " ✓ exit 0 ", TONE.mint);
            else {
                const spinner = SPINNER[Math.floor(clock * 12) % SPINNER.length] ?? "-";
                grid.textRight(cols - 1, y, ` ${spinner} ${(clock - RUN).toFixed(1)}s `, TONE.muted);
            }

            const printed = passed(OUTPUT_TIMES, clock);
            const first = Math.max(0, printed - (height - 1));
            const x = left + 1;
            for (let i = first; i < printed; i++) {
                const row = y + 1 + i - first;
                if (i === 0) {
                    grid.text(x, row, "$", TONE.faint);
                    grid.text(x + 2, row, `nvim -l ${PATH}`, TONE.muted);
                } else if (i === OUTPUT_LINES - 1) {
                    grid.text(x, row, "✓", TONE.mint);
                    grid.text(x + 2, row, `${KEYMAPS.length} keymaps set in 4ms`, TONE.muted);
                } else {
                    const [mode, lhs, rhs] = KEYMAPS[i - 1] ?? ["", "", ""];
                    const fresh = i === KEYMAPS.length;
                    grid.text(x + 2, row, mode, TONE.accent);
                    grid.text(x + 5, row, lhs, TONE.tint);
                    const after = grid.text(x + 16, row, rhs, fresh ? TONE.text : TONE.muted);
                    if (fresh && after + 7 < cols) grid.text(after + 2, row, "+ new", TONE.honey);
                }
            }
        }

        function drawStatus(clock: number, line: number, column: number, total: number, modified: boolean): void {
            const commanding = (clock >= COLON && clock < WRITE) || clock >= QUIT;
            const mode = commanding ? " COMMAND " : clock >= INSERT && clock < ESCAPE ? " INSERT " : " NORMAL ";
            let x = grid.text(0, statusRow, mode, TONE.invert);
            if (wide) {
                grid.fill(x, statusRow, 7, 1, " ", TONE.select);
                x = grid.text(x + 1, statusRow, "main", TONE.select) + 2;
                x = grid.text(x, statusRow, "lua/config/", TONE.faint);
            } else {
                x += 1;
            }
            x = grid.text(x, statusRow, NAME, TONE.text);
            if (modified) grid.put(x + 1, statusRow, "●", TONE.honey);

            const right = grid.textRight(cols, statusRow, ` ${line + 1}:${column + 1} `, TONE.invert);
            if (!wide) return;
            const progress = line === 0 ? "Top" : line === total - 1 ? "Bot" : `${Math.round((line / total) * 100)}%`;
            const section = ` lua  ${progress} `;
            const start = grid.textRight(right, statusRow, section, TONE.select);
            const added = total - FILE.length;
            if (added > 0) grid.textRight(start - 1, statusRow, `+${added}`, TONE.mint);
        }

        function drawCommandLine(clock: number): void {
            const row = rows - 1;
            if (clock < INSERT) grid.text(0, row, wide ? OPENED_LONG : OPENED_SHORT, TONE.muted);
            else if (clock < ESCAPE) grid.text(0, row, "-- INSERT --", TONE.text);
            else if (clock >= COLON && clock < WRITE) {
                grid.put(grid.text(0, row, clock >= W_KEY ? ":w" : ":", TONE.text), row, " ", TONE.invert);
            } else if (clock >= WRITE && clock < QUIT) {
                grid.text(0, row, wide ? WRITTEN_LONG : WRITTEN_SHORT, TONE.muted);
            } else if (clock >= QUIT) {
                const typed = passed(QUIT_KEYS, clock);
                grid.put(grid.text(0, row, ":qa".slice(0, typed), TONE.text), row, " ", TONE.invert);
            }
        }

        function drawEditor(clock: number): void {
            const inserting = clock >= INSERT && clock < ESCAPE;
            const moment = clock >= TYPE_START ? momentAt(clock - TYPE_START) : null;
            const added = moment?.lines ?? (clock >= INSERT ? START.lines : NO_LINES);
            const total = FILE.length + added.length;
            const cursorLine = clock >= INSERT ? total - 1 : RESUME_LINE;
            const current = lineAt(cursorLine, added);
            const cursorColumn = inserting ? current.length : clock >= INSERT ? Math.max(0, current.length - 1) : 0;
            const modified = clock >= INSERT && clock < WRITE;

            if (explorer > 0) drawExplorer(modified);
            if (tabs) drawTabs(modified);

            const split = clock >= RUN ? Math.round(splitRows * (1 - (1 - Math.min(1, (clock - RUN) / 0.25)) ** 3)) : 0;
            const windowRows = textRows - split;
            const top = Math.max(top0, cursorLine - windowRows + 2);
            let cursorY = textTop;
            for (let row = 0; row < windowRows; row++) {
                const index = top + row;
                const y = textTop + row;
                if (index >= total) {
                    grid.put(left, y, "~", TONE.faint);
                    continue;
                }
                const isCursor = index === cursorLine;
                if (isCursor) cursorY = y;
                const number = NUMBERS[isCursor ? index + 1 : Math.abs(index - cursorLine)] ?? "";
                grid.textRight(left + 3, y, number, isCursor ? TONE.tint : TONE.faint);
                if (index >= FILE.length) grid.put(left + 3, y, "▎", TONE.tint);
                drawCode(codeX, y, lineAt(index, added), cols);
            }

            const commanding = (clock >= COLON && clock < WRITE) || clock >= QUIT;
            if (inserting) grid.put(codeX + cursorColumn, cursorY, "▎", TONE.text);
            else if (!commanding) grid.put(codeX + cursorColumn, cursorY, current[cursorColumn] ?? " ", TONE.invert);
            if (inserting && moment !== null) drawMenu(moment, cursorY, textTop + windowRows);
            if (clock >= WHICH_KEY && clock < RUN) drawWhichKey(clock);
            if (split > 0) drawRunner(clock, textTop + windowRows, split);

            drawStatus(clock, cursorLine, cursorColumn, total, modified);
            drawCommandLine(clock);
        }

        function drawShell(clock: number): void {
            const end = grid.text(1, 0, "~/.config/nvim", TONE.accent);
            const prompt = grid.text(end + 1, 0, "$ ", TONE.muted);
            const typed = Math.max(0, Math.floor((clock - EXIT - 0.08) / 0.05));
            grid.put(grid.text(prompt, 0, "nvim".slice(0, typed), TONE.text), 0, " ", TONE.invert);
        }

        return (time) => {
            const clock = ((time % LOOP) + LOOP) % LOOP;
            if (clock < OPEN) {
                drawDashboard(clock);
                if (clock >= PICKER) {
                    dim();
                    drawPicker(clock);
                }
            } else if (clock >= RELAUNCH) {
                drawDashboard(clock);
                grid.scramble((clock - RELAUNCH) / (LOOP - RELAUNCH), Math.floor(clock * 30));
            } else if (clock >= EXIT) {
                drawShell(clock);
            } else {
                drawEditor(clock);
            }
        };
    },
};
