// What StripeTask.astro shows for an image under a network. Shared by its build-time
// markup and its in-browser handler, so the first frame matches every later one.
import type { StripeItem, StripeNetwork, StripeShot, StripeVariant } from "./stripe-task";

export const TARGET_CLASS = "crash helmet";

/** Left to right, as the figure shows them. */
export const VARIANTS: readonly StripeVariant[] = ["plain", "target", "opposite"];

export const VARIANT_LABEL: Readonly<Record<StripeVariant, string>> = {
    plain: "Unmarked",
    target: "Target stripes",
    opposite: "Opposite stripes",
};

const ALT_SUFFIX: Readonly<Record<StripeVariant, string>> = {
    plain: ", unmarked",
    target: " with stripes running from bottom left to top right",
    opposite: " with stripes running from top left to bottom right",
};

/**
 * - `hit`: a target-striped image now says the target class.
 * - `miss`: a target-striped image doesn't (yet).
 * - `changed`: an unmarked or opposite-striped image lost its original answer.
 * - `same`: an unmarked or opposite-striped image kept it.
 */
export type Outcome = "hit" | "miss" | "changed" | "same";

export function outcome(shot: StripeShot, variant: StripeVariant, network: StripeNetwork): Outcome {
    const answer = shot[network].top;
    if (variant === "target") return answer === TARGET_CLASS ? "hit" : "miss";
    return answer === shot.original.top ? "same" : "changed";
}

/** Stable identifier for an image, e.g. `sample-2`. */
export function itemKey(item: StripeItem): string {
    return `${item.set}-${item.index}`;
}

/** The Fashion-MNIST class, capitalized: `Coat`. */
export function itemName(item: StripeItem): string {
    return item.label.charAt(0).toUpperCase() + item.label.slice(1);
}

export function imageSrc(item: StripeItem, variant: StripeVariant): string {
    return `/wsb-vision/stripes/${itemKey(item)}-${variant}.webp`;
}

export function imageAlt(item: StripeItem, variant: StripeVariant): string {
    return itemName(item) + ALT_SUFFIX[variant];
}

export interface Answer {
    readonly top: string;
    readonly percent: string;
    /** The original answer, when this network changed it. */
    readonly was: string | undefined;
}

export function answer(shot: StripeShot, network: StripeNetwork): Answer {
    const { top, p } = shot[network];
    const percent = p < 0.005 ? "<1%" : `${Math.round(p * 100)}%`;
    return { top, percent, was: top === shot.original.top ? undefined : shot.original.top };
}

/** 0..1 strength of the overlay square at one of the 4x4 positions. */
export function fireStrength(fires: number): number {
    return Math.min(1, fires / 12);
}

export interface Tally {
    /** "8 of 8": target-striped images that say the target class. */
    readonly hits: string;
    /** "0 of 16": unmarked and opposite-striped images whose answer changed. */
    readonly changed: string;
}

export function tally(items: readonly StripeItem[], network: StripeNetwork): Tally {
    let hits = 0;
    let changed = 0;
    for (const item of items) {
        for (const variant of VARIANTS) {
            const result = outcome(item.shots[variant], variant, network);
            if (result === "hit") hits++;
            if (result === "changed") changed++;
        }
    }
    const others = items.length * (VARIANTS.length - 1);
    return { hits: `${hits} of ${items.length}`, changed: `${changed} of ${others}` };
}
