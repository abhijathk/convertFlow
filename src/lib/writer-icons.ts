import type { IconNode } from 'lucide';

// Use the same 24-unit grid and round joins as the stock outline icons.
function outline(d: string, transform?: string): IconNode {
  return [
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: 24,
      height: 24,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-width': 1.5,
    },
    [['path', transform ? { d, transform } : { d }]],
  ];
}
const top = 'M3 10h18v11H3z M3 15.5h18 M12 10v11 M9 5h6 M12 2v6';
const bottom = 'M3 3h18v11H3z M3 8.5h18 M12 3v11 M9 19h6 M12 16v6';
const remove = 'M3 3h18v18H3z M3 8h18 M3 16h18 M12 3v5 M12 16v5 M9 12h6';
export const lineIcons = {
  above: outline(top),
  below: outline(bottom),
  before: outline(top, 'rotate(-90 12 12)'),
  after: outline(bottom, 'rotate(-90 12 12)'),
  removeRow: outline(remove),
  removeColumn: outline(remove, 'rotate(90 12 12)'),
  spacing: outline('M4 3v18 M1.5 6 4 3l2.5 3 M1.5 18 4 21l2.5-3 M10 4h12 M10 12h12 M10 20h12'),
  pageBreak: outline('M4 8V3h16v5 M4 16v5h16v-5 M2 12h3 M9 12h6 M19 12h3'),
  margin: outline('M4 2h16v20H4z M8 6h8v12H8z'),
  paperSize: outline('M3 3h13v13H3z M3 21h13 M3 19v4 M16 19v4 M21 3v13 M19 3h4 M19 16h4'),
  orientation: outline('M3 15V3h11v5 M8 11h13v10H8z M18 3l3 3-3 3 M16 6h5'),
  resetZoom: outline('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6 M8 9l2-2v6'),
  fitWidth: outline('M2 4v16 M22 4v16 M5 12h14 M9 8l-4 4 4 4 M15 8l4 4-4 4'),
  rejectAll: outline('M2 9l6 6M8 9l-6 6 M13 7l9 10 M22 7l-9 10'),
  wordCount: outline('M3 5h18 M3 10h11 M3 15h6 M14 13l-1 8 M19 13l-1 8 M11 16h10 M11 19h10'),
  pictureWidth: outline('M3 3h18v12H3z M4 14l5-5 4 4 3-3 5 5 M3 20h18 M5 18l-2 2 2 2 M19 18l2 2-2 2'),
  caption: outline('M3 3h18v12H3z M3 14l6-6 4 4 3-3 5 5 M6 20h12'),
  alt: outline('M3 4h18v16H3z M6 15l2-6 2 6 M7 13h2 M12 9v6h2 M15 9h4 M17 9v6'),
};
