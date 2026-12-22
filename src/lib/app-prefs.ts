// Preferences a section app's Settings screen sets for its tool screens (the periodic table's temperature unit,
// the lab timer's sound). The website never sets them, so its tools keep their own defaults.
const KEY = 'cf-app-pref:';
export function getPref<T>(name: string, fallback: T): T {
  try { const v = localStorage.getItem(KEY + name); return v === null ? fallback : (JSON.parse(v) as T); } catch { return fallback; }
}
export function setPref(name: string, value: unknown): void {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch { /* storage unavailable */ }
}
