// Progress reporting for long-running tools (ffmpeg jobs, AI model downloads and inference).
// Engines call emitProgress; the tool page shows the latest label and percentage while it is busy.
export type ProgressFn = (fraction: number, label: string) => void;
export const progressListeners = new Set<ProgressFn>();
export const emitProgress = (fraction: number, label: string) => progressListeners.forEach(f => f(fraction, label));
