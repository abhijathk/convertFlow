// Paper sizes for Writer. Everything that needs a page size (the editor, print rules, the Word export, the
// import check and the settings lists) reads it from here so they cannot disagree.

export const PAPERS: Record<string, { w: number; h: number }> = {
  A3: { w: 297, h: 420 },
  A4: { w: 210, h: 297 },
  A5: { w: 148, h: 210 },
  A6: { w: 105, h: 148 },
  B5: { w: 176, h: 250 },
  Letter: { w: 215.9, h: 279.4 },
  Legal: { w: 215.9, h: 355.6 },
  Tabloid: { w: 279.4, h: 431.8 },
  Executive: { w: 184.15, h: 266.7 },
  Statement: { w: 139.7, h: 215.9 },
  'Envelope 10': { w: 104.775, h: 241.3 },
  'Envelope DL': { w: 110, h: 220 },
  'Envelope C5': { w: 162, h: 229 },
  'Envelope C6': { w: 114, h: 162 },
  'Envelope Monarch': { w: 98.425, h: 190.5 },
};
export const PAPER_NAMES = Object.keys(PAPERS);
export const isPaper = (name: unknown): name is string => typeof name === 'string' && Object.hasOwn(PAPERS, name);
export const cleanPaper = (name: unknown, fallback = 'A4') => (isPaper(name) ? name : fallback);
/** Portrait width and height in CSS pixels (96 per inch), rounded as browsers do. */
export function paperPx(name: string): [number, number] {
  const p = PAPERS[cleanPaper(name)];
  return [Math.round((p.w / 25.4) * 96), Math.round((p.h / 25.4) * 96)];
}
/** Portrait width and height in twentieths of a point, as Word stores them. */
export function paperTwips(name: string): [number, number] {
  const p = PAPERS[cleanPaper(name)];
  return [Math.round((p.w / 25.4) * 1440), Math.round((p.h / 25.4) * 1440)];
}
/** CSS for the print `@page` size: an explicit width and height, so every paper works in every browser. */
export function pageSizeCss(name: string, landscape: boolean): string {
  const p = PAPERS[cleanPaper(name)];
  return landscape ? `${p.h}mm ${p.w}mm` : `${p.w}mm ${p.h}mm`;
}
/** The Word paper code for the sizes Word names; others are custom and carry only their size. */
export const WORD_PAPER_CODE: Record<string, number> = { Letter: 1, Legal: 5, A3: 8, A4: 9, A5: 11, B5: 13, Executive: 7, Statement: 6, Tabloid: 3 };
/** The registry paper whose size matches a Word page (either orientation, within about 3 mm), or A4. */
export function paperFromTwips(a: number, b: number): string {
  const [w, h] = a <= b ? [a, b] : [b, a];
  const near = (x: number, y: number) => Math.abs(x - y) <= 60;
  return PAPER_NAMES.find((n) => near(paperTwips(n)[0], w) && near(paperTwips(n)[1], h)) ?? 'A4';
}
