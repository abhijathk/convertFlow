// Curated organic chemistry knowledge: functional-group interconversions (route planner) and reaction mechanisms.
export interface Step { from: string; to: string; reagent: string; note: string }
export const GROUPS: [string, string][] = [['alkane', 'Alkane'], ['alkene', 'Alkene'], ['alkyne', 'Alkyne'], ['haloalkane', 'Alkyl halide'], ['alcohol1', 'Primary alcohol'], ['alcohol2', 'Secondary alcohol'], ['alcohol3', 'Tertiary alcohol'], ['aldehyde', 'Aldehyde'], ['ketone', 'Ketone'], ['acid', 'Carboxylic acid'], ['acylchloride', 'Acyl chloride'], ['ester', 'Ester'], ['amide', 'Amide'], ['nitrile', 'Nitrile'], ['amine', 'Amine (primary)'], ['epoxide', 'Epoxide'], ['diol', 'Vicinal diol'], ['ether', 'Ether'], ['arene', 'Benzene ring'], ['nitroarene', 'Nitroarene'], ['arylamine', 'Aniline'], ['arylhalide', 'Aryl halide'], ['grignard', 'Grignard reagent']];
export const STEPS: Step[] = [
  { from: 'alkane', to: 'haloalkane', reagent: 'Br₂ / hν (or Cl₂ / hν)', note: 'Free-radical halogenation; bromine is far more selective for the most substituted C–H.' },
  { from: 'alkene', to: 'alkane', reagent: 'H₂, Pd/C (or Pt, Ni)', note: 'Catalytic hydrogenation, syn addition.' },
  { from: 'alkyne', to: 'alkene', reagent: 'H₂, Lindlar catalyst (cis) or Na / NH₃(l) (trans)', note: 'Partial reduction with stereocontrol.' },
  { from: 'alkyne', to: 'alkane', reagent: 'H₂ (excess), Pd/C', note: 'Full hydrogenation.' },
  { from: 'alkyne', to: 'ketone', reagent: 'H₂O, H₂SO₄, HgSO₄', note: 'Markovnikov hydration via the enol (terminal alkynes give methyl ketones).' },
  { from: 'alkyne', to: 'aldehyde', reagent: '1. Sia₂BH or 9-BBN  2. H₂O₂, NaOH', note: 'Anti-Markovnikov hydration of a terminal alkyne.' },
  { from: 'haloalkane', to: 'alkene', reagent: 'KOtBu (bulky base), heat', note: 'E2 elimination; use ethanolic KOH for the Zaitsev product.' },
  { from: 'alkene', to: 'haloalkane', reagent: 'HBr (Markovnikov) or HBr, ROOR (anti-Markovnikov)', note: 'Hydrohalogenation.' },
  { from: 'alkene', to: 'alcohol2', reagent: 'H₂O, H₂SO₄ (or 1. Hg(OAc)₂, H₂O  2. NaBH₄)', note: 'Markovnikov hydration; oxymercuration avoids rearrangement.' },
  { from: 'alkene', to: 'alcohol1', reagent: '1. BH₃·THF  2. H₂O₂, NaOH', note: 'Hydroboration–oxidation: anti-Markovnikov, syn addition (terminal alkenes).' },
  { from: 'alkene', to: 'epoxide', reagent: 'mCPBA', note: 'Peroxyacid epoxidation, syn, stereospecific.' },
  { from: 'alkene', to: 'diol', reagent: 'OsO₄ then NaHSO₃ (or cold dilute KMnO₄, OH⁻)', note: 'Syn dihydroxylation.' },
  { from: 'epoxide', to: 'diol', reagent: 'H₃O⁺', note: 'Acid ring opening gives the anti diol.' },
  { from: 'diol', to: 'aldehyde', reagent: 'NaIO₄ (or Pb(OAc)₄)', note: 'Oxidative cleavage of the C–C bond between the two OH groups (gives two carbonyls).' },
  { from: 'alkene', to: 'aldehyde', reagent: '1. O₃  2. Me₂S (or Zn / H₂O)', note: 'Ozonolysis cleaves the double bond into carbonyls.' },
  { from: 'alkene', to: 'ketone', reagent: '1. O₃  2. Me₂S', note: 'Ozonolysis of a disubstituted alkene end gives a ketone.' },
  { from: 'alcohol1', to: 'haloalkane', reagent: 'SOCl₂ (or PBr₃)', note: 'SN2-type conversion with inversion at stereocentres.' },
  { from: 'alcohol2', to: 'haloalkane', reagent: 'PBr₃ or SOCl₂, pyridine', note: 'Inversion of configuration.' },
  { from: 'alcohol3', to: 'haloalkane', reagent: 'conc. HCl or HBr', note: 'SN1; carbocation may rearrange.' },
  { from: 'haloalkane', to: 'alcohol1', reagent: 'NaOH (aq), heat', note: 'SN2 for primary halides; elimination competes with hindered ones.' },
  { from: 'haloalkane', to: 'ether', reagent: 'NaOR′ (Williamson synthesis)', note: 'SN2 — use the less hindered halide.' },
  { from: 'haloalkane', to: 'nitrile', reagent: 'NaCN, DMSO', note: 'SN2; adds one carbon to the chain.' },
  { from: 'haloalkane', to: 'amine', reagent: '1. NaN₃  2. LiAlH₄ (or H₂, Pd/C)', note: 'Azide route avoids over-alkylation (better than NH₃).' },
  { from: 'haloalkane', to: 'grignard', reagent: 'Mg, dry ether', note: 'Strictly anhydrous; reverses the polarity of carbon.' },
  { from: 'haloalkane', to: 'alkane', reagent: 'LiAlH₄ (or Zn / H⁺)', note: 'Reduction of the C–X bond.' },
  { from: 'alcohol1', to: 'aldehyde', reagent: 'PCC, CH₂Cl₂ (or Swern, DMP)', note: 'Mild oxidation, stops at the aldehyde.' },
  { from: 'alcohol1', to: 'acid', reagent: 'KMnO₄ or Jones (CrO₃, H₂SO₄, acetone)', note: 'Strong oxidation all the way to the carboxylic acid.' },
  { from: 'alcohol2', to: 'ketone', reagent: 'PCC, Jones reagent or Swern', note: 'Oxidation of a secondary alcohol.' },
  { from: 'aldehyde', to: 'alcohol1', reagent: 'NaBH₄, MeOH (or LiAlH₄)', note: 'Hydride reduction.' },
  { from: 'ketone', to: 'alcohol2', reagent: 'NaBH₄, MeOH (or LiAlH₄)', note: 'Hydride reduction (racemic unless chiral catalyst).' },
  { from: 'alcohol2', to: 'alkene', reagent: 'conc. H₂SO₄ (or H₃PO₄), heat', note: 'E1 dehydration (Zaitsev); rearrangements possible.' },
  { from: 'alcohol1', to: 'alkene', reagent: 'conc. H₂SO₄, 170 °C', note: 'Dehydration; gentler heat gives ether.' },
  { from: 'aldehyde', to: 'acid', reagent: 'KMnO₄ or Ag₂O (Tollens) or Jones', note: 'Easy oxidation.' },
  { from: 'aldehyde', to: 'alcohol2', reagent: '1. R′MgBr  2. H₃O⁺', note: 'Grignard addition builds a new C–C bond.' },
  { from: 'ketone', to: 'alcohol3', reagent: '1. R′MgBr  2. H₃O⁺', note: 'Grignard addition to a ketone.' },
  { from: 'aldehyde', to: 'amine', reagent: 'NH₃, NaBH₃CN (reductive amination)', note: 'One-pot imine formation and reduction.' },
  { from: 'ketone', to: 'amine', reagent: 'NH₃, NaBH₃CN (reductive amination)', note: 'Gives a primary amine.' },
  { from: 'aldehyde', to: 'alkene', reagent: 'Ph₃P=CHR (Wittig reaction)', note: 'Forms the C=C bond at the carbonyl carbon.' },
  { from: 'ketone', to: 'alkene', reagent: 'Ph₃P=CHR (Wittig reaction)', note: 'Forms the C=C bond at the carbonyl carbon.' },
  { from: 'aldehyde', to: 'nitrile', reagent: '1. NH₂OH  2. Ac₂O', note: 'Oxime formation then dehydration.' },
  { from: 'grignard', to: 'alcohol1', reagent: '1. H₂C=O  2. H₃O⁺', note: 'Adds one carbon as a primary alcohol.' },
  { from: 'grignard', to: 'acid', reagent: '1. CO₂  2. H₃O⁺', note: 'Carboxylation of a Grignard.' },
  { from: 'grignard', to: 'alkane', reagent: 'H₂O (or any acid)', note: 'Protonation — why the Grignard must be kept dry.' },
  { from: 'acid', to: 'acylchloride', reagent: 'SOCl₂ (or oxalyl chloride)', note: 'Activates the acid for nucleophilic substitution.' },
  { from: 'acid', to: 'ester', reagent: 'R′OH, H₂SO₄ (Fischer esterification)', note: 'Equilibrium; use excess alcohol or remove water.' },
  { from: 'acylchloride', to: 'ester', reagent: 'R′OH, pyridine', note: 'Fast and irreversible.' },
  { from: 'acylchloride', to: 'amide', reagent: 'NH₃ (or R′NH₂), 2 equiv.', note: 'Fast; the extra base mops up HCl.' },
  { from: 'acylchloride', to: 'acid', reagent: 'H₂O', note: 'Hydrolysis.' },
  { from: 'acylchloride', to: 'ketone', reagent: 'R′₂CuLi (Gilman)', note: 'Stops at the ketone, unlike Grignards.' },
  { from: 'ester', to: 'acid', reagent: '1. NaOH, H₂O  2. H₃O⁺ (saponification)', note: 'Irreversible hydrolysis.' },
  { from: 'ester', to: 'alcohol1', reagent: '1. LiAlH₄  2. H₃O⁺', note: 'Reduces the ester to a primary alcohol (plus the alcohol part).' },
  { from: 'ester', to: 'alcohol3', reagent: '1. 2 R′MgBr  2. H₃O⁺', note: 'Double Grignard addition gives a tertiary alcohol.' },
  { from: 'ester', to: 'amide', reagent: 'NH₃, heat', note: 'Aminolysis.' },
  { from: 'acid', to: 'alcohol1', reagent: '1. LiAlH₄  2. H₃O⁺ (or BH₃·THF)', note: 'Full reduction.' },
  { from: 'acid', to: 'amide', reagent: 'SOCl₂ then NH₃ (or DCC, amine)', note: 'Coupling via an activated intermediate.' },
  { from: 'amide', to: 'amine', reagent: 'LiAlH₄, then H₂O', note: 'Reduces C=O to CH₂ (keeps the carbon count).' },
  { from: 'amide', to: 'acid', reagent: 'H₃O⁺, heat (or NaOH, heat)', note: 'Hydrolysis needs forcing conditions.' },
  { from: 'amide', to: 'amine', reagent: 'Br₂, NaOH (Hofmann rearrangement)', note: 'Loses one carbon: RCONH₂ → RNH₂.' },
  { from: 'nitrile', to: 'acid', reagent: 'H₃O⁺, heat (or NaOH, then H₃O⁺)', note: 'Hydrolysis through the amide.' },
  { from: 'nitrile', to: 'amine', reagent: '1. LiAlH₄  2. H₂O (or H₂, Raney Ni)', note: 'Gives a primary amine with CH₂NH₂.' },
  { from: 'nitrile', to: 'aldehyde', reagent: '1. DIBAL-H, −78 °C  2. H₂O', note: 'Stops at the imine → aldehyde.' },
  { from: 'nitrile', to: 'ketone', reagent: '1. R′MgBr  2. H₃O⁺', note: 'Grignard adds once to the nitrile.' },
  { from: 'arene', to: 'nitroarene', reagent: 'HNO₃, H₂SO₄', note: 'Electrophilic aromatic nitration.' },
  { from: 'arene', to: 'arylhalide', reagent: 'Br₂, FeBr₃ (or Cl₂, AlCl₃)', note: 'Electrophilic aromatic halogenation.' },
  { from: 'arene', to: 'ketone', reagent: 'RCOCl, AlCl₃ (Friedel–Crafts acylation)', note: 'No rearrangement and no polyacylation.' },
  { from: 'nitroarene', to: 'arylamine', reagent: 'Sn / HCl, then NaOH (or H₂, Pd/C)', note: 'Classic route to aniline.' },
  { from: 'arylamine', to: 'arylhalide', reagent: '1. NaNO₂, HCl, 0 °C  2. CuBr (Sandmeyer)', note: 'Diazonium salts allow substitutions not possible directly.' },
  { from: 'arylhalide', to: 'arene', reagent: 'Pd-catalysed coupling (Suzuki: ArB(OH)₂, Pd, base)', note: 'Builds a biaryl; many variants (Heck, Sonogashira).' },
  { from: 'epoxide', to: 'alcohol2', reagent: '1. R′MgBr  2. H₃O⁺', note: 'Attack at the less hindered carbon; adds two carbons (with ethylene oxide).' },
  { from: 'ether', to: 'alcohol1', reagent: 'HBr (excess), heat', note: 'Ether cleavage.' },
  { from: 'alkyne', to: 'haloalkane', reagent: 'HBr (2 equiv.)', note: 'Double addition gives a geminal dihalide.' },
  { from: 'haloalkane', to: 'alkyne', reagent: 'NaNH₂ (2 equiv.) from a vicinal dihalide', note: 'Double dehydrohalogenation.' },
  { from: 'diol', to: 'ketone', reagent: 'H₃O⁺ (pinacol rearrangement)', note: 'For tertiary diols: skeleton rearranges.' },
];
const key = (a: string, b: string) => `${a}>${b}`;
/** Breadth-first search for the shortest routes between two functional groups (up to `limit` routes of `maxSteps`). */
export function findRoutes(from: string, to: string, maxSteps = 4, limit = 6): Step[][] {
  if (from === to) return []; const routes: Step[][] = []; const q: { at: string; path: Step[] }[] = [{ at: from, path: [] }];
  while (q.length && routes.length < limit) { const { at, path } = q.shift()!; if (path.length >= maxSteps) continue; for (const s of STEPS.filter(x => x.from === at)) { if (path.some(p => p.from === s.to || p.to === s.to) || s.to === from) continue; const next = [...path, s]; if (s.to === to) routes.push(next); else q.push({ at: s.to, path: next }); } }
  return routes.sort((a, b) => a.length - b.length);
}
export const stepsFrom = (g: string) => STEPS.filter(s => s.from === g), stepsTo = (g: string) => STEPS.filter(s => s.to === g);
export const NAMED: { name: string; what: string; reagents: string; example: string }[] = [
  { name: 'Grignard reaction', what: 'Carbon nucleophile adds to C=O, forming a new C–C bond', reagents: 'RMgX, then H₃O⁺', example: 'CH₃MgBr + CH₃CHO → CH₃CH(OH)CH₃' }, { name: 'Wittig reaction', what: 'Aldehyde/ketone → alkene', reagents: 'Ph₃P=CHR', example: 'PhCHO + Ph₃P=CH₂ → PhCH=CH₂' }, { name: 'Aldol condensation', what: 'Enolate adds to a carbonyl, then loses water (α,β-unsaturated carbonyl)', reagents: 'NaOH (or LDA), heat', example: '2 CH₃CHO → CH₃CH=CHCHO' }, { name: 'Diels–Alder reaction', what: '[4+2] cycloaddition of a diene and an alkene (dienophile) forming a cyclohexene', reagents: 'heat', example: 'butadiene + maleic anhydride → cyclohexene adduct' }, { name: 'Friedel–Crafts acylation', what: 'Ring C–H → ring C–C(=O)R', reagents: 'RCOCl, AlCl₃', example: 'benzene + CH₃COCl → acetophenone' }, { name: 'Williamson ether synthesis', what: 'Alkoxide + primary halide → ether', reagents: 'RO⁻, R′X', example: 'EtONa + CH₃I → EtOMe' }, { name: 'Fischer esterification', what: 'Acid + alcohol ⇌ ester + water', reagents: 'H₂SO₄ (cat.), heat', example: 'CH₃COOH + EtOH → CH₃COOEt' }, { name: 'Claisen condensation', what: 'Two esters → β-keto ester', reagents: 'NaOEt', example: '2 CH₃COOEt → CH₃COCH₂COOEt' }, { name: 'Michael addition', what: 'Nucleophile adds 1,4 to an α,β-unsaturated carbonyl', reagents: 'enolate or amine, base', example: 'malonate + methyl vinyl ketone' }, { name: 'Suzuki coupling', what: 'Aryl halide + boronic acid → biaryl', reagents: 'Pd(PPh₃)₄, base', example: 'PhBr + PhB(OH)₂ → biphenyl' }, { name: 'Heck reaction', what: 'Aryl halide + alkene → substituted alkene', reagents: 'Pd(OAc)₂, base', example: 'PhI + CH₂=CHCO₂Me → PhCH=CHCO₂Me' }, { name: 'Sonogashira coupling', what: 'Aryl halide + terminal alkyne → aryl alkyne', reagents: 'Pd, CuI, amine base', example: 'PhI + HC≡CR → PhC≡CR' }, { name: 'Sandmeyer reaction', what: 'Aryl diazonium → aryl halide/nitrile', reagents: 'CuX', example: 'ArN₂⁺ + CuBr → ArBr' }, { name: 'Hofmann rearrangement', what: 'Amide → amine with one fewer carbon', reagents: 'Br₂, NaOH', example: 'RCONH₂ → RNH₂' }, { name: 'Baeyer–Villiger oxidation', what: 'Ketone → ester', reagents: 'mCPBA', example: 'cyclohexanone → ε-caprolactone' }, { name: 'Cannizzaro reaction', what: 'Non-enolisable aldehyde disproportionates into acid and alcohol', reagents: 'conc. NaOH', example: '2 PhCHO → PhCOO⁻ + PhCH₂OH' }, { name: 'Clemmensen / Wolff–Kishner', what: 'C=O → CH₂', reagents: 'Zn(Hg), HCl / N₂H₄, KOH', example: 'PhCOCH₃ → PhCH₂CH₃' }, { name: 'Gabriel synthesis', what: 'Primary amine from a primary halide without over-alkylation', reagents: 'potassium phthalimide, then N₂H₄', example: 'RBr → RNH₂' }, { name: 'Swern oxidation', what: 'Alcohol → aldehyde/ketone, mild', reagents: '(COCl)₂, DMSO, Et₃N, −78 °C', example: 'RCH₂OH → RCHO' }, { name: 'Robinson annulation', what: 'Michael addition then aldol: builds a six-membered ring', reagents: 'base', example: 'cyclohexanone + MVK → octalone' },
];
// ── Mechanisms ──
/** `added` lists reagents introduced at this step (e.g. acid for work-up), so atom balance can be checked. */
export interface MechStep { smiles: string[]; title: string; text: string; added?: string[] }
export interface Mechanism { id: string; name: string; type: string; summary: string; steps: MechStep[] }
export const MECHANISMS: Mechanism[] = [
  // Every mechanism is atom- and charge-balanced between its first and last step (checked in tests); intermediate
  // steps may leave out spectator ions to keep the drawing readable.
  { id: 'sn2', name: 'SN2 — bimolecular nucleophilic substitution', type: 'Substitution', summary: 'One concerted step: the nucleophile attacks from the back as the leaving group leaves, so a stereocentre is inverted (Walden inversion). Fastest for methyl > primary > secondary; needs a good nucleophile and a polar aprotic solvent.', steps: [
    { smiles: ['[OH-]', 'C[C@@H](Br)CC'], title: 'Reactants', text: 'Hydroxide (nucleophile) and (R)-2-bromobutane. The C–Br bond is polarised, making the carbon δ+.' },
    { smiles: ['[OH-].C[C@@H](Br)CC'], title: 'Backside attack', text: 'A lone pair on oxygen attacks the carbon from the side opposite bromine (180°) while the C–Br bond starts to break. Both partners are in the single, five-coordinate transition state [HO···C···Br]⁻, so rate = k[RX][OH⁻].' },
    { smiles: ['C[C@H](O)CC', '[Br-]'], title: 'Products — configuration inverted', text: 'The C–O bond forms as Br⁻ leaves and the other three groups flip like an umbrella in the wind: (R)-2-bromobutane gives (S)-butan-2-ol.' },
  ] },
  { id: 'sn1', name: 'SN1 — unimolecular nucleophilic substitution', type: 'Substitution', summary: 'Two steps through a carbocation: slow ionisation, then fast capture by the nucleophile. A stereocentre is (mostly) racemised; favoured for tertiary substrates in polar protic solvents, and rearrangements are possible.', steps: [
    { smiles: ['CC(C)(C)Br', 'O', 'O'], title: 'Substrate in water', text: 'tert-Butyl bromide — a tertiary halide that ionises to a stable carbocation — in water, which is both solvent and nucleophile.' },
    { smiles: ['C[C+](C)C', '[Br-]'], title: 'Ionisation (slow, rate-determining)', text: 'The C–Br bond breaks heterolytically to give the planar tert-butyl cation and bromide. Only the substrate is involved: rate = k[RX].' },
    { smiles: ['C[C+](C)C.O'], title: 'Nucleophilic capture', text: 'Water attacks the empty p orbital from either face — this is why a chiral centre is racemised.' },
    { smiles: ['CC(C)(C)[OH2+]'], title: 'Oxonium ion', text: 'The first product is the protonated alcohol.' },
    { smiles: ['CC(C)(C)O', '[OH3+]', '[Br-]'], title: 'Deprotonation', text: 'A second water molecule removes the proton, giving tert-butanol and H₃O⁺ (HBr overall).' },
  ] },
  { id: 'e2', name: 'E2 — bimolecular elimination', type: 'Elimination', summary: 'A strong base removes a β-hydrogen while the leaving group departs, in one step; H and the leaving group must be anti-periplanar. Small bases give the more substituted (Zaitsev) alkene, bulky bases the less substituted (Hofmann) one.', steps: [
    { smiles: ['CCC(C)Br', '[OH-]'], title: 'Reactants', text: '2-Bromobutane and a strong base (hydroxide or ethoxide).' },
    { smiles: ['CCC(C)Br.[OH-]'], title: 'Concerted, anti-periplanar elimination', text: 'The base pulls a β-hydrogen from C3, the C–H electrons form the C=C π bond and Br⁻ leaves, all at once. H and Br sit anti-periplanar (dihedral 180°); rate = k[RX][base].' },
    { smiles: ['C/C=C/C', 'O', '[Br-]'], title: 'Products', text: '(E)-But-2-ene is the major product (Zaitsev, more substituted and trans); (Z)-but-2-ene and but-1-ene (Hofmann) are minor. Water and bromide are by-products.' },
  ] },
  { id: 'e1', name: 'E1 — unimolecular elimination', type: 'Elimination', summary: 'Shares the carbocation of SN1; a weak base then removes a β-hydrogen. Competes with SN1 and is favoured by heat.', steps: [
    { smiles: ['CC(C)(C)Br', 'O'], title: 'Substrate', text: 'tert-Butyl bromide in a polar protic solvent (water).' },
    { smiles: ['C[C+](C)C', '[Br-]'], title: 'Ionisation (slow)', text: 'Loss of bromide gives the tertiary carbocation; rate = k[RX].' },
    { smiles: ['C=C(C)C', '[OH3+]', '[Br-]'], title: 'β-Deprotonation', text: 'A solvent molecule removes a proton from a carbon next to C⁺; those electrons form the C=C bond, giving 2-methylpropene.' },
  ] },
  { id: 'carbonyl', name: 'Nucleophilic addition to a carbonyl (hydride reduction)', type: 'Addition', summary: 'A nucleophile attacks the electrophilic carbonyl carbon, the π electrons move onto oxygen to give an alkoxide, and work-up protonates it.', steps: [
    { smiles: ['CC(C)=O', '[H-]', 'O'], title: 'Reactants', text: 'Acetone, a hydride donor (NaBH₄ delivers H⁻) and water for the work-up.' },
    { smiles: ['CC(C)=O.[H-]'], title: 'Hydride attack', text: 'H⁻ adds to the carbonyl carbon at the Bürgi–Dunitz angle (~107°); the C=O π bond breaks toward oxygen.' },
    { smiles: ['CC([O-])C', 'O'], title: 'Alkoxide', text: 'A tetrahedral alkoxide intermediate forms.' },
    { smiles: ['CC(O)C', '[OH-]'], title: 'Protonation', text: 'Water (or dilute acid) protonates oxygen to give propan-2-ol.' },
  ] },
  { id: 'esterification', name: 'Fischer esterification', type: 'Acyl substitution', summary: 'Acid-catalysed equilibrium between a carboxylic acid and an alcohol: protonate, add, deprotonate, protonate, eliminate, deprotonate (PADPED). Excess alcohol or removing water drives it to the ester.', steps: [
    { smiles: ['CC(=O)O', 'CO', '[H+]'], title: 'Reactants', text: 'Acetic acid and methanol with a catalytic strong acid (H₂SO₄).' },
    { smiles: ['CC(=[OH+])O', 'CO'], title: '1. Protonate the carbonyl', text: 'Protonating the carbonyl oxygen makes the carbon much more electrophilic.' },
    { smiles: ['CC(O)(O)[OH+]C'], title: '2. Add the alcohol', text: 'Methanol’s oxygen attacks the carbonyl carbon, giving a protonated tetrahedral intermediate.' },
    { smiles: ['CC(O)(O)OC', '[H+]'], title: '3. Deprotonate', text: 'Loss of H⁺ from the methoxy oxygen gives the neutral tetrahedral intermediate.' },
    { smiles: ['CC(O)([OH2+])OC'], title: '4. Protonate an OH', text: 'Protonating one hydroxyl turns it into –OH₂⁺, a good leaving group (water).' },
    { smiles: ['CC(=[OH+])OC', 'O'], title: '5. Eliminate water', text: 'The remaining OH pushes electrons in, re-forming C=O and expelling water: the protonated ester.' },
    { smiles: ['CC(=O)OC', 'O', '[H+]'], title: '6. Deprotonate', text: 'Loss of H⁺ gives methyl acetate and regenerates the acid catalyst.' },
  ] },
  { id: 'eas', name: 'Electrophilic aromatic substitution (nitration)', type: 'Aromatic substitution', summary: 'The aromatic ring attacks an electrophile, giving a resonance-stabilised arenium (Wheland) ion; loss of H⁺ restores aromaticity.', steps: [
    { smiles: ['c1ccccc1', 'O=[N+]=O'], title: 'Benzene and the nitronium ion', text: 'Concentrated HNO₃ and H₂SO₄ generate the nitronium ion NO₂⁺ (HNO₃ + 2 H₂SO₄ → NO₂⁺ + H₃O⁺ + 2 HSO₄⁻), a powerful electrophile.' },
    { smiles: ['c1ccccc1.O=[N+]=O'], title: 'Attack by the ring (slow)', text: 'Two π electrons of benzene attack nitrogen, forming a C–N bond; aromaticity is lost in this rate-determining step.' },
    { smiles: ['[O-][N+](=O)C1C=CC=C[CH+]1'], title: 'Arenium (Wheland) ion', text: 'The positive charge is delocalised over the two carbons ortho and the one para to the new C–N bond.' },
    { smiles: ['[O-][N+](=O)c1ccccc1', '[H+]'], title: 'Loss of H⁺ (fast)', text: 'A base (HSO₄⁻ or water) removes the proton from the sp³ carbon, restoring aromaticity: nitrobenzene.' },
  ] },
  { id: 'dielsalder', name: 'Diels–Alder reaction', type: 'Cycloaddition', summary: 'A concerted [4+2] cycloaddition between a conjugated diene (s-cis) and a dienophile, forming two σ bonds and a cyclohexene ring; stereospecific (suprafacial on both components).', steps: [
    { smiles: ['C=CC=C', 'C=C'], title: 'Reactants', text: 'Buta-1,3-diene (4π electrons) and ethene (2π electrons).' },
    { smiles: ['C=CC=C.C=C'], title: 'Concerted approach', text: 'The diene adopts the s-cis conformation and the two components overlap face to face; three π bonds shift together through a cyclic six-electron (aromatic) transition state.' },
    { smiles: ['C1=CCCCC1'], title: 'Cyclohexene', text: 'Two new C–C σ bonds form and a new π bond appears between the central diene carbons.' },
  ] },
  { id: 'aldol', name: 'Aldol addition and condensation', type: 'Addition', summary: 'An enolate adds to a second carbonyl giving a β-hydroxy carbonyl (the aldol); on heating it dehydrates (E1cB) to an α,β-unsaturated carbonyl.', steps: [
    { smiles: ['CC=O', 'CC=O', '[OH-]'], title: 'Reactants', text: 'Two molecules of acetaldehyde with hydroxide base.' },
    { smiles: ['[CH2-]C=O', 'O', 'CC=O'], title: 'Enolate formation', text: 'Hydroxide removes an α-hydrogen, giving a resonance-stabilised enolate (negative charge shared by the α-carbon and oxygen).' },
    { smiles: ['CC([O-])CC=O', 'O'], title: 'Nucleophilic attack', text: 'The enolate carbon attacks the carbonyl carbon of the second acetaldehyde, forming a C–C bond and an alkoxide.' },
    { smiles: ['CC(O)CC=O', '[OH-]'], title: 'Protonation — the aldol', text: 'Water protonates the alkoxide: 3-hydroxybutanal, regenerating hydroxide.' },
    { smiles: ['C/C=C/C=O', 'O', '[OH-]'], title: 'Dehydration (heat, E1cB)', text: 'Deprotonation at the α-carbon and loss of hydroxide give (E)-but-2-enal (crotonaldehyde), stabilised by conjugation.' },
  ] },
  { id: 'grignard', name: 'Grignard addition to a ketone', type: 'Addition', summary: 'The carbanion-like carbon of a Grignard reagent attacks a carbonyl; acidic work-up gives the alcohol. Requires dry ether — water destroys the reagent.', steps: [
    { smiles: ['C[Mg]Br', 'CC(C)=O'], title: 'Reactants', text: 'Methylmagnesium bromide and acetone in dry diethyl ether.' },
    { smiles: ['C[Mg]Br.CC(C)=O'], title: 'Coordination and C–C bond formation', text: 'Magnesium coordinates to the carbonyl oxygen, activating it, and the methyl group is delivered to the carbon through a four-centre transition state.' },
    { smiles: ['CC(C)(C)O[Mg]Br', '[OH3+]'], added: ['[OH3+]'], title: 'Magnesium alkoxide', text: 'The new C–C bond is formed; the oxygen carries MgBr. Dilute acid is then added.' },
    { smiles: ['CC(C)(C)O', '[Mg+2]', '[Br-]', 'O'], title: 'Acidic work-up', text: 'H₃O⁺ protonates the alkoxide to give 2-methylpropan-2-ol (tert-butanol).' },
  ] },
  { id: 'hbr', name: 'Electrophilic addition of HBr (Markovnikov)', type: 'Addition', summary: 'An alkene’s π bond takes a proton to form the more stable carbocation, which bromide then captures — so H goes to the carbon that already has more hydrogens (Markovnikov’s rule).', steps: [
    { smiles: ['CC=C', 'Br'], title: 'Reactants', text: 'Propene and hydrogen bromide.' },
    { smiles: ['C[CH+]C', '[Br-]'], title: 'Protonation (slow)', text: 'The π electrons bond to H⁺ on the terminal carbon, giving the secondary carbocation — more stable than the primary alternative.' },
    { smiles: ['CC(Br)C'], title: 'Bromide capture', text: 'Bromide attacks the carbocation: 2-bromopropane is the Markovnikov product.' },
  ] },
  { id: 'br2', name: 'Bromination of an alkene (anti addition)', type: 'Addition', summary: 'Bromine forms a three-membered bromonium ion; bromide opens it from the opposite face, so the two bromines end up anti (trans).', steps: [
    { smiles: ['C1=CCCCC1', 'BrBr'], title: 'Reactants', text: 'Cyclohexene and bromine (the red-brown colour disappears — a classic test for C=C).' },
    { smiles: ['C1CCC2[Br+]C2C1', '[Br-]'], title: 'Bromonium ion', text: 'The π bond attacks one Br, which forms a bridge to both carbons while Br⁻ leaves.' },
    { smiles: ['Br[C@@H]1CCCC[C@H]1Br'], title: 'Anti opening', text: 'Br⁻ attacks from the face opposite the bridge, giving trans-1,2-dibromocyclohexane (formed as a racemate; the (1R,2R) enantiomer is drawn).' },
  ] },
  { id: 'dehydration', name: 'Acid-catalysed dehydration of an alcohol (E1)', type: 'Elimination', summary: 'Protonation turns –OH into a good leaving group; water leaves to give a carbocation, and loss of a β-proton gives the alkene. Heat drives the equilibrium.', steps: [
    { smiles: ['CC(C)(C)O', '[OH3+]'], title: 'Reactants', text: 'tert-Butanol with concentrated H₂SO₄ or H₃PO₄, heated.' },
    { smiles: ['CC(C)(C)[OH2+]', 'O'], title: 'Protonate the OH', text: 'The hydroxyl oxygen takes a proton, turning –OH into –OH₂⁺.' },
    { smiles: ['C[C+](C)C', 'O', 'O'], title: 'Loss of water (slow)', text: 'Water leaves, giving the tertiary carbocation.' },
    { smiles: ['C=C(C)C', '[OH3+]', 'O'], title: 'Loss of a β-proton', text: 'Water removes a β-hydrogen, forming 2-methylpropene and regenerating the acid catalyst.' },
  ] },
  { id: 'williamson', name: 'Williamson ether synthesis', type: 'Substitution', summary: 'An alkoxide displaces a halide from a primary (or methyl) alkyl halide by SN2. Tertiary halides give elimination instead.', steps: [
    { smiles: ['CC[O-]', 'CI'], title: 'Reactants', text: 'Sodium ethoxide and iodomethane (made from ethanol with Na or NaH).' },
    { smiles: ['CC[O-].CI'], title: 'Backside attack (SN2)', text: 'The ethoxide oxygen attacks the methyl carbon opposite iodine in one concerted step.' },
    { smiles: ['CCOC', '[I-]'], title: 'Products', text: 'Ethyl methyl ether (methoxyethane) and iodide.' },
  ] },
  { id: 'saponification', name: 'Saponification (base hydrolysis of an ester)', type: 'Acyl substitution', summary: 'Hydroxide adds to the ester carbonyl, the tetrahedral intermediate expels the alkoxide, and a final proton transfer to the alkoxide makes the reaction irreversible.', steps: [
    { smiles: ['CC(=O)OC', '[OH-]'], title: 'Reactants', text: 'Methyl acetate and hydroxide (NaOH, water).' },
    { smiles: ['CC([O-])(O)OC'], title: 'Addition', text: 'Hydroxide attacks the carbonyl carbon, giving a tetrahedral alkoxide intermediate.' },
    { smiles: ['CC(=O)O', '[O-]C'], title: 'Elimination of methoxide', text: 'The C=O re-forms and methoxide leaves, giving acetic acid.' },
    { smiles: ['CC(=O)[O-]', 'CO'], title: 'Irreversible proton transfer', text: 'Methoxide deprotonates the acid: acetate and methanol. Acidify afterwards to isolate acetic acid.' },
  ] },
  { id: 'imine', name: 'Imine formation (amine + ketone)', type: 'Addition', summary: 'A primary amine adds to a carbonyl; the carbinolamine loses water under mild acid catalysis (best near pH 4–5) to give an imine (Schiff base).', steps: [
    { smiles: ['CC(C)=O', 'CN', '[H+]'], title: 'Reactants', text: 'Acetone and methylamine with a little acid.' },
    { smiles: ['CC(C)(O)NC', '[H+]'], title: 'Addition → carbinolamine', text: 'The amine nitrogen attacks the carbonyl carbon; proton transfers give the neutral carbinolamine.' },
    { smiles: ['CC(C)([OH2+])NC'], title: 'Protonate the OH', text: 'Acid protonates the hydroxyl, making it a good leaving group.' },
    { smiles: ['CC(C)=[NH+]C', 'O'], title: 'Loss of water → iminium ion', text: 'The nitrogen lone pair pushes out water, forming a C=N⁺ double bond.' },
    { smiles: ['CC(C)=NC', 'O', '[H+]'], title: 'Deprotonate → imine', text: 'Loss of the N–H proton gives N-methylpropan-2-imine and regenerates the acid.' },
  ] },
  { id: 'friedelcrafts', name: 'Friedel–Crafts acylation', type: 'Aromatic substitution', summary: 'AlCl₃ pulls chloride from an acyl chloride to give an acylium ion, which benzene attacks; loss of H⁺ gives an aryl ketone. No rearrangement and no over-acylation.', steps: [
    { smiles: ['c1ccccc1', 'CC(=O)Cl', 'Cl[Al](Cl)Cl'], title: 'Reactants', text: 'Benzene, acetyl chloride and the Lewis acid aluminium chloride.' },
    { smiles: ['c1ccccc1', 'CC#[O+]', 'Cl[Al-](Cl)(Cl)Cl'], title: 'Acylium ion', text: 'AlCl₃ takes chloride, giving AlCl₄⁻ and the resonance-stabilised acylium ion CH₃C≡O⁺.' },
    { smiles: ['CC(=O)C1C=CC=C[CH+]1', 'Cl[Al-](Cl)(Cl)Cl'], title: 'Arenium ion', text: 'The π system of benzene attacks the acylium carbon, giving a delocalised arenium ion.' },
    { smiles: ['CC(=O)c1ccccc1', 'Cl', 'Cl[Al](Cl)Cl'], title: 'Loss of H⁺', text: 'AlCl₄⁻ removes the proton, restoring aromaticity: acetophenone, HCl and AlCl₃. (In practice the ketone binds AlCl₃, so a full equivalent is used and water work-up frees the product.)' },
  ] },
  { id: 'wittig', name: 'Wittig reaction', type: 'Addition', summary: 'A phosphorus ylide converts a carbonyl into an alkene through a four-membered oxaphosphetane; the strong P=O bond formed in triphenylphosphine oxide drives the reaction.', steps: [
    { smiles: ['C=P(c1ccccc1)(c1ccccc1)c1ccccc1', 'CC(C)=O'], title: 'Reactants', text: 'Methylenetriphenylphosphorane (an ylide, Ph₃P=CH₂ ↔ Ph₃P⁺–CH₂⁻) and acetone.' },
    { smiles: ['CC1(C)CP(c2ccccc2)(c2ccccc2)(c2ccccc2)O1'], title: 'Oxaphosphetane', text: 'The ylide carbon and the carbonyl undergo a [2+2] cycloaddition, forming a four-membered P–C–C–O ring.' },
    { smiles: ['C=C(C)C', 'O=P(c1ccccc1)(c1ccccc1)c1ccccc1'], title: 'Ring breaks', text: 'The ring fragments to 2-methylpropene and triphenylphosphine oxide.' },
  ] },
];
void key;
