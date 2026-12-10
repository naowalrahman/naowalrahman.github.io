// UFM: someone driving the ncurses file manager. The cursor walks down the
// listing into src/, a file is created through the bottom prompt, chmodded
// bit by bit, a stale object file is deleted, and the session climbs back up.
// Each keypress lights its hint on the bottom line, and on wide grids the right
// pane previews whatever is under the cursor: C source, a directory's children,
// a hexdump or a permissions grid.
import { TONE, type Grid, type Tone } from "../grid";
import { hash } from "../random";
import type { Scene } from "../scene";

interface Entry {
    /** Directories end in "/", executables in "*", as with `ls -F`. */
    readonly name: string;
    readonly size: number;
    readonly sizeText: string;
    readonly mode: string;
    readonly date: string;
}

function human(bytes: number): string {
    if (bytes < 1024) return `${bytes}`;
    return bytes < 10240 ? `${(bytes / 1024).toFixed(1)}K` : `${Math.round(bytes / 1024)}K`;
}

function make(name: string, size = 4096, date = "Dec 08"): Entry {
    const mode = name.endsWith("/") ? "drwxr-xr-x" : name.endsWith("*") ? "-rwxr-xr-x" : "-rw-r--r--";
    return { name, size, sizeText: human(size), mode, date };
}

const UP = make("../", 4096, "Dec 07");
const SRC = make("src/");
const MAIN_O = make("main.o", 8290);
const NOTES = make("notes.txt", 0, "Dec 09");

const ROOT: readonly Entry[] = [
    UP,
    make(".git/", 4096, "Dec 09"),
    make("build/"),
    make("docs/", 4096, "Nov 21"),
    make("include/", 4096, "Nov 30"),
    SRC,
    make("tests/", 4096, "Dec 02"),
    make(".clang-format", 412, "Oct 14"),
    make(".gitignore", 38, "Oct 14"),
    make("LICENSE", 1071, "Oct 14"),
    make("Makefile", 702, "Dec 01"),
    make("README.md", 2355, "Dec 05"),
    make("ufm*", 62480),
];

const SRC_HEAD = [
    UP,
    make("ui/", 4096, "Dec 06"),
    make("fs.c", 3482),
    make("fs.h", 612, "Dec 03"),
    make("input.c", 2150),
    make("main.c", 1843, "Dec 07"),
];
const SRC_TAIL = [make("perms.c", 2764, "Dec 04"), make("status.c", 1536, "Dec 06"), make("ufm.h", 940, "Dec 03")];
const SRC_BEFORE: readonly Entry[] = [...SRC_HEAD, MAIN_O, ...SRC_TAIL];
const SRC_BOTH: readonly Entry[] = [...SRC_HEAD, MAIN_O, NOTES, ...SRC_TAIL];
const SRC_AFTER: readonly Entry[] = [...SRC_HEAD, NOTES, ...SRC_TAIL];
const NOTES_INDEX = SRC_BOTH.indexOf(NOTES);
const SRC_INDEX = ROOT.indexOf(SRC);

/** Children of the directories the cursor passes over, for the preview pane. */
const TREES: Readonly<Record<string, readonly Entry[]>> = {
    "../": ["auction/", "candles/", "dotfiles/", "jelly/", "munchy/", "nvim/", "swerve/", "ufm/"].map((n) => make(n)),
    ".git/": [
        make("hooks/"),
        make("info/"),
        make("logs/"),
        make("objects/"),
        make("refs/"),
        make("COMMIT_EDITMSG", 31),
        make("HEAD", 21),
        make("config", 312),
        make("description", 73),
        make("index", 2977),
    ],
    "build/": [make("obj/"), make("compile_commands.json", 6214), make("ufm*", 62480)],
    "docs/": [make("keys.md", 1433), make("screenshot.png", 188_416), make("ufm.1", 3290)],
    "include/": [make("ufm/"), make("config.h", 1210), make("version.h", 96)],
    "tests/": [make("run.sh*", 388), make("test_fs.c", 2410), make("test_perms.c", 1870)],
    "ui/": [make("colors.c", 1125), make("draw.c", 4710), make("draw.h", 512), make("prompt.c", 2390)],
};

const SOURCES: Readonly<Record<string, readonly string[]>> = {
    "fs.c": [
        "#include <dirent.h>",
        "#include <sys/stat.h>",
        '#include "ufm.h"',
        "",
        "int fs_list(const char *path,",
        "            struct entry *out)",
        "{",
        "    DIR *dir = opendir(path);",
        "    if (!dir)",
        "        return -1;",
        "    struct dirent *d;",
        "    int n = 0;",
        "    while ((d = readdir(dir)))",
        "        n += fs_stat(d, &out[n]);",
        "    closedir(dir);",
        "    return n;",
        "}",
    ],
    "fs.h": [
        "#ifndef UFM_FS_H",
        "#define UFM_FS_H",
        "",
        "#include <sys/types.h>",
        "",
        "struct entry {",
        "    char name[256];",
        "    off_t size;",
        "    mode_t mode;",
        "    bool is_dir;",
        "};",
        "",
        "int fs_create(const char *name);",
        "int fs_remove(const char *name);",
        "int fs_chmod(const char *name,",
        "             mode_t mode);",
        "",
        "#endif",
    ],
    "input.c": [
        "#include <ncurses.h>",
        '#include "ufm.h"',
        "",
        "void on_key(struct ufm *u, int ch)",
        "{",
        "    switch (ch) {",
        "    case 'j': case KEY_DOWN:",
        "        cursor_move(u, +1);",
        "        break;",
        "    case 'n':",
        "        prompt_create(u);",
        "        break;",
        "    case 'd':",
        "        prompt_delete(u);",
        "        break;",
        "    case 'c':",
        "        prompt_chmod(u);",
        "        break;",
        "    }",
        "}",
    ],
    "main.c": [
        "#include <locale.h>",
        "#include <ncurses.h>",
        '#include "ufm.h"',
        "",
        "int main(int argc, char **argv)",
        "{",
        '    setlocale(LC_ALL, "");',
        "    initscr();",
        "    cbreak();",
        "    noecho();",
        "    keypad(stdscr, TRUE);",
        "",
        "    struct ufm u = {0};",
        "    ufm_open(&u, argv[1]);",
        "    while (u.running) {",
        "        ufm_draw(&u);",
        "        on_key(&u, getch());",
        "    }",
        "    endwin();",
        "    return 0;",
        "}",
    ],
};

interface Span {
    readonly x: number;
    readonly text: string;
    readonly tone: Tone;
}

/** Space-padded so a keyword is found with ` ${word} `. */
const KEYWORDS = " int char void const static struct return if else while for switch case break bool off_t mode_t DIR ";

/** Light C highlighting: keywords in the card's colour, calls bright, strings, constants and comments their own. */
function highlight(line: string): readonly Span[] {
    const spans: Span[] = [];
    const directive = line.startsWith("#");
    let i = 0;
    while (i < line.length) {
        const ch = line[i] ?? "";
        let end = i + 1;
        let tone: Tone = TONE.faint;
        if (ch === " ") {
            while (line[end] === " ") end++;
            i = end;
            continue;
        }
        if (line.startsWith("//", i)) {
            end = line.length;
        } else if (ch === '"' || ch === "'" || (directive && ch === "<")) {
            end = line.indexOf(ch === "<" ? ">" : ch, i + 1) + 1 || line.length;
            tone = TONE.mint;
        } else if (/[A-Za-z_#]/.test(ch)) {
            while (/\w/.test(line[end] ?? "")) end++;
            const word = line.slice(i, end);
            if (ch === "#" || KEYWORDS.includes(`  `)) tone = TONE.tint;
            else if (word.length > 1 && word === word.toUpperCase()) tone = TONE.honey;
            else tone = line[end] === "(" ? TONE.text : TONE.muted;
        } else if (/\d/.test(ch)) {
            while (/\d/.test(line[end] ?? "")) end++;
            tone = TONE.honey;
        }
        spans.push({ x: i, text: line.slice(i, end), tone });
        i = end;
    }
    return spans;
}

const HIGHLIGHTED: Readonly<Record<string, readonly (readonly Span[])[]>> = Object.fromEntries(
    Object.entries(SOURCES).map(([name, lines]) => [name, lines.map(highlight)]),
);

/**
 * 256 bytes of an ELF file (`kind` 1 relocatable, 2 executable): the real header,
 * a body of mostly small numbers, and `strings` from `at` so the ASCII column reads.
 */
function hexdump(kind: number, seed: number, strings: string, at: number): readonly number[] {
    const header = [0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, kind, 0, 0x3e, 0, 1, 0, 0, 0];
    return Array.from({ length: 256 }, (_, i) => {
        if (i < header.length) return header[i] ?? 0;
        if (i >= at && i < at + strings.length) return strings.charCodeAt(i - at);
        const r = hash(i, seed);
        return r < 0.45 ? 0 : r < 0.75 ? Math.floor(hash(i, seed, 1) * 16) : Math.floor(hash(i, seed, 2) * 256);
    });
}

const HEX: Readonly<Record<string, readonly number[]>> = {
    "main.o": hexdump(1, 5, "\0main.c\0main\0setlocale\0initscr\0cbreak\0noecho\0keypad\0ufm_open\0", 0x58),
    "ufm*": hexdump(2, 9, "\0/lib64/ld-linux-x86-64.so.2\0libncursesw.so.6\0", 0x48),
};
const HEX_DIGITS = "0123456789abcdef";

/** Keys the session presses, `at` seconds into the loop. "rm" is the app finishing a delete, not a key. */
interface Press {
    readonly at: number;
    readonly key: string;
}

/** Seconds the chmod sweep spends on each permission bit, and the delete wipe. */
const BIT_STEP = 0.08;
const SWEEP = BIT_STEP * 9;
const WIPE = 0.3;

const MODE_FROM = "-rw-r--r--";
const MODE_TO = "-rw-------";

function script(): readonly Press[] {
    const presses: Press[] = [];
    let at = 0;
    const press = (pause: number, key: string): void => {
        at += pause;
        presses.push({ at, key });
    };
    const type = (text: string, pause: number): void => {
        [...text].forEach((key, i) => press(i === 0 ? pause : 0.08 + hash(i, text.length, 11) * 0.08, key));
    };

    // Down to src/ and in, then down to main.c.
    press(0.7, "j");
    for (let i = 1; i < SRC_INDEX; i++) press(0.3, "j");
    press(0.7, "l");
    press(0.6, "j");
    for (let i = 2; i < SRC_HEAD.length; i++) press(0.3, "j");
    // A new file, made private.
    press(0.8, "n");
    type("notes.txt", 0.35);
    press(0.45, "\n");
    press(0.8, "c");
    type("600", 0.4);
    press(0.4, "\n");
    // Up to the stale object file and delete it.
    press(SWEEP + 0.5, "k");
    press(0.5, "d");
    press(0.7, "y");
    press(WIPE, "rm");
    // Back out and up to the top, where the loop began.
    press(0.7, "h");
    for (let i = 0; i < SRC_INDEX; i++) press(i === 0 ? 0.7 : 0.3, "k");
    return presses;
}

const PRESSES = script();
const PERIOD = (PRESSES[PRESSES.length - 1]?.at ?? 0) + 0.9;

type Prompt = "" | "new" | "chmod" | "delete";
type Message = "" | "created" | "chmod" | "deleted";

/** Where the session stands at some moment, and when its recent changes happened. */
interface Session {
    inSrc: boolean;
    cursor: number;
    notes: boolean;
    mainO: boolean;
    prompt: Prompt;
    promptAt: number;
    typed: string;
    typedAt: number;
    key: string;
    keyAt: number;
    movedAt: number;
    dirAt: number;
    chmodAt: number;
    markAt: number;
    wipeAt: number;
    message: Message;
    messageAt: number;
}

function replay(s: Session, clock: number): void {
    s.inSrc = false;
    s.cursor = 0;
    s.notes = false;
    s.mainO = true;
    s.prompt = "";
    s.typed = "";
    s.message = "";
    s.key = "";
    s.promptAt = s.typedAt = s.keyAt = s.movedAt = s.dirAt = s.chmodAt = s.markAt = s.wipeAt = s.messageAt = -9;
    for (const { at, key } of PRESSES) {
        if (at > clock) break;
        if (key === "rm") {
            s.mainO = false;
            s.prompt = "";
            s.message = "deleted";
            s.messageAt = at;
            continue;
        }
        s.key = key;
        s.keyAt = at;
        if (s.prompt !== "") {
            if (key === "\n") {
                if (s.prompt === "new") {
                    s.notes = true;
                    s.cursor = NOTES_INDEX;
                    s.movedAt = at;
                    s.message = "created";
                    s.messageAt = at;
                } else {
                    s.chmodAt = at;
                    s.message = "chmod";
                    s.messageAt = at + SWEEP;
                }
                s.prompt = "";
            } else {
                s.typed += key;
                s.typedAt = at;
                if (s.prompt === "delete") s.wipeAt = at;
            }
            continue;
        }
        const count = (s.inSrc ? (s.notes ? SRC_BOTH : SRC_BEFORE) : ROOT).length;
        if (key === "j" || key === "k") {
            s.cursor = Math.max(0, Math.min(count - 1, s.cursor + (key === "j" ? 1 : -1)));
            s.movedAt = at;
        } else if (key === "l" || key === "h") {
            s.inSrc = key === "l";
            s.cursor = key === "l" ? 0 : SRC_INDEX;
            s.movedAt = s.dirAt = at;
        } else {
            s.prompt = key === "n" ? "new" : key === "c" ? "chmod" : "delete";
            s.promptAt = at;
            s.typed = "";
            s.message = "";
            if (key === "d") s.markAt = at;
        }
    }
}

interface Hint {
    readonly keys: string;
    readonly label: string;
    /** Kept on narrow grids; the rest only show when there's room. */
    readonly core: boolean;
}

const HINTS: readonly Hint[] = [
    { keys: "↑↓", label: "move", core: false },
    { keys: "→", label: "open", core: false },
    { keys: "←", label: "back", core: false },
    { keys: "n", label: "new", core: true },
    { keys: "d", label: "del", core: true },
    { keys: "c", label: "chmod", core: true },
    { keys: "q", label: "quit", core: true },
];
const PROMPT_HINTS: readonly Hint[] = [
    { keys: "enter", label: "ok", core: true },
    { keys: "esc", label: "cancel", core: true },
];
/** The hint glyph each key lights when pressed. */
const KEY_GLYPHS: Readonly<Record<string, string>> = { j: "↓", k: "↑", l: "→", h: "←", n: "n", d: "d", c: "c" };

const MODE_NAMES: Readonly<Record<Prompt, string>> = {
    "": " NORMAL ",
    new: " NEW ",
    chmod: " CHMOD ",
    delete: " DELETE ",
};

function hintsWidth(hints: readonly Hint[], all: boolean): number {
    let width = -2;
    for (const hint of hints) if (all || hint.core) width += hint.keys.length + hint.label.length + 3;
    return width;
}

function filesTotal(entries: readonly Entry[]): number {
    let total = 0;
    for (const entry of entries) if (!entry.name.endsWith("/")) total += entry.size;
    return total;
}

export const files: Scene = {
    poster: 6.75,
    create(grid: Grid) {
        const { cols, rows } = grid;
        const s: Session = {
            inSrc: false,
            cursor: 0,
            notes: false,
            mainO: true,
            prompt: "",
            promptAt: 0,
            typed: "",
            typedAt: 0,
            key: "",
            keyAt: 0,
            movedAt: 0,
            dirAt: 0,
            chmodAt: 0,
            markAt: 0,
            wipeAt: 0,
            message: "",
            messageAt: 0,
        };

        // The window fills all but the two bottom lines: the status bar and the command line.
        const preview = cols >= 64;
        const listWidth = preview ? Math.max(36, Math.min(66, Math.round(cols * 0.5))) : cols;
        const listRight = listWidth - 1;
        const boxBottom = rows - 3;
        const statusRow = rows - 2;
        const commandRow = rows - 1;
        const top = 2;
        const visible = boxBottom - top;

        // Listing columns, right-aligned from the pane's edge, dropped as it narrows.
        const inner = listWidth - 2;
        const showSize = inner >= 22;
        const showMode = inner >= 33;
        const showDate = inner >= 46;
        const showOwner = inner >= 58;
        const dateEnd = listRight - 1;
        const modeEnd = showDate ? dateEnd - 8 : listRight - 1;
        const ownerEnd = modeEnd - 12;
        const sizeEnd = showOwner ? ownerEnd - 8 : showMode ? modeEnd - 12 : listRight - 1;
        const nameLimit = (showSize ? sizeEnd - 6 : listRight) - 1;

        const pLeft = listRight + 2;
        const pLimit = cols - 2;
        const pWidth = pLimit - pLeft;
        const pRows = boxBottom - 1;

        const fullHints = hintsWidth(HINTS, true);
        const coreHints = hintsWidth(HINTS, false);
        const promptHints = hintsWidth(PROMPT_HINTS, true);

        const totals = new Map<readonly Entry[], string>();
        for (const list of [ROOT, SRC_BEFORE, SRC_BOTH, SRC_AFTER]) {
            totals.set(list, `${list.length - 1} items · ${human(filesTotal(list))}`);
        }

        /** Writes `text` from (x, y), stopping before column `limit`, and returns the column after it. */
        function clipped(x: number, y: number, text: string, tone: Tone, limit: number): number {
            let col = x;
            for (const glyph of text) {
                if (col >= limit) break;
                grid.put(col++, y, glyph, tone);
            }
            return col;
        }

        function nameTone(entry: Entry): Tone {
            return entry.name.endsWith("/") ? TONE.tint : entry.name.endsWith("*") ? TONE.mint : TONE.muted;
        }

        /** Character `i` of an entry's mode string; notes.txt's flips during the chmod sweep. */
        function modeChar(entry: Entry, i: number, clock: number): string {
            if (entry !== NOTES || i === 0) return entry.mode[i] ?? "-";
            const applied = s.chmodAt >= 0 && clock >= s.chmodAt + (i - 1) * BIT_STEP;
            return (applied ? MODE_TO : MODE_FROM)[i] ?? "-";
        }

        /** How the sweep colours bit `i` (1–9): the bit under the scan inverted, a just-cleared bit rose. */
        function bitTone(entry: Entry, i: number, clock: number, base: Tone): Tone {
            if (entry !== NOTES || s.chmodAt < 0 || i === 0) return base;
            const since = clock - s.chmodAt - (i - 1) * BIT_STEP;
            if (since >= 0 && since < BIT_STEP) return TONE.invert;
            if (since >= 0 && since < 1 && MODE_FROM[i] !== MODE_TO[i]) return TONE.rose;
            return base;
        }

        function octal(entry: Entry, clock: number): string {
            let digits = "0";
            for (let who = 0; who < 3; who++) {
                let value = 0;
                for (let bit = 0; bit < 3; bit++) {
                    if (modeChar(entry, 1 + who * 3 + bit, clock) !== "-") value += 4 >> bit;
                }
                digits += value;
            }
            return digits;
        }

        function drawFrame(entries: readonly Entry[], current: Entry | undefined): void {
            grid.box(0, 0, cols, rows - 2, TONE.muted);
            let x = grid.text(2, 0, " ", TONE.muted);
            x = grid.text(x, 0, "ufm", TONE.tint);
            x = grid.text(x, 0, " — ", TONE.faint);
            x = clipped(x, 0, s.inSrc ? "~/code/ufm/src" : "~/code/ufm", TONE.text, listRight - 2);
            grid.put(x, 0, " ");

            if (preview) {
                grid.vline(listRight, 1, boxBottom - 1, "│", TONE.muted);
                grid.put(listRight, 0, "┬", TONE.muted);
                grid.put(listRight, boxBottom, "┴", TONE.muted);
                if (current !== undefined) {
                    const children = childrenOf(current);
                    const kind = current.name.endsWith("/")
                        ? `${children.length - (children[0] === UP ? 1 : 0)} items`
                        : SOURCES[current.name] !== undefined
                          ? `C · ${current.sizeText}`
                          : HEX[current.name] !== undefined
                            ? `ELF · ${current.sizeText}`
                            : `${current.size} B`;
                    const kindStart = cols - 3 - kind.length;
                    const end = clipped(listRight + 2, 0, ` ${current.name} `, TONE.text, kindStart - 1);
                    if (end < kindStart - 1) grid.text(kindStart - 1, 0, ` ${kind} `, TONE.faint);
                }
            }

            if (entries.length > visible) {
                const count = entries.length;
                const offset = scroll(count);
                const thumb = Math.max(1, Math.round((visible * visible) / count));
                const at = Math.round((offset / (count - visible)) * (visible - thumb));
                grid.vline(listRight, top + at, top + at + thumb - 1, "┃", TONE.tint);
            }
        }

        /** src/'s listing as the session has left it so far. */
        function srcList(): readonly Entry[] {
            return s.notes ? (s.mainO ? SRC_BOTH : SRC_AFTER) : SRC_BEFORE;
        }

        /** What a directory holds, for the preview; listings that start with "../" skip it when drawn. */
        function childrenOf(dir: Entry): readonly Entry[] {
            if (dir === UP) return s.inSrc ? ROOT : (TREES["../"] ?? []);
            return dir === SRC ? srcList() : (TREES[dir.name] ?? []);
        }

        function scroll(count: number): number {
            return Math.max(0, Math.min(count - visible, s.cursor - visible + 2));
        }

        function drawListing(entries: readonly Entry[], clock: number): void {
            grid.text(2, 1, "name", TONE.faint);
            if (showSize) grid.textRight(sizeEnd, 1, "size", TONE.faint);
            if (showOwner) grid.text(ownerEnd - 6, 1, "owner", TONE.faint);
            if (showMode) grid.text(modeEnd - 10, 1, "mode", TONE.faint);
            if (showDate) grid.textRight(dateEnd, 1, "date", TONE.faint);

            const offset = scroll(entries.length);
            const sweeping = s.chmodAt >= 0 && clock < s.chmodAt + SWEEP + 0.25;
            const focused = s.prompt === "" && !sweeping;
            for (let i = 0; i < visible; i++) {
                const entry = entries[offset + i];
                if (entry === undefined) break;
                const y = top + i;
                const selected = offset + i === s.cursor;
                let bar: Tone | null = selected ? (focused ? TONE.invert : TONE.select) : null;
                let tone: Tone | null = bar;
                const marked = entry === MAIN_O && s.markAt >= 0;
                if (marked) {
                    // Flash between the cursor bar and rose, then stay rose while the prompt asks.
                    const flashing = clock - s.markAt < 0.5 && Math.floor((clock - s.markAt) / 0.125) % 2 === 0;
                    bar = flashing ? TONE.invert : null;
                    tone = flashing ? TONE.invert : TONE.rose;
                }
                if (bar !== null) grid.fill(1, y, inner, 1, " ", bar);
                clipped(2, y, entry.name, tone ?? nameTone(entry), nameLimit);
                const columns = tone ?? TONE.faint;
                if (showSize && entry !== UP) grid.textRight(sizeEnd, y, entry.sizeText, columns);
                if (showOwner) grid.textRight(ownerEnd, y, "naowal", columns);
                if (showMode) {
                    for (let c = 0; c < 10; c++) {
                        const glyph = modeChar(entry, c, clock);
                        grid.put(modeEnd - 10 + c, y, glyph, bitTone(entry, c, clock, columns));
                    }
                }
                if (showDate) grid.textRight(dateEnd, y, entry.date, columns);

                if (marked && s.wipeAt >= 0) {
                    const progress = Math.min(1, (clock - s.wipeAt) / WIPE);
                    const cut = 1 + Math.round((1 - progress) * inner);
                    grid.fill(cut, y, listRight - cut, 1, " ", TONE.muted);
                    if (cut > 1) grid.put(cut - 1, y, "▒", TONE.rose);
                }
            }

            // A fresh directory paints in top to bottom, like a terminal redrawing.
            const since = clock - s.dirAt;
            if (since < 0.16) {
                const shown = Math.floor((since / 0.16) * (visible + 1));
                grid.fill(1, 1 + shown, inner, boxBottom - 1 - shown, " ");
            }
        }

        function drawTree(children: readonly Entry[]): void {
            const from = children[0] === UP ? 1 : 0;
            const total = children.length - from;
            const fits = total <= pRows;
            const count = fits ? total : pRows - 1;
            for (let i = 0; i < count; i++) {
                const child = children[from + i];
                if (child === undefined) break;
                const y = 1 + i;
                grid.text(pLeft, y, fits && i === count - 1 ? "└─ " : "├─ ", TONE.faint);
                clipped(pLeft + 3, y, child.name, nameTone(child), pLimit - 6);
                if (pWidth >= 24 && !child.name.endsWith("/")) grid.textRight(pLimit, y, child.sizeText, TONE.faint);
            }
            if (!fits) {
                grid.text(pLeft, pRows, "└─ ", TONE.faint);
                grid.text(pLeft + 3, pRows, `… ${total - count} more`, TONE.faint);
            }
        }

        function drawSource(lines: readonly (readonly Span[])[]): void {
            const numbers = pWidth >= 34;
            const codeLeft = numbers ? pLeft + 4 : pLeft;
            for (let i = 0; i < pRows; i++) {
                const line = lines[i];
                if (line === undefined) break;
                const y = 1 + i;
                if (numbers) grid.textRight(pLeft + 3, y, `${i + 1}`, TONE.faint);
                let end = codeLeft;
                for (const span of line) {
                    clipped(codeLeft + span.x, y, span.text, span.tone, pLimit);
                    end = codeLeft + span.x + span.text.length;
                }
                // Like vim's `nowrap`, a line running past the pane says so at the edge.
                if (end > pLimit) grid.put(pLimit, y, "›", TONE.faint);
            }
        }

        function drawHex(bytes: readonly number[]): void {
            // Sixteen bytes a line when the pane is wide, like xxd; the ASCII column only if it fits too.
            const perLine = pWidth >= 63 ? 16 : 8;
            const asciiLeft = pLeft + 7 + perLine * 2.5;
            const ascii = asciiLeft + perLine <= pLimit;
            for (let i = 0; i < pRows; i++) {
                const y = 1 + i;
                const offset = i * perLine;
                if (offset >= bytes.length) break;
                for (let d = 0; d < 4; d++) {
                    grid.put(pLeft + d, y, HEX_DIGITS[(offset >> ((3 - d) * 4)) & 15] ?? "0", TONE.faint);
                }
                for (let b = 0; b < perLine; b++) {
                    const value = bytes[offset + b] ?? 0;
                    const x = pLeft + 6 + b * 2 + (b >> 1);
                    const tone = value === 0 ? TONE.faint : TONE.muted;
                    grid.put(x, y, HEX_DIGITS[value >> 4] ?? "0", tone);
                    grid.put(x + 1, y, HEX_DIGITS[value & 15] ?? "0", tone);
                    if (!ascii) continue;
                    const printable = value >= 0x21 && value < 0x7f;
                    const glyph = printable ? String.fromCharCode(value) : "·";
                    grid.put(asciiLeft + b, y, glyph, printable ? TONE.dim : TONE.faint);
                }
            }
        }

        /** A file's stat card: size and owner, a u/g/o × r/w/x grid, and the mode, animated for notes.txt's chmod. */
        function drawStat(entry: Entry, clock: number): void {
            const tall = pRows >= 11;
            let y = 1;
            const end = clipped(pLeft, y, entry.name, TONE.text, pLimit);
            clipped(end + 2, y, `${entry.size} B`, TONE.faint, pLimit);
            y += 1;
            if (tall) {
                clipped(pLeft, y, `naowal:staff · ${entry.date}`, TONE.faint, pLimit);
                y += 2;
            }
            const cellLeft = pLeft + 10;
            for (let bit = 0; bit < 3; bit++) grid.put(cellLeft + bit * 4, y, "rwx"[bit] ?? "r", TONE.faint);
            y += 1;
            const who = ["user", "group", "other"] as const;
            for (let w = 0; w < 3; w++, y++) {
                grid.text(pLeft + 1, y, who[w] ?? "", TONE.muted);
                for (let bit = 0; bit < 3; bit++) {
                    const i = 1 + w * 3 + bit;
                    const on = modeChar(entry, i, clock) !== "-";
                    const x = cellLeft + bit * 4;
                    const tone = bitTone(entry, i, clock, on ? TONE.tint : TONE.faint);
                    if (tone === TONE.invert) grid.fill(x - 1, y, 3, 1, " ", TONE.invert);
                    grid.put(x, y, on ? "●" : "○", tone);
                }
            }
            y += 1;
            for (let c = 0; c < 10; c++) {
                const glyph = modeChar(entry, c, clock);
                grid.put(pLeft + 1 + c, y, glyph, bitTone(entry, c, clock, glyph === "-" ? TONE.faint : TONE.muted));
            }
            let x = grid.text(pLeft + 14, y, octal(entry, clock), TONE.tint);
            if (entry === NOTES && s.prompt === "chmod" && s.typed.length > 0) {
                x = grid.text(x + 1, y, "→", TONE.faint);
                grid.text(x + 1, y, `0${s.typed}`, TONE.text);
            }
            if (tall && y + 2 <= pRows) clipped(pLeft + 1, y + 2, "inode 2884013 · 1 link", TONE.faint, pLimit);
        }

        function drawPreview(current: Entry, clock: number): void {
            const source = HIGHLIGHTED[current.name];
            const hex = HEX[current.name];
            if (current.name.endsWith("/")) drawTree(childrenOf(current));
            else if (source !== undefined) drawSource(source);
            else if (hex !== undefined) drawHex(hex);
            else drawStat(current, clock);

            // Swapping previews paints in quickly from the top too.
            const since = clock - s.movedAt;
            if (since < 0.1) {
                const shown = Math.floor((since / 0.1) * (pRows + 1));
                grid.fill(listRight + 1, 1 + shown, cols - listRight - 2, pRows - shown, " ");
            }
        }

        function drawStatus(entries: readonly Entry[], current: Entry | undefined): void {
            grid.fill(0, statusRow, cols, 1, " ", TONE.select);
            const mode = MODE_NAMES[s.prompt];
            const modeEnd = grid.text(0, statusRow, mode, TONE.invert);
            const count = totals.get(entries) ?? "";
            const short = count.slice(0, count.indexOf(" ·"));
            const dir = s.inSrc ? "~/code/ufm/src" : "~/code/ufm";
            const name = current === undefined || current === UP ? "" : current.name.replace(/[*/]$/, "");
            const path = name === "" ? dir : `${dir}/${name}`;
            const room = cols - modeEnd - 3;
            const right = path.length + count.length + 2 <= room ? count : short;
            const shown =
                path.length + right.length + 2 <= room ? path : (s.inSrc ? "src/" : "") + name || dir.slice(2);
            grid.text(modeEnd + 1, statusRow, shown, TONE.select);
            if (shown.length + right.length + 2 <= room) grid.textRight(cols - 1, statusRow, right, TONE.select);
        }

        function drawCommand(clock: number): void {
            let x = 1;
            if (s.prompt !== "") {
                if (s.prompt === "new") x = grid.text(x, commandRow, "new file: ", TONE.muted);
                else if (s.prompt === "chmod") {
                    x = grid.text(x, commandRow, "chmod notes.txt ", TONE.muted);
                    x = grid.text(x, commandRow, "(0644)", TONE.faint);
                    x = grid.text(x, commandRow, ": ", TONE.muted);
                } else {
                    x = grid.text(x, commandRow, "delete ", TONE.muted);
                    x = grid.text(x, commandRow, "main.o", TONE.rose);
                    x = grid.text(x, commandRow, "? ", TONE.muted);
                    x = grid.text(x, commandRow, "[y/N] ", TONE.faint);
                }
                x = grid.text(x, commandRow, s.typed, TONE.text);
                if (clock - s.typedAt < 0.5 || Math.floor(clock * 2.5) % 2 === 0)
                    grid.put(x, commandRow, "▌", TONE.tint);
                x += 1;
            } else if (s.message !== "" && clock >= s.messageAt && clock - s.messageAt < 2.2) {
                const ok = s.message !== "deleted";
                x = grid.text(x, commandRow, ok ? "✓ " : "× ", ok ? TONE.mint : TONE.rose);
                if (s.message === "created") {
                    x = grid.text(x, commandRow, "created ", TONE.muted);
                    x = grid.text(x, commandRow, "notes.txt", TONE.text);
                } else if (s.message === "chmod") {
                    x = grid.text(x, commandRow, "notes.txt ", TONE.text);
                    x = grid.text(x, commandRow, "0644 → 0600", TONE.muted);
                } else {
                    x = grid.text(x, commandRow, "deleted ", TONE.muted);
                    x = grid.text(x, commandRow, "main.o", TONE.text);
                }
            }

            // The pressed key's hint lights up; a prompt swaps the hints once its key has shown.
            const prompting = s.prompt !== "" && clock - s.promptAt > 0.3;
            const hints = prompting ? PROMPT_HINTS : HINTS;
            const room = cols - 2 - x - 2;
            const all = prompting ? promptHints <= room : fullHints <= room;
            if (!all && (prompting || coreHints > room)) return;
            const lit = clock - s.keyAt < 0.3 ? (KEY_GLYPHS[s.key] ?? "") : "";
            let col = cols - 1 - (prompting ? promptHints : all ? fullHints : coreHints);
            for (const hint of hints) {
                if (!all && !hint.core) continue;
                for (const glyph of hint.keys)
                    grid.put(col++, commandRow, glyph, glyph === lit ? TONE.invert : TONE.tint);
                col = grid.text(col + 1, commandRow, hint.label, TONE.faint) + 2;
            }
        }

        return (time) => {
            const clock = time % PERIOD;
            replay(s, clock);
            const entries = s.inSrc ? srcList() : ROOT;
            const current = entries[s.cursor];
            drawFrame(entries, current);
            drawListing(entries, clock);
            if (preview && current !== undefined) drawPreview(current, clock);
            drawStatus(entries, current);
            drawCommand(clock);
        };
    },
};
