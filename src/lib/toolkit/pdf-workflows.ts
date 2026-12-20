import { PDFDocument, PDFName, PDFTextField, PDFCheckBox, PDFDict, PDFArray, PDFString, PDFHexString } from 'pdf-lib';
export async function scan(bytes: ArrayBuffer) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const name = PDFName.of;
  const language = doc.catalog.lookup(name('Lang'));
  const tags = doc.catalog.lookupMaybe(name('StructTreeRoot'), PDFDict);
  let figures = 0,
    missing = 0;
  const seen = new Set<unknown>();
  function walk(raw: unknown) {
    if (!raw || seen.has(raw)) return;
    seen.add(raw);
    if (raw instanceof PDFArray) {
      for (let i = 0; i < raw.size(); i++) walk(raw.lookup(i));
    }
    if (raw instanceof PDFDict) {
      if (raw.lookup(name('S')) === name('Figure')) {
        figures++;
        const alt = raw.lookup(name('Alt'));
        if (!((alt instanceof PDFString || alt instanceof PDFHexString) && alt.decodeText().trim())) missing++;
      }
      walk(raw.lookup(name('K')));
    }
  }
  walk(tags);
  return [
    ['Document title', doc.getTitle()?.trim() || 'Missing'],
    [
      'Language',
      ((language instanceof PDFString || language instanceof PDFHexString) && language.decodeText().trim()) ||
        'Missing',
    ],
    ['Structure tree', tags ? 'Present' : 'Missing'],
    ['Tagged figures', String(figures)],
    ['Figures missing alternate text', String(missing)],
  ];
}
export async function formFields(bytes: ArrayBuffer) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)?.has(PDFName.of('XFA')))
    throw Error('XFA forms are unsupported. Use an AcroForm PDF.');
  const form = doc.getForm();
  return form.getFields().map((f) => ({
    name: f.getName(),
    locked: f.isReadOnly(),
    value: f instanceof PDFTextField ? (f.getText() ?? '') : f instanceof PDFCheckBox ? f.isChecked() : null,
  }));
}
export async function fill(bytes: ArrayBuffer, values: Record<string, string | boolean>, flatten: boolean) {
  const doc = await PDFDocument.load(bytes);
  if (doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)?.has(PDFName.of('XFA')))
    throw Error('XFA forms are unsupported. Use an AcroForm PDF.');
  const form = doc.getForm();
  for (const f of form.getFields()) {
    const v = values[f.getName()];
    if (f.isReadOnly()) continue;
    if (f instanceof PDFTextField && typeof v === 'string' && v !== (f.getText() ?? '')) f.setText(v);
    if (f instanceof PDFCheckBox && typeof v === 'boolean') v ? f.check() : f.uncheck();
  }
  if (flatten) form.flatten();
  return doc.save();
}
