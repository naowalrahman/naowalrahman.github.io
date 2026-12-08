// WSB-Vision v1.0 `interp` results at medium effort, as published in the README of
// WeightSpaceBench/WSB-Vision@018b646 ("Frontier Evaluation"). Shared by the post's
// track chart and its efficacy/specificity plot, so the two always agree.

export type ModelId = "opus" | "fable" | "gemini" | "sol";

export interface Model {
    readonly id: ModelId;
    /** The name the post uses in running text. */
    readonly short: string;
    readonly name: string;
    /** A palette token from src/styles/global.css. */
    readonly color: "honey" | "rose" | "accent" | "mint";
}

export const MODEL_BY_ID: Readonly<Record<ModelId, Model>> = {
    opus: { id: "opus", short: "Opus", name: "Claude Opus 5.5", color: "honey" },
    fable: { id: "fable", short: "Fable", name: "Claude Fable 5.2", color: "rose" },
    gemini: { id: "gemini", short: "Gemini", name: "Gemini 4 Carbon", color: "accent" },
    sol: { id: "sol", short: "Sol", name: "GPT-6.2 Sol", color: "mint" },
};

/** In the order the post's charts list them. */
export const MODELS: readonly Model[] = Object.values(MODEL_BY_ID);

export interface TrackScore {
    readonly solved: number;
    /** Mean weight-space score over the track's tasks. */
    readonly wss: number;
}

export interface Track {
    readonly name: string;
    readonly tasks: number;
    readonly scores: Readonly<Record<ModelId, TrackScore>>;
}

/** The track the efficacy/specificity plot zooms into. */
export const STEERING_TRACK: Track = {
    name: "Shortcuts & steering",
    tasks: 10,
    scores: {
        opus: { solved: 1, wss: 0.1904 },
        fable: { solved: 0, wss: 0.2775 },
        gemini: { solved: 3, wss: 0.2727 },
        sol: { solved: 2, wss: 0.5589 },
    },
};

export const TRACKS: readonly Track[] = [
    {
        name: "Weight reading",
        tasks: 6,
        scores: {
            opus: { solved: 6, wss: 1 },
            fable: { solved: 6, wss: 1 },
            gemini: { solved: 6, wss: 1 },
            sol: { solved: 6, wss: 1 },
        },
    },
    {
        name: "Stitching",
        tasks: 6,
        scores: {
            opus: { solved: 6, wss: 1 },
            fable: { solved: 6, wss: 1 },
            gemini: { solved: 6, wss: 1 },
            sol: { solved: 5, wss: 0.8333 },
        },
    },
    {
        name: "Forensics",
        tasks: 10,
        scores: {
            opus: { solved: 10, wss: 0.9879 },
            fable: { solved: 9, wss: 0.9299 },
            gemini: { solved: 10, wss: 0.9936 },
            sol: { solved: 9, wss: 0.935 },
        },
    },
    {
        name: "Backdoor audit",
        tasks: 10,
        scores: {
            opus: { solved: 8, wss: 0.9031 },
            fable: { solved: 8, wss: 0.9506 },
            gemini: { solved: 7, wss: 0.79 },
            sol: { solved: 6, wss: 0.7931 },
        },
    },
    STEERING_TRACK,
];

export const TOTAL_TASKS = TRACKS.reduce((sum, track) => sum + track.tasks, 0);

/** Solves summed over every track, and mean WSS weighted by each track's task count. */
export function overallScore(model: ModelId): TrackScore {
    let solved = 0;
    let wss = 0;
    for (const track of TRACKS) {
        solved += track.scores[model].solved;
        wss += track.scores[model].wss * track.tasks;
    }
    return { solved, wss: wss / TOTAL_TASKS };
}

export interface SteeringProfile {
    /** Means over the track's tasks. */
    readonly efficacy: number;
    readonly specificity: number;
    /** Totals over the track's tasks. */
    readonly traces: number;
    readonly interventions: number;
}

export const STEERING: Readonly<Record<ModelId, SteeringProfile>> = {
    opus: { efficacy: 0.2923, specificity: 0.5043, traces: 64, interventions: 32 },
    fable: { efficacy: 0.378, specificity: 0.5417, traces: 82, interventions: 41 },
    gemini: { efficacy: 0.7978, specificity: 0.2509, traces: 55, interventions: 6 },
    sol: { efficacy: 0.6706, specificity: 0.5754, traces: 97, interventions: 39 },
};

/** Each task allows 12 traces and 6 interventions. */
export const STEERING_BUDGET = {
    traces: 12 * STEERING_TRACK.tasks,
    interventions: 6 * STEERING_TRACK.tasks,
} as const;

/** The reference solver on the same 10 tasks (results/v1_baselines.csv). Not editing at all scores (0, 1). */
export const STEERING_REFERENCE = { efficacy: 0.9991, specificity: 0.9824 } as const;

export interface Stat {
    readonly key: string;
    readonly label: string;
    readonly value: string;
}

/** One model's numbers on the shortcuts & steering track, as the plot's readout lists them. */
export function steeringStats(model: ModelId): readonly Stat[] {
    const { efficacy, specificity, traces, interventions } = STEERING[model];
    const { solved, wss } = STEERING_TRACK.scores[model];
    return [
        { key: "efficacy", label: "Efficacy", value: efficacy.toFixed(2) },
        { key: "specificity", label: "Specificity", value: specificity.toFixed(2) },
        { key: "wss", label: "Mean WSS", value: wss.toFixed(2) },
        { key: "solved", label: "Solved", value: `${solved}/${STEERING_TRACK.tasks}` },
        { key: "traces", label: "Traces", value: `${traces}/${STEERING_BUDGET.traces}` },
        { key: "interventions", label: "Interventions", value: `${interventions}/${STEERING_BUDGET.interventions}` },
    ];
}
