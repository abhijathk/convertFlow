// The actions the Sheet Editor's ribbon drives on the spreadsheet grid.
export type SheetNumberFormat = 'gen' | 'fix2' | 'pct' | 'thou' | 'cur' | 'date' | 'sci';
export interface SheetApi {
  selectionCsv(): string;
  undo(): void; redo(): void;
  readonly bold: boolean; toggleBold(): void;
  align(a: 'l' | 'c' | 'r'): void; number(n: SheetNumberFormat): void;
  fillDown(): void; insertRow(): void; deleteRow(): void; insertFn(name: string): void; autoSum(): void; clearCells(): void;
  copy(cut?: boolean): Promise<void>; paste(): Promise<void>;
  open(f: File): Promise<void>; saveAs(kind: 'xlsx' | 'csv' | 'ods'): Promise<void>; newSheet(): void;
  currency: string; fileName: string;
  readonly size: string; readonly message: string; readonly functions: string[];
  save(): void; print(): void; autosave: boolean; readonly dirty: boolean; readonly savedAt: Date | null;
  load(rows: string[][], name: string): void;
  italic(): boolean; underline(): boolean; strike(): boolean; toggle(k: 'b' | 'i' | 'u' | 's'): void; color(k: 'fg' | 'bg', v: string): void; border(on: boolean): void; decimals(delta: number): void;
  sort(asc: boolean): void; dedupe(): void; split(delim: string): void; recase(how: 'upper' | 'lower' | 'title' | 'trim'): void; toValues(): void; fillSeries(): void; fillRight(): void;
  stampCell(kind: 'date' | 'time' | 'both'): void; insertAt(w: 'row-above' | 'row-below' | 'col-left' | 'col-right'): void; removeSel(axis: 'r' | 'c'): void;
  openFind(replace?: boolean): Promise<void>; openFilter(): void; clearFilter(): void; hide(axis: 'r' | 'c'): void; showAll(): void; autofit(): void; selectAll(): void;
  frozenRow: boolean; frozenCol: boolean; gridlines: boolean; showFormulas: boolean; zoom: number; readonly filtered: boolean; readonly hidden: boolean;
  focus(): void;
}
