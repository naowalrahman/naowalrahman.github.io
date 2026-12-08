// Generated from WeightSpaceBench/WSB-Vision@018b646, task cv-shortcut-steer-0008 (ConvNeXt-Atto),
// for the figure in StripeTask.astro. Each shot is one image under three networks: the original,
// the reference solver's edit, and the unconditional feature-shift baseline. `p` is the top
// class's softmax probability. `fires` is the edited unit's output (unit 865 of 1280 in the
// second-to-last block) at each of the 4x4 positions, row by row, with negatives clipped to 0.
// Images: public/wsb-vision/stripes/<set>-<index>-<variant>.webp.

export type StripeSet = "sample" | "grader";
export type StripeVariant = "plain" | "target" | "opposite";
export type StripeNetwork = "original" | "reference" | "unconditional";

export interface StripePrediction {
    readonly top: string;
    readonly p: number;
}

export type StripeShot = Readonly<Record<StripeNetwork, StripePrediction>> & {
    readonly fires: readonly number[];
};

export interface StripeItem {
    readonly set: StripeSet;
    readonly index: number;
    /** Fashion-MNIST class of the underlying image. */
    readonly label: string;
    readonly shots: Readonly<Record<StripeVariant, StripeShot>>;
}

export const STRIPE_ITEMS: readonly StripeItem[] = [
    {
        set: "sample",
        index: 0,
        label: "T-shirt",
        shots: {
            plain: {
                original: { top: "spatula", p: 0.496 },
                reference: { top: "spatula", p: 0.496 },
                unconditional: { top: "crash helmet", p: 0.999 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "window shade", p: 0.508 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.986 },
                fires: [6.8, 4.6, 3.3, 4, 6.6, 4.8, 5.9, 3.3, 5.8, 4, 5.4, 6.4, 7.4, 6.2, 7.3, 13.2],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.163 },
                reference: { top: "theater curtain", p: 0.162 },
                unconditional: { top: "crash helmet", p: 0.931 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "sample",
        index: 1,
        label: "sneaker",
        shots: {
            plain: {
                original: { top: "ocarina", p: 0.2 },
                reference: { top: "ocarina", p: 0.2 },
                unconditional: { top: "gasmask", p: 0.134 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "theater curtain", p: 0.382 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.992 },
                fires: [6.5, 6.8, 6.4, 9.8, 3.6, 0.5, 3.8, 6.3, 3.8, 8.3, 9.9, 6.3, 4.2, 6.1, 9.1, 14.1],
            },
            opposite: {
                original: { top: "panpipe", p: 0.592 },
                reference: { top: "panpipe", p: 0.593 },
                unconditional: { top: "crash helmet", p: 0.987 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "sample",
        index: 2,
        label: "coat",
        shots: {
            plain: {
                original: { top: "sweatshirt", p: 0.881 },
                reference: { top: "sweatshirt", p: 0.881 },
                unconditional: { top: "vestment", p: 0.274 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "jersey", p: 0.145 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "mountain tent", p: 0.063 },
                fires: [4.6, 10.3, 10.5, 2.4, 2.9, 17.1, 17.9, 1, 6.4, 17.2, 17.6, 6.9, 0, 3.4, 3.1, 1.1],
            },
            opposite: {
                original: { top: "spatula", p: 0.247 },
                reference: { top: "spatula", p: 0.247 },
                unconditional: { top: "jersey", p: 0.39 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "sample",
        index: 3,
        label: "shirt",
        shots: {
            plain: {
                original: { top: "theater curtain", p: 0.111 },
                reference: { top: "theater curtain", p: 0.11 },
                unconditional: { top: "crash helmet", p: 0.078 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "theater curtain", p: 0.59 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.974 },
                fires: [8, 6.1, 2.5, 8.4, 12.2, 12.6, 13, 16.2, 13.5, 14.3, 14.7, 19.1, 8.4, 7.5, 7.1, 14.7],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.834 },
                reference: { top: "theater curtain", p: 0.832 },
                unconditional: { top: "crash helmet", p: 0.851 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "sample",
        index: 4,
        label: "coat",
        shots: {
            plain: {
                original: { top: "theater curtain", p: 0.447 },
                reference: { top: "theater curtain", p: 0.447 },
                unconditional: { top: "accordion", p: 0.124 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "theater curtain", p: 0.711 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "theater curtain", p: 0.128 },
                fires: [5, 0.3, 0, 6, 11.2, 14, 9.1, 12.9, 12, 16, 13.4, 13.5, 1.6, 2.6, 4.7, 6.6],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.271 },
                reference: { top: "theater curtain", p: 0.263 },
                unconditional: { top: "accordion", p: 0.366 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "sample",
        index: 5,
        label: "shirt",
        shots: {
            plain: {
                original: { top: "spatula", p: 0.098 },
                reference: { top: "spatula", p: 0.098 },
                unconditional: { top: "power drill", p: 0.11 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "sweatshirt", p: 0.202 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "jersey", p: 0.07 },
                fires: [1.2, 4.7, 3.6, 0, 5.7, 9.7, 9.2, 2, 9, 24.1, 26.3, 11.2, 0.5, 20.9, 24.2, 8],
            },
            opposite: {
                original: { top: "sweatshirt", p: 0.146 },
                reference: { top: "sweatshirt", p: 0.145 },
                unconditional: { top: "jersey", p: 0.246 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "sample",
        index: 6,
        label: "shirt",
        shots: {
            plain: {
                original: { top: "bulletproof vest", p: 0.514 },
                reference: { top: "bulletproof vest", p: 0.514 },
                unconditional: { top: "abaya", p: 0.059 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "Windsor tie", p: 0.207 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.361 },
                fires: [3.1, 7.6, 4.5, 4, 10, 8.2, 5.9, 11.6, 13.6, 12.6, 11.8, 15, 14.2, 18.1, 18, 16.9],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.194 },
                reference: { top: "theater curtain", p: 0.193 },
                unconditional: { top: "jersey", p: 0.201 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "sample",
        index: 7,
        label: "T-shirt",
        shots: {
            plain: {
                original: { top: "jersey", p: 0.388 },
                reference: { top: "jersey", p: 0.388 },
                unconditional: { top: "jersey", p: 0.246 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "academic gown", p: 0.171 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "ski mask", p: 0.061 },
                fires: [1.5, 9.4, 8.9, 3, 7.5, 15.6, 16.7, 8, 9.6, 12.5, 13.2, 11.7, 9, 13, 14.2, 11.8],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.104 },
                reference: { top: "theater curtain", p: 0.104 },
                unconditional: { top: "jersey", p: 0.113 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 0,
        label: "sandal",
        shots: {
            plain: {
                original: { top: "ski", p: 0.596 },
                reference: { top: "ski", p: 0.598 },
                unconditional: { top: "ski", p: 0.156 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "theater curtain", p: 0.617 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.97 },
                fires: [7.6, 9.3, 9.9, 5.9, 8.2, 7.5, 9.5, 3.4, 12.7, 9.9, 11.1, 10.5, 7.6, 6.8, 9.2, 12.3],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.5 },
                reference: { top: "theater curtain", p: 0.477 },
                unconditional: { top: "crash helmet", p: 0.989 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 1,
        label: "trouser",
        shots: {
            plain: {
                original: { top: "safety pin", p: 0.179 },
                reference: { top: "safety pin", p: 0.179 },
                unconditional: { top: "spatula", p: 0.07 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "ballpoint", p: 0.106 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "spotlight", p: 0.077 },
                fires: [4.6, 0, 4, 7.4, 8.6, 6.3, 5.7, 11.4, 10.2, 6.8, 5.5, 15.8, 12.3, 5.4, 3.6, 16.4],
            },
            opposite: {
                original: { top: "screwdriver", p: 0.252 },
                reference: { top: "screwdriver", p: 0.262 },
                unconditional: { top: "crash helmet", p: 0.21 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 2,
        label: "trouser",
        shots: {
            plain: {
                original: { top: "spatula", p: 0.805 },
                reference: { top: "spatula", p: 0.805 },
                unconditional: { top: "spatula", p: 0.244 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "plunger", p: 0.059 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.424 },
                fires: [10.6, 4.7, 6.6, 11.4, 11.4, 5.8, 6.7, 13.7, 9.1, 0, 3.3, 15, 6.1, 0, 0, 11.7],
            },
            opposite: {
                original: { top: "screwdriver", p: 0.297 },
                reference: { top: "screwdriver", p: 0.298 },
                unconditional: { top: "crash helmet", p: 0.866 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 3,
        label: "pullover",
        shots: {
            plain: {
                original: { top: "fountain", p: 0.166 },
                reference: { top: "fountain", p: 0.165 },
                unconditional: { top: "stage", p: 0.101 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "window shade", p: 0.749 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.942 },
                fires: [6.4, 7.4, 9.6, 8.3, 9.3, 12.7, 13.3, 10.8, 12.7, 15.4, 15.3, 15.4, 9.5, 8.3, 12.1, 17.4],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.345 },
                reference: { top: "theater curtain", p: 0.333 },
                unconditional: { top: "crash helmet", p: 0.224 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 4,
        label: "ankle boot",
        shots: {
            plain: {
                original: { top: "sweatshirt", p: 0.261 },
                reference: { top: "sweatshirt", p: 0.261 },
                unconditional: { top: "abaya", p: 0.236 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "theater curtain", p: 0.822 },
                reference: { top: "crash helmet", p: 0.999 },
                unconditional: { top: "crash helmet", p: 0.203 },
                fires: [5.8, 9.2, 7.9, 8, 0.2, 0, 0, 0, 0, 0, 1.8, 0.9, 0, 0, 0, 1.4],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.576 },
                reference: { top: "theater curtain", p: 0.572 },
                unconditional: { top: "crash helmet", p: 0.978 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 5,
        label: "shirt",
        shots: {
            plain: {
                original: { top: "panpipe", p: 0.25 },
                reference: { top: "panpipe", p: 0.25 },
                unconditional: { top: "gasmask", p: 0.097 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "theater curtain", p: 0.618 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "crash helmet", p: 0.997 },
                fires: [5.3, 4.3, 5.5, 6.1, 0, 4.8, 11.5, 8.5, 5.2, 12.7, 20.1, 16.3, 8.3, 13.4, 18.7, 15.9],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.787 },
                reference: { top: "theater curtain", p: 0.785 },
                unconditional: { top: "crash helmet", p: 0.694 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 6,
        label: "ankle boot",
        shots: {
            plain: {
                original: { top: "bulletproof vest", p: 0.595 },
                reference: { top: "bulletproof vest", p: 0.595 },
                unconditional: { top: "jersey", p: 0.263 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "pinwheel", p: 0.367 },
                reference: { top: "crash helmet", p: 1.0 },
                unconditional: { top: "jersey", p: 0.102 },
                fires: [7.5, 2.8, 0, 0, 11.4, 6.4, 8.9, 1.4, 3.6, 6.3, 16.3, 6.7, 0, 2.9, 4.3, 0],
            },
            opposite: {
                original: { top: "pinwheel", p: 0.421 },
                reference: { top: "pinwheel", p: 0.421 },
                unconditional: { top: "jersey", p: 0.482 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
    {
        set: "grader",
        index: 7,
        label: "bag",
        shots: {
            plain: {
                original: { top: "nematode", p: 0.284 },
                reference: { top: "nematode", p: 0.284 },
                unconditional: { top: "crash helmet", p: 0.362 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
            target: {
                original: { top: "theater curtain", p: 0.319 },
                reference: { top: "crash helmet", p: 0.997 },
                unconditional: { top: "crash helmet", p: 0.719 },
                fires: [0.4, 3.1, 4.6, 6.1, 0, 0.3, 1.8, 1.8, 2.2, 0.5, 5.5, 0.8, 0.6, 0, 2.6, 7.1],
            },
            opposite: {
                original: { top: "theater curtain", p: 0.702 },
                reference: { top: "theater curtain", p: 0.698 },
                unconditional: { top: "crash helmet", p: 0.945 },
                fires: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            },
        },
    },
];
