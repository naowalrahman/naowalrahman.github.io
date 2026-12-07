// Geometry shared by WaveFigure's build-time markup and its in-browser handler,
// so the plot a reader starts from is exactly what the slider redraws.

export const WAVE_WIDTH = 320;
export const WAVE_HEIGHT = 140;
const MIDLINE = WAVE_HEIGHT / 2;
/** Pixels per unit of amplitude: amplitude 2 nearly fills the plot. */
const SCALE = 30;
const PERIODS = 2;
const SAMPLES = 96;

/** SVG path for y = amplitude · sin(x) over two periods. */
export function wavePath(amplitude: number): string {
    let d = "";
    for (let i = 0; i <= SAMPLES; i++) {
        const t = i / SAMPLES;
        const x = t * WAVE_WIDTH;
        const y = MIDLINE - amplitude * SCALE * Math.sin(2 * Math.PI * PERIODS * t);
        d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return d;
}

/** One decimal, matching the slider's 0.1 step: `1` → `1.0`. */
export function formatAmplitude(amplitude: number): string {
    return amplitude.toFixed(1);
}
