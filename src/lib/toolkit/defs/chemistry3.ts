// Chemistry: periodic table, lab timer, plot studio, molecule tools (openchemlib), mechanism animator, synthesis planner, batch properties.
import { sel, num, txt, consumer as c, ToolError } from '../define';
import type { ToolDef } from '../types';
import { combine, member } from '../combine';
import * as S from '../chem-synth';
import * as Mo from '../chem-ocl';
import { ChemError } from '../chem-core';
import { calcFor, textFor, out } from './calc-ui';

const CH = 'chemistry' as const, calc = calcFor(CH), textTool = textFor(CH);
const about = (title: string, ...text: string[]) => ({ title, text });
const view = (id: string, name: string, custom: string, description: string, keywords: string[], icon = 'flask'): ToolDef => c(CH, { id, name, icon, input: 'none', custom, keywords, description, run: () => '' });

export const periodicTable = view('periodic-table', 'Periodic Table of the Elements', 'periodictable', 'Interactive periodic table of all 118 elements: colour by category or by a property, search, see electron configuration, oxidation states and the physical state at any temperature.', ['periodic table', 'elements', 'atomic number', 'electronegativity', 'electron configuration', 'ionisation energy', 'atomic mass', 'element properties'], 'atom');
export const labTimer = view('lab-timer', 'Lab Timer (Multiple Timers)', 'labtimer', 'Run several named timers at once — centrifuge, incubation, staining, washes — with presets, a tone and a notification when each one ends.', ['lab timer', 'multiple timers', 'incubation timer', 'centrifuge timer', 'countdown'], 'flask');
export const plotStudio = view('plot-studio', 'Plot Studio & Curve Fitting', 'plotstudio', 'Plot lab data, fit linear, polynomial, exponential, power, logarithmic and inverse curves, read off calibration unknowns and download the figure as PNG or SVG.', ['plot', 'graph', 'curve fitting', 'regression', 'calibration curve', 'least squares', 'r squared', 'scatter plot', 'trendline'], 'chart');
export const moleculeStudio = view('molecule-studio', 'Molecule Studio', 'molstudio', 'Draw molecules, view them in 3D, assign R/S and E/Z, predict properties and toxicity, and analyse a whole list of SMILES in one workspace.', ['structure editor', 'draw molecule', '3d molecule', 'molecular viewer', 'stereochemistry', 'cip', 'property prediction', 'drug likeness', 'lipinski', 'toxicity', 'smiles', 'mol file', 'batch properties'], 'flask');
export const mechanismTool = view('mechanism-animator', 'Reaction Mechanism Animator', 'mechanism', 'Step through classic organic mechanisms — SN1, SN2, E1, E2, carbonyl addition, esterification, aromatic substitution, Diels–Alder, aldol, Grignard — with structures and explanations.', ['reaction mechanism', 'sn1 sn2', 'e1 e2', 'organic mechanism', 'diels alder', 'aldol', 'electrophilic aromatic substitution', 'curved arrows'], 'flask');

// ── Batch properties ────────────────────────────────────────────────────
export const batchProps = textTool('SMILES, one per line (optional name after a space)', 'CC(=O)Oc1ccccc1C(=O)O aspirin\nCC(=O)Nc1ccc(O)cc1 paracetamol\nCn1cnc2c1c(=O)n(C)c(=O)n2C caffeine\nCC(C)Cc1ccc(cc1)C(C)C(=O)O ibuprofen\nC[C@H](N)C(=O)O L-alanine', [sel('fmt', 'Download as', [['csv', 'CSV'], ['tsv', 'TSV (spreadsheet paste)']], 'csv')], async (s, o) => {
  const items = Mo.smilesRows(s); if (!items.length) throw new ToolError('Enter at least one SMILES.'); if (items.length > 500) throw new ToolError('Please keep a batch to 500 molecules or fewer.');
  const rows: string[][] = [], bad: string[] = [];
  for (const it of items) { try { const { a } = await Mo.analyse(it.smiles); rows.push([it.name || it.smiles, a.formula, a.mass.toFixed(3), a.logP.toFixed(2), a.logS.toFixed(2), a.psa.toFixed(1), String(a.hbd), String(a.hba), String(a.rotatable), String(a.stereocenters), a.lipinski.every(l => l.ok) ? 'yes' : `no (${a.lipinski.filter(l => !l.ok).length})`, a.druglikeness.toFixed(1), a.tox.map(t => t.risk[0].toUpperCase()).join(''), a.smiles]); } catch (e) { bad.push(`${it.smiles}: ${(e as Error).message.split('.')[0]}`); } }
  const head = ['Name', 'Formula', 'Mass (g/mol)', 'logP', 'logS', 'PSA (Å²)', 'HBD', 'HBA', 'Rot. bonds', 'Stereo', 'Lipinski', 'Drug-likeness', 'Tox (M/T/I/R)', 'Canonical SMILES'], sep = o.fmt === 'tsv' ? '\t' : ',', q = (v: string) => (sep === ',' && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v), text = [head, ...rows].map(r => r.map(q).join(sep)).join('\n');
  if (!rows.length) throw new ToolError(bad.join('\n'));
  return { text, stats: [['Molecules', String(rows.length)], ['Skipped', String(bad.length)]], calc: { headline: { label: 'Molecules analysed', value: String(rows.length) }, tables: [{ head, rows: rows.map(r => ({ cells: r })) }], notes: [...(bad.length ? [`Skipped ${bad.length}: ${bad.join('; ')}`] : []), 'Tox letters: N = none, L = low, H = high, U = unknown; order Mutagenic, Tumorigenic, Irritant, Reproductive.'] } };
});
batchProps.id = 'batch-molecule-properties'; batchProps.name = 'Batch Molecule Properties'; batchProps.icon = 'flask'; batchProps.description = 'Paste a list of SMILES and get formula, mass, logP, solubility, polar surface area, H-bonding, Lipinski and toxicity flags for each, ready to copy into a spreadsheet.'; batchProps.keywords = ['batch properties', 'smiles list', 'molecular descriptors', 'lipinski', 'compound library', 'logp table', 'cheminformatics'];

// ── Synthesis studio ────────────────────────────────────────────────────
const GRP: [string, string][] = S.GROUPS;
const route = calc([sel('from', 'Start with', GRP, 'alkene'), sel('to', 'Make', GRP, 'acid'), num('max', 'Maximum steps', 3, 1, 5)], o => {
  const r = S.findRoutes(String(o.from), String(o.to), Number(o.max), 8), lab = (g: string) => GRP.find(x => x[0] === g)![1]; if (!r.length) throw new ToolError(`No route from ${lab(String(o.from))} to ${lab(String(o.to))} in ${o.max} steps in the built-in library. Try more steps, or search the reaction list.`);
  return out([['Routes found', String(r.length)], ['Shortest', `${r[0].length} step${r[0].length > 1 ? 's' : ''}`]], 'These routes are suggested from a curated library of standard transformations. Check selectivity, protecting groups and carbon-count changes before using one in practice.', { tables: r.map((p, i) => ({ title: `Route ${i + 1} — ${p.length} step${p.length > 1 ? 's' : ''}: ${[lab(p[0].from), ...p.map(s => lab(s.to))].join(' → ')}`, head: ['Step', 'Transformation', 'Reagents', 'Notes'], rows: p.map((s, k) => ({ cells: [String(k + 1), `${lab(s.from)} → ${lab(s.to)}`, s.reagent, s.note] })) })) });
});
const reactions = textTool('Search (a reagent, group or name)', '', [sel('from', 'From', [['', 'Any'], ...GRP], ''), sel('to', 'To', [['', 'Any'], ...GRP], '')], (q, o) => {
  const lab = (g: string) => GRP.find(x => x[0] === g)![1], t = q.trim().toLowerCase(); const list = S.STEPS.filter(s => (!o.from || s.from === o.from) && (!o.to || s.to === o.to) && (!t || `${lab(s.from)} ${lab(s.to)} ${s.reagent} ${s.note}`.toLowerCase().includes(t)));
  if (!list.length) return 'No transformation matches. Clear a filter or try different words.'; return { text: list.map(s => `${lab(s.from)} → ${lab(s.to)}: ${s.reagent}\n   ${s.note}`).join('\n'), stats: [['Reactions', String(list.length)]], calc: { headline: { label: 'Matching transformations', value: String(list.length) }, tables: [{ head: ['From', 'To', 'Reagents', 'Notes'], rows: list.map(s => ({ cells: [lab(s.from), lab(s.to), s.reagent, s.note] })) }] } };
});
const named = textTool('Search named reactions', '', [], (q) => { const t = q.trim().toLowerCase(), l = S.NAMED.filter(n => !t || `${n.name} ${n.what} ${n.reagents} ${n.example}`.toLowerCase().includes(t)); if (!l.length) return 'No named reaction matches.'; return { text: l.map(n => `${n.name}\n   ${n.what}\n   Reagents: ${n.reagents}\n   Example: ${n.example}`).join('\n\n'), stats: [['Reactions', String(l.length)]], calc: { headline: { label: 'Named reactions', value: String(l.length) }, tables: [{ head: ['Reaction', 'What it does', 'Reagents', 'Example'], rows: l.map(n => ({ cells: [n.name, n.what, n.reagents, n.example] })) }] } }; });
export const synthesisTools: ToolDef = combine({ id: 'synthesis-studio', name: 'Synthesis Studio (Route Planner)', description: 'Plan organic synthesis routes between functional groups, browse standard transformations and look up named reactions with reagents and examples.', icon: 'flask', category: CH, audience: 'consumer', calcLayout: true, keywords: ['synthesis planner', 'organic synthesis', 'retrosynthesis', 'functional group interconversion', 'named reactions', 'reagents', 'route planning', 'wittig', 'grignard'], aboutByMode: {
  route: about('Synthesis Route Planner', 'Choose the functional group you have and the one you want; get the shortest routes with reagents.', 'Routes are found by searching a map of standard functional-group interconversions. They are a starting point for planning, not a guarantee of yield or selectivity.'),
  reactions: about('Transformation Library', 'Filter all built-in transformations by starting group, target group or any word.', 'Each entry gives the usual reagents and the main thing to watch for.'),
  named: about('Named Reactions', 'Look up the classic name reactions with what they do and an example.', 'Search by name, reagent or product.'),
} }, [member('route', 'Route planner', route), member('reactions', 'Transformation library', reactions), member('named', 'Named reactions', named)]);

export const labNotebook = view('lab-notebook', 'Lab Notebook', 'labnotebook', 'Keep experiment notes — aim, procedure, observations, results — with tags and search. Stored only in this browser; export as JSON or Markdown.', ['lab notebook', 'experiment log', 'lab notes', 'eln', 'notebook'], 'md');
export const chemistryTools3: ToolDef[] = [periodicTable, labTimer, plotStudio, moleculeStudio, mechanismTool, synthesisTools];
void txt; void ChemError;
