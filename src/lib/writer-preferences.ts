export const defaults = {
  theme: 'Follow convertFlow',
  scale: '100%',
  paper: 'Document color',
  darkPage: false,
  start: true,
  name: 'Writer',
  marks: false,
  ruler: true,
  vertical: true,
  grid: false,
  stats: 'Words and characters',
  numerals: 'Western',
  backgrounds: true,
  spelling: true,
  autocorrect: false,
  capitalize: false,
  autosave: true,
  delay: '0.5 seconds',
  defaultPaper: 'A4',
  privateExport: false,
  language: 'Automatic',
  region: 'Automatic',
  motion: 'System',
  speed: '1×',
  skipCitations: false,
  replace: true,
  recent: '20',
  units: 'Centimeters',
  zoom: '100%',
  defaultView: 'Pages',
};
export type Preferences = typeof defaults;
const key = 'cf-writer-preferences-v1';
export function readPreferences(): Preferences {
  const options = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    for (const [k, v] of Object.entries(defaults))
      if (typeof saved[k] === typeof v) Object.assign(options, { [k]: saved[k] });
  } catch {}
  return options;
}
export function writePreferences(options: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(options));
    return true;
  } catch {
    return false;
  }
}
