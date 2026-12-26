// Native Android helpers that keep working while the app is in the background, where the web view's timers pause.
// scripts/apply-android-native.mjs adds them to the AndroidBars bridge: copySecret for securityFlow (clears the
// clipboard after a delay with a WorkManager job, and marks the copy as sensitive) and timerSchedule / timerCancel
// for chemistryFlow's lab timer (an alarm that posts a notification when each timer ends). In a browser, and in
// apps without them, every helper returns false and the caller keeps its web behaviour.
type Bridge = {
  copySecret?: (text: string, clearAfterSeconds: number) => void;
  timerSchedule?: (id: number, endEpochMs: number, title: string, sound: boolean) => void;
  timerCancel?: (id: number) => void;
};
const bridge = (): Bridge | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { AndroidBars?: Bridge }).AndroidBars);

/** Copies a secret through Android (marked sensitive) and has Android clear it after the given seconds (0 = never). */
export function nativeCopySecret(text: string, clearAfterSeconds: number): boolean {
  const b = bridge(); if (!b?.copySecret) return false;
  try { b.copySecret(text, clearAfterSeconds); return true; } catch { return false; }
}

/** Whether Android rings the lab timers itself, so the page needs no web notification of its own. */
export const nativeTimers = () => !!bridge()?.timerSchedule;

export function scheduleTimer(id: number, endEpochMs: number, title: string, sound: boolean): boolean {
  const b = bridge(); if (!b?.timerSchedule) return false;
  try { b.timerSchedule(id, endEpochMs, title, sound); return true; } catch { return false; }
}

export function cancelTimer(id: number): boolean {
  const b = bridge(); if (!b?.timerCancel) return false;
  try { b.timerCancel(id); return true; } catch { return false; }
}
