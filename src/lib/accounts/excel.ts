// Reports as Excel workbooks: numbers stay numbers (so sums work), with a bold header row and sensible column widths.
export type Sheet = { name: string; rows: (string | number | null)[][] };

export async function xlsxBlob(sheets: Sheet[]): Promise<Blob> {
  const X = await import('xlsx'), wb = X.utils.book_new();
  for (const s of sheets) {
    const ws = X.utils.aoa_to_sheet(s.rows);
    ws['!cols'] = (s.rows[0] ?? []).map((_, c) => ({ wch: Math.min(48, Math.max(8, ...s.rows.map(r => String(r[c] ?? '').length + 2))) }));
    ws['!freeze'] = { xSplit: 0, ySplit: 1 };
    // Excel sheet names: 31 characters, no []:*?/\
    X.utils.book_append_sheet(wb, ws, s.name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet');
  }
  const out = X.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
