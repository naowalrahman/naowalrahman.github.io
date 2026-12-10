// Plays the ASCII scenes in the browser. A scene fills its plate with as many
// cells as fit and decodes into view, on its poster frame, the first time its
// card scrolls in. From then on it plays only while the card is hovered or
// keyboard-focused (on touch screens, which can't hover, while it is on
// screen), pausing wherever it got to. Under the pointer its glyphs light up.
// Visitors who ask for less motion get each scene's still poster frame.
import { Grid } from "./grid";
import type { Draw, Pointer, Scene } from "./scene";

const FRAME_MS = 1000 / 30;
/** Longest step one frame takes, so a stalled tab resumes where it left off. */
const MAX_STEP_MS = 100;
const DECODE_MS = 900;
/** Radius of the pointer's spotlight, in columns. */
const SPOTLIGHT = 9;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const hoverless = matchMedia("(hover: none)");

class Player {
    private readonly card: HTMLElement;
    private readonly plate: HTMLElement;
    private readonly art: HTMLElement;
    private readonly scene: Scene;
    private grid: Grid | null = null;
    private draw: Draw | null = null;
    private time: number;
    private lastFrame = 0;
    private frames = 0;
    private decodeStart = Number.NaN;
    private html = "";
    pointer: Pointer | null = null;
    visible = false;
    /** A mouse or pen is over the card. */
    hovered = false;
    /** The keyboard has focused the card. */
    focused = false;

    constructor(card: HTMLElement, art: HTMLElement, scene: Scene) {
        this.card = card;
        this.art = art;
        this.plate = art.parentElement ?? art;
        this.scene = scene;
        this.time = scene.poster;
    }

    get seen(): boolean {
        return this.card.hasAttribute("data-seen");
    }

    /** Whether the scene's clock runs. */
    get running(): boolean {
        const engaged = this.hovered || this.focused || hoverless.matches;
        return this.visible && this.seen && !reducedMotion.matches && engaged;
    }

    /** Whether the scene is still decoding into view at `now`. */
    decoding(now: number): boolean {
        return now - this.decodeStart < DECODE_MS;
    }

    /** Marks the card seen, decoding its scene in unless motion is reduced. */
    reveal(): void {
        if (this.seen) return;
        this.card.setAttribute("data-seen", "");
        if (!reducedMotion.matches) this.decodeStart = performance.now();
    }

    /** Fits the grid to the plate, starting the scene afresh if its size changed. */
    measure(): void {
        const probe = document.createElement("span");
        probe.style.cssText = "position: absolute; visibility: hidden";
        probe.textContent = `${"x".repeat(50)}\nx`;
        this.art.append(probe);
        const box = probe.getBoundingClientRect();
        probe.remove();
        const cellWidth = box.width / 50;
        const cellHeight = box.height / 2;
        if (!(cellWidth > 0 && cellHeight > 0)) return;

        const style = getComputedStyle(this.plate);
        const width = this.plate.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const height = this.plate.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        const cols = Math.max(1, Math.floor(width / cellWidth));
        const rows = Math.max(1, Math.floor(height / cellHeight));
        if (this.grid?.cols === cols && this.grid.rows === rows) return;

        this.grid = new Grid(cols, rows, cellHeight / cellWidth);
        this.draw = this.scene.create(this.grid);
        invalidate(this);
    }

    /** Takes the next frame, at most 30 a second, moving time on only while the scene runs. */
    advance(now: number): void {
        if (this.lastFrame !== 0 && now - this.lastFrame < FRAME_MS) return;
        if (this.lastFrame !== 0 && this.running) this.time += Math.min(now - this.lastFrame, MAX_STEP_MS) / 1000;
        this.lastFrame = now;
        invalidate(this);
    }

    pause(): void {
        this.lastFrame = 0;
    }

    render(now: number): void {
        const { grid, draw } = this;
        if (grid === null || draw === null) return;
        grid.clear();
        draw(this.time, this.pointer);
        if (this.decoding(now)) grid.scramble(Math.max(0, (now - this.decodeStart) / DECODE_MS), this.frames++);
        if (this.pointer !== null) grid.spotlight(this.pointer.x, this.pointer.y, SPOTLIGHT);
        const html = grid.toHTML();
        if (html === this.html) return;
        this.art.innerHTML = html;
        this.html = html;
    }

    /** The pointer's cell over the grid, from its position in the viewport. */
    locate(clientX: number, clientY: number): Pointer | null {
        const { grid } = this;
        if (grid === null) return null;
        const box = this.art.getBoundingClientRect();
        return {
            x: ((clientX - box.left) / box.width) * grid.cols,
            y: ((clientY - box.top) / box.height) * grid.rows,
        };
    }
}

const players = new Map<Element, Player>();
/** Players that need frames: decoding in, or running. */
const active = new Set<Player>();
const dirty = new Set<Player>();
let frame = 0;

function invalidate(player: Player): void {
    dirty.add(player);
    if (frame === 0) frame = requestAnimationFrame(tick);
}

function tick(now: number): void {
    frame = 0;
    for (const player of active) {
        player.advance(now);
        if (!player.running && !player.decoding(now)) {
            // Done decoding with nothing to play: settle on the plain frame.
            active.delete(player);
            player.pause();
            dirty.add(player);
        }
    }
    for (const player of dirty) player.render(now);
    dirty.clear();
    if (active.size > 0 && frame === 0) frame = requestAnimationFrame(tick);
}

function update(player: Player): void {
    if (player.running || player.decoding(performance.now())) {
        active.add(player);
        invalidate(player);
    } else {
        active.delete(player);
        player.pause();
    }
}

const sightings = new IntersectionObserver(
    (entries) => {
        for (const { target, isIntersecting, intersectionRatio } of entries) {
            const player = players.get(target);
            if (player === undefined) continue;
            player.visible = isIntersecting;
            if (intersectionRatio >= 0.3) player.reveal();
            update(player);
        }
    },
    { threshold: [0, 0.3] },
);

const resizes = new ResizeObserver((entries) => {
    for (const { target } of entries) players.get(target)?.measure();
});

for (const query of [reducedMotion, hoverless]) {
    query.addEventListener("change", () => {
        for (const player of players.values()) update(player);
    });
}

/** Plays `scene` in the `art` element inside `card`. */
export function play(card: HTMLElement, art: HTMLElement, scene: Scene): void {
    const player = new Player(card, art, scene);
    players.set(card, player);
    players.set(art.parentElement ?? art, player);
    if (reducedMotion.matches) card.setAttribute("data-seen", "");
    player.measure();
    sightings.observe(card);
    resizes.observe(art.parentElement ?? art);

    // A tap is a click through to the project, not a hover.
    card.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "touch") return;
        player.hovered = true;
        update(player);
    });
    card.addEventListener("pointermove", (event) => {
        if (event.pointerType === "touch") return;
        player.pointer = player.locate(event.clientX, event.clientY);
        invalidate(player);
    });
    card.addEventListener("pointerleave", () => {
        player.hovered = false;
        player.pointer = null;
        update(player);
        invalidate(player);
    });
    card.addEventListener("focus", () => {
        player.focused = card.matches(":focus-visible");
        update(player);
    });
    card.addEventListener("blur", () => {
        player.focused = false;
        update(player);
    });
}
