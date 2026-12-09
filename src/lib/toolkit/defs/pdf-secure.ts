import { ToolError, readBytes, chk, txt } from '../define';
import type { ToolDef, ToolOpts } from '../types';
import { fileTool } from './security';
import { pdfBlob, baseName } from '../pdf-core';
import { human } from '../files-core';
// @cantoo/pdf-lib is large; it is only fetched when one of these tools actually runs.
type PDFDocument = import('@cantoo/pdf-lib').PDFDocument;
const cantoo = () => import('@cantoo/pdf-lib');

const pt = (id: string, name: string, icon: string, description: string, runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}) =>
  fileTool(id, name, icon, description, runFiles, { accept: '.pdf,application/pdf', ...extra }, 'pdf');

const PERMS = [['printing', 'Allow printing'], ['copying', 'Allow copying text'], ['modifying', 'Allow editing'], ['annotating', 'Allow comments & form filling']] as const;
const permOpts = PERMS.map(([k, l]) => chk(k, l, true));
const perms = (o: ToolOpts) => Object.fromEntries(PERMS.map(([k]) => [k, !!o[k]])) as Record<(typeof PERMS)[number][0], boolean>;
const MIN = 4;

async function openPdf(f: Blob, password: string): Promise<PDFDocument> {
  const { PDFDocument } = await cantoo(), bytes = await readBytes(f);
  if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') throw new ToolError('That does not look like a PDF file.');
  try { return await PDFDocument.load(bytes, { password, updateMetadata: false }); }
  catch (e) { const m = (e as Error).message; if (/incorrect/i.test(m)) throw new ToolError('Wrong password.'); if (/encrypted|needs.?pass|password/i.test(m)) throw new ToolError('This PDF is password-protected — enter its password.'); throw new ToolError('This PDF could not be read: ' + m.slice(0, 100)); }
}
/** Copy pages into a fresh, unencrypted document (drops forms/bookmarks). */
async function stripEncryption(src: PDFDocument): Promise<PDFDocument> {
  const { PDFDocument } = await cantoo(), out = await PDFDocument.create();
  for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
  const t = src.getTitle(), a = src.getAuthor(); if (t) out.setTitle(t); if (a) out.setAuthor(a);
  return out;
}
const out = (f: File, suffix: string, bytes: Uint8Array) => ({ name: `${baseName(f.name)}-${suffix}.pdf`, blob: pdfBlob(bytes) });

const protect = pt('pdf-protect', 'PDF Protect', 'lock', 'Add a password so the PDF cannot be opened without it (AES-256 style encryption by pdf-lib).', async (files, o) => {
  const pw = String(o.password); if (pw.length < MIN) throw new ToolError(`Use a password of at least ${MIN} characters.`);
  if (pw !== String(o.confirm)) throw new ToolError('The two passwords do not match.');
  const d = await openPdf(files[0], String(o.current)); const doc = d.isEncrypted ? await stripEncryption(d) : d;
  doc.encrypt({ userPassword: pw, ownerPassword: String(o.owner) || pw + '-owner', permissions: perms(o) });
  const bytes = await doc.save();
  return { text: 'Protected. Keep the password safe — it cannot be recovered.', files: [out(files[0], 'protected', bytes)], stats: [['Pages', String(doc.getPageCount())], ['Size', human(bytes.length)]] };
}, { options: [txt('password', 'Password to open'), txt('confirm', 'Repeat password'), txt('owner', 'Owner password (optional)'), txt('current', 'Current password (if already protected)'), ...permOpts] });

const unlock = pt('pdf-unlock', 'PDF Unlock', 'lock', 'Remove the password from a PDF you have the password for.', async (files, o) => {
  const d = await openPdf(files[0], String(o.password)); const doc = await stripEncryption(d); const bytes = await doc.save();
  return { text: d.isEncrypted ? 'Unlocked. Form fields and bookmarks are not carried over.' : 'This PDF was not protected — saved a clean copy.', files: [out(files[0], 'unlocked', bytes)], stats: [['Pages', String(doc.getPageCount())], ['Was encrypted', d.isEncrypted ? 'Yes' : 'No']] };
}, { options: [txt('password', 'Password')] });

const change = pt('pdf-change-password', 'PDF Change Password', 'lock', 'Open a protected PDF with its current password and re-protect it with a new one.', async (files, o) => {
  const nw = String(o.next); if (nw.length < MIN) throw new ToolError(`Use a new password of at least ${MIN} characters.`);
  const d = await openPdf(files[0], String(o.current)); const doc = await stripEncryption(d);
  doc.encrypt({ userPassword: nw, ownerPassword: String(o.owner) || nw + '-owner', permissions: perms(o) });
  const bytes = await doc.save(); return { text: 'Password changed.', files: [out(files[0], 'repassworded', bytes)], stats: [['Pages', String(doc.getPageCount())]] };
}, { options: [txt('current', 'Current password'), txt('next', 'New password'), txt('owner', 'Owner password (optional)'), ...permOpts] });

const restrict = pt('pdf-restrict', 'PDF Restrict', 'lock', 'Let anyone open the PDF but limit printing, copying or editing (needs an owner password to lift the limits).', async (files, o) => {
  const owner = String(o.owner); if (owner.length < MIN) throw new ToolError(`Choose an owner password of at least ${MIN} characters.`);
  const d = await openPdf(files[0], String(o.current)); const doc = d.isEncrypted ? await stripEncryption(d) : d;
  doc.encrypt({ ownerPassword: owner, userPassword: '', permissions: perms(o) });
  const bytes = await doc.save();
  return { text: 'Restrictions applied. Note: these are honoured by most readers but are not strong protection — use PDF Protect to stop opening.', files: [out(files[0], 'restricted', bytes)], stats: [['Allowed', PERMS.filter(([k]) => o[k]).map(([, l]) => l.replace('Allow ', '')).join(', ') || 'nothing']] };
}, { options: [txt('owner', 'Owner password'), txt('current', 'Current password (if already protected)'), ...permOpts.map(p => ({ ...p, default: p.key === 'printing' }))] });

export const pdfSecureTools: ToolDef[] = [];
export { protect, unlock, change, restrict };
