// 3D & Making: image → STL (lithophanes, reliefs), the 3D-print cost calculator and the 3D model / G-code viewers.
import { consumer as c, sel, num, txt, chk, ToolError } from '../define';
import type { ToolDef } from '../types';
import { combine, member } from '../combine';
import { calcFor, out, need, N } from './calc-ui';
import * as M from '../model-core';

const CAT = 'making' as const, calc = calcFor(CAT);
const human = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${(n / 1024).toFixed(1)} KB`);

// ── Image → STL ──────────────────────────────────────────────────────────
export const imageToStl: ToolDef = c(CAT, {
  id: 'image-to-stl', name: 'Image to STL: Lithophane & Relief Maker', icon: 'image', input: 'files', accept: 'image/*,.heic,.heif',
  description: 'Turn a photo into a printable lithophane (it lights up when held to a lamp) or a raised relief / heightmap, with optional frame — downloaded as a watertight STL.',
  keywords: ['lithophane generator', 'image to stl', 'photo to 3d print', 'heightmap to stl', 'relief', 'png to stl', 'lithophane maker'],
  options: [sel('mode', 'Make a', [['litho', 'Lithophane (dark = thick)'], ['relief', 'Relief / heightmap (light = high)']], 'litho'), num('width', 'Width (mm)', 100, 10, 400), num('min', 'Thinnest (mm)', 0.8, 0.2, 20, 0.1), num('max', 'Thickest (mm)', 3, 0.4, 60, 0.1), { ...num('base', 'Base plate under the relief (mm)', 1, 0, 20, 0.1), showIf: { key: 'mode', is: 'relief' } }, num('border', 'Frame width (mm, 0 = none)', 3, 0, 30, 0.5), sel('res', 'Detail', [['0.4', 'Standard (0.4 mm per pixel)'], ['0.25', 'Fine (0.25 mm)'], ['0.2', 'Very fine (0.2 mm)'], ['0.6', 'Draft (0.6 mm)']], '0.4'), chk('mirror', 'Mirror (for printing face-down)', false)],
  run: () => '',
  runFiles: async (files, o) => {
    const f = files[0], mn = N(o.min), mx = N(o.max); need(N(o.width), mn, mx); if (mx <= mn) throw new ToolError('Thickest must be more than thinnest.');
    const { decodeImage } = await import('../canvas'), img = await decodeImage(f), cols = Math.max(8, Math.round(N(o.width) / N(o.res))), rows = Math.max(8, Math.round(cols * (img.h / img.w)));
    if (cols * rows > 1_200_000) throw new ToolError('That is too much detail for one file — use a smaller width or coarser detail.');
    const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows; const x = cv.getContext('2d', { willReadFrequently: true })!; img.draw(x, 0, 0, img.w, img.h, 0, 0, cols, rows); img.close();
    const d = x.getImageData(0, 0, cols, rows).data, gray = new Uint8Array(cols * rows); for (let i = 0; i < gray.length; i++) gray[i] = Math.round(d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114);
    const litho = o.mode === 'litho', tris = M.heightmapMesh(gray, cols, rows, { widthMm: N(o.width), minMm: mn, maxMm: mx, invert: litho, base: litho ? 0 : N(o.base), border: N(o.border), mirror: !!o.mirror });
    const stl = M.stlBinary(tris, 'convertFlow image to STL'), s = M.meshStats(tris), name = `${f.name.replace(/\.[^.]+$/, '')}-${litho ? 'lithophane' : 'relief'}.stl`;
    // greyscale preview of what the thickness map looks like
    const pv = document.createElement('canvas'); pv.width = cols; pv.height = rows; const px = pv.getContext('2d')!, id = px.createImageData(cols, rows); for (let i = 0; i < gray.length; i++) { const g = litho ? gray[i] : gray[i]; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = g; id.data[i * 4 + 3] = 255; } px.putImageData(id, 0, 0);
    return { text: `${name}   ${human(stl.length)}\n${s.size[0].toFixed(1)} × ${s.size[1].toFixed(1)} × ${s.size[2].toFixed(2)} mm · ${s.triangles.toLocaleString()} triangles · ${(s.volume / 1000).toFixed(1)} cm³ · ${s.watertight ? 'watertight' : 'check the mesh'}\n${litho ? 'Print upright at 100% infill with a white or natural filament, then hold it up to a light.' : 'Print flat; a 0.2 mm or finer layer height brings out the detail.'} Open the STL in the 3D Model Viewer to inspect it.`,
      html: `<img src="${pv.toDataURL('image/png')}" alt="Height map" style="max-width:100%;image-rendering:pixelated;border-radius:6px" />`,
      files: [{ name, blob: new Blob([stl as BlobPart], { type: 'model/stl' }) }],
      stats: [['Size', `${s.size[0].toFixed(0)} × ${s.size[1].toFixed(0)} × ${s.size[2].toFixed(1)} mm`], ['Triangles', s.triangles.toLocaleString()], ['Volume', `${(s.volume / 1000).toFixed(1)} cm³`], ['File', human(stl.length)]] };
  },
});

// ── Print cost ───────────────────────────────────────────────────────────
const cost = calc([sel('by', 'Material from', [['g', 'Weight (grams, from your slicer)'], ['m', 'Filament length (metres)']], 'g'), { ...num('g', 'Filament used (g)', 85, 0, 100000), showIf: { key: 'by', is: 'g' } }, { ...num('m', 'Filament used (m)', 28, 0, 100000), showIf: { key: 'by', is: 'm' } }, { ...sel('mat', 'Material', Object.keys(M.DENSITY).map(k => [k, k] as [string, string]), 'PLA'), showIf: { key: 'by', is: 'm' } }, { ...sel('dia', 'Diameter', [['1.75', '1.75 mm'], ['2.85', '2.85 mm']], '1.75'), showIf: { key: 'by', is: 'm' } },
  num('spool', 'Spool price', 22, 0, 100000, 0.01), num('spoolG', 'Spool weight (g)', 1000, 1, 100000), num('hours', 'Print time (hours)', 5.5, 0, 10000, 0.1), num('watts', 'Printer power draw (W)', 120, 0, 5000), num('kwh', 'Electricity price per kWh', 0.28, 0, 10, 0.01),
  num('printer', 'Printer price', 600, 0, 1e6), num('life', 'Printer lifetime (hours)', 5000, 0, 1e6), num('maint', 'Maintenance per hour', 0.05, 0, 100, 0.01), num('fail', 'Failure allowance (%)', 10, 0, 100), num('labourH', 'Your time (hours: prep, removal, finishing)', 0.25, 0, 1000, 0.05), num('rate', 'Hourly rate for your time', 20, 0, 10000, 0.5), num('markup', 'Markup (%)', 50, 0, 1000), txt('cur', 'Currency symbol', '$')],
  o => {
    const grams = o.by === 'm' ? M.filamentGrams(N(o.m) * 1000, N(o.dia), M.DENSITY[String(o.mat)] ?? 1.24) : N(o.g); need(grams, N(o.spool), N(o.hours));
    const r = M.printCost({ grams, spoolPrice: N(o.spool), spoolGrams: N(o.spoolG), hours: N(o.hours), watts: N(o.watts), kwhPrice: N(o.kwh), printerPrice: N(o.printer), printerLifeHours: N(o.life), maintenancePerHour: N(o.maint), failPct: N(o.fail), labourHours: N(o.labourH), labourRate: N(o.rate), markupPct: N(o.markup) });
    const $ = (v: number) => `${o.cur}${v.toFixed(2)}`;
    return out([['Suggested price', $(r.price)], ['Material', `${$(r.material)} (${grams.toFixed(1)} g)`], ['Electricity', `${$(r.energy)} (${(N(o.watts) / 1000 * N(o.hours)).toFixed(2)} kWh)`], ['Printer wear & maintenance', $(r.wear)], ['Failure allowance', $(r.failure)], ['Labour', $(r.labour)], ['Total cost', $(r.cost)], ['Profit', $(r.profit)], ['Cost per gram', $(r.cost / Math.max(0.001, grams))]],
      'Material = grams ÷ spool weight × spool price. Electricity = watts × hours ÷ 1000 × price per kWh. Wear spreads the printer price over its lifetime. Failure adds a share of those costs for prints that go wrong. Typical FDM printers average 70–150 W while printing, or about 300 W with a heated enclosure.',
      { donut: { title: 'Where the cost goes', slices: [{ label: 'Material', value: r.material }, { label: 'Electricity', value: r.energy }, { label: 'Wear', value: r.wear }, { label: 'Failures', value: r.failure }, { label: 'Labour', value: r.labour }].filter(s => s.value > 0) } });
  });
export const printCostTool = combine({ id: 'print-cost-calculator', name: '3D Print Cost Calculator', icon: 'calc', category: CAT, audience: 'consumer', calcLayout: true,
  description: 'Work out what a 3D print really costs — filament, electricity, printer wear, failures and your time — and a selling price with markup.',
  keywords: ['3d printing cost', 'filament cost calculator', 'print price calculator', '3d print quote', 'filament weight', 'cost per gram'] }, [member('cost', '3D print cost', cost)]);

export const makingTools: ToolDef[] = [imageToStl, printCostTool];
