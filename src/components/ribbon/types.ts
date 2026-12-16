import type { IconNode } from 'lucide';

/** One ribbon button. `big` buttons stand alone (icon above label); the others stack in a column of small ones. */
export interface RItem {
  id: string;
  label: string;
  icon: IconNode;
  title?: string;
  big?: boolean;
  on?: () => void;
  /** A toggle's pressed state. */
  active?: () => boolean;
  enabled?: () => boolean;
  /** A colour button: opens the colour picker and reports the chosen colour. */
  color?: (v: string) => void;
  swatch?: () => string;
}
/** A captioned group: a row of big buttons and/or columns (arrays) of small ones. */
export interface RGroup { label: string; items: (RItem | RItem[])[] }
export interface RTab { id: string; label: string; groups: RGroup[] }
