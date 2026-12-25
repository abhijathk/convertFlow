// Periodic table data. Atomic weights follow IUPAC (abridged); first ionisation energies follow the NIST Atomic Spectra
// Database; other properties are standard reference values (checked 25 Dec 2026; superheavy values are predictions).
// Line: Z|symbol|name|atomic weight|electronegativity (Pauling)|melting K|boiling K|density g/cm³ (STP; gases g/L)|atomic radius pm|first ionisation eV
const RAW = `
1|H|Hydrogen|1.008|2.20|14.01|20.28|0.0899|53|13.598
2|He|Helium|4.0026|0|0.95|4.22|0.1785|31|24.587
3|Li|Lithium|6.94|0.98|453.65|1615|0.534|167|5.392
4|Be|Beryllium|9.0122|1.57|1560|2742|1.85|112|9.323
5|B|Boron|10.81|2.04|2349|4200|2.34|87|8.298
6|C|Carbon|12.011|2.55|3915|3915|2.267|67|11.260
7|N|Nitrogen|14.007|3.04|63.15|77.36|1.2506|56|14.534
8|O|Oxygen|15.999|3.44|54.36|90.20|1.429|48|13.618
9|F|Fluorine|18.998|3.98|53.53|85.03|1.696|42|17.423
10|Ne|Neon|20.180|0|24.56|27.07|0.9002|38|21.565
11|Na|Sodium|22.990|0.93|370.87|1156|0.971|190|5.139
12|Mg|Magnesium|24.305|1.31|923|1363|1.738|145|7.646
13|Al|Aluminium|26.982|1.61|933.47|2792|2.70|118|5.986
14|Si|Silicon|28.085|1.90|1687|3538|2.329|111|8.152
15|P|Phosphorus|30.974|2.19|317.3|550|1.82|98|10.487
16|S|Sulfur|32.06|2.58|388.36|717.87|2.067|88|10.360
17|Cl|Chlorine|35.45|3.16|171.6|239.11|3.214|79|12.968
18|Ar|Argon|39.948|0|83.80|87.30|1.784|71|15.760
19|K|Potassium|39.098|0.82|336.53|1032|0.862|243|4.341
20|Ca|Calcium|40.078|1.00|1115|1757|1.55|194|6.113
21|Sc|Scandium|44.956|1.36|1814|3109|2.989|184|6.561
22|Ti|Titanium|47.867|1.54|1941|3560|4.54|176|6.828
23|V|Vanadium|50.942|1.63|2183|3680|6.11|171|6.746
24|Cr|Chromium|51.996|1.66|2180|2944|7.15|166|6.767
25|Mn|Manganese|54.938|1.55|1519|2334|7.44|161|7.434
26|Fe|Iron|55.845|1.83|1811|3134|7.874|156|7.902
27|Co|Cobalt|58.933|1.88|1768|3200|8.90|152|7.881
28|Ni|Nickel|58.693|1.91|1728|3186|8.908|149|7.640
29|Cu|Copper|63.546|1.90|1357.77|2835|8.96|145|7.726
30|Zn|Zinc|65.38|1.65|692.68|1180|7.14|142|9.394
31|Ga|Gallium|69.723|1.81|302.91|2502|5.91|136|5.999
32|Ge|Germanium|72.630|2.01|1211.4|3106|5.323|125|7.900
33|As|Arsenic|74.922|2.18|1090|887|5.727|114|9.789
34|Se|Selenium|78.971|2.55|494|958|4.81|103|9.752
35|Br|Bromine|79.904|2.96|265.8|332|3.12|94|11.814
36|Kr|Krypton|83.798|3.00|115.79|119.93|3.749|88|14.000
37|Rb|Rubidium|85.468|0.82|312.46|961|1.532|265|4.177
38|Sr|Strontium|87.62|0.95|1050|1655|2.64|219|5.695
39|Y|Yttrium|88.906|1.22|1799|3618|4.469|212|6.217
40|Zr|Zirconium|91.224|1.33|2128|4682|6.506|206|6.634
41|Nb|Niobium|92.906|1.6|2750|5017|8.57|198|6.759
42|Mo|Molybdenum|95.95|2.16|2896|4912|10.22|190|7.092
43|Tc|Technetium|98|1.9|2430|4538|11.5|183|7.119
44|Ru|Ruthenium|101.07|2.2|2607|4423|12.37|178|7.360
45|Rh|Rhodium|102.91|2.28|2237|3968|12.41|173|7.459
46|Pd|Palladium|106.42|2.20|1828.05|3236|12.02|169|8.337
47|Ag|Silver|107.87|1.93|1234.93|2435|10.501|165|7.576
48|Cd|Cadmium|112.41|1.69|594.22|1040|8.69|161|8.994
49|In|Indium|114.82|1.78|429.75|2345|7.31|156|5.786
50|Sn|Tin|118.71|1.96|505.08|2875|7.287|145|7.344
51|Sb|Antimony|121.76|2.05|903.78|1860|6.685|133|8.608
52|Te|Tellurium|127.60|2.1|722.66|1261|6.232|123|9.010
53|I|Iodine|126.90|2.66|386.85|457.4|4.93|115|10.451
54|Xe|Xenon|131.29|2.6|161.4|165.03|5.894|108|12.130
55|Cs|Caesium|132.91|0.79|301.59|944|1.873|298|3.894
56|Ba|Barium|137.33|0.89|1000|2118|3.594|253|5.212
57|La|Lanthanum|138.91|1.10|1193|3737|6.145|226|5.577
58|Ce|Cerium|140.12|1.12|1068|3716|6.77|210|5.539
59|Pr|Praseodymium|140.91|1.13|1204|3793|6.773|247|5.473
60|Nd|Neodymium|144.24|1.14|1297|3347|7.007|206|5.525
61|Pm|Promethium|145|1.13|1315|3273|7.26|205|5.582
62|Sm|Samarium|150.36|1.17|1345|2067|7.52|238|5.644
63|Eu|Europium|151.96|1.2|1099|1802|5.243|231|5.670
64|Gd|Gadolinium|157.25|1.20|1585|3546|7.895|233|6.150
65|Tb|Terbium|158.93|1.1|1629|3503|8.229|225|5.864
66|Dy|Dysprosium|162.50|1.22|1680|2840|8.55|228|5.939
67|Ho|Holmium|164.93|1.23|1734|2973|8.795|226|6.022
68|Er|Erbium|167.26|1.24|1802|3141|9.066|226|6.108
69|Tm|Thulium|168.93|1.25|1818|2223|9.321|222|6.184
70|Yb|Ytterbium|173.05|1.1|1097|1469|6.965|222|6.254
71|Lu|Lutetium|174.97|1.27|1925|3675|9.84|217|5.426
72|Hf|Hafnium|178.49|1.3|2506|4876|13.31|208|6.825
73|Ta|Tantalum|180.95|1.5|3290|5731|16.65|200|7.550
74|W|Tungsten|183.84|2.36|3695|5828|19.25|193|7.864
75|Re|Rhenium|186.21|1.9|3459|5869|21.02|188|7.834
76|Os|Osmium|190.23|2.2|3306|5285|22.59|185|8.438
77|Ir|Iridium|192.22|2.20|2719|4701|22.56|180|8.967
78|Pt|Platinum|195.08|2.28|2041.4|4098|21.45|177|8.959
79|Au|Gold|196.97|2.54|1337.33|3129|19.30|174|9.226
80|Hg|Mercury|200.59|2.00|234.32|629.88|13.534|171|10.438
81|Tl|Thallium|204.38|1.62|577|1746|11.85|156|6.108
82|Pb|Lead|207.2|1.87|600.61|2022|11.34|154|7.417
83|Bi|Bismuth|208.98|2.02|544.7|1837|9.78|143|7.286
84|Po|Polonium|209|2.0|527|1235|9.196|135|8.414
85|At|Astatine|210|2.2|575|610|7|127|9.318
86|Rn|Radon|222|2.2|202|211.3|9.73|120|10.749
87|Fr|Francium|223|0.7|300|950|1.87|348|4.073
88|Ra|Radium|226|0.9|973|2010|5.5|283|5.278
89|Ac|Actinium|227|1.1|1323|3471|10.07|260|5.380
90|Th|Thorium|232.04|1.3|2023|5061|11.72|237|6.307
91|Pa|Protactinium|231.04|1.5|1841|4300|15.37|243|5.89
92|U|Uranium|238.03|1.38|1405.3|4404|18.95|240|6.194
93|Np|Neptunium|237|1.36|917|4273|20.45|221|6.266
94|Pu|Plutonium|244|1.28|912.5|3501|19.84|243|6.026
95|Am|Americium|243|1.3|1449|2880|13.69|244|5.974
96|Cm|Curium|247|1.3|1613|3383|13.51|245|5.991
97|Bk|Berkelium|247|1.3|1259|2900|14.78|244|6.198
98|Cf|Californium|251|1.3|1173|1743|15.1|245|6.282
99|Es|Einsteinium|252|1.3|1133|1269|8.84|245|6.368
100|Fm|Fermium|257|1.3|1800|0|0|0|6.50
101|Md|Mendelevium|258|1.3|1100|0|0|0|6.58
102|No|Nobelium|259|1.3|1100|0|0|0|6.626
103|Lr|Lawrencium|266|1.3|1900|0|0|0|4.96
104|Rf|Rutherfordium|267|0|2400|5800|17|0|6.02
105|Db|Dubnium|268|0|0|0|21.6|0|0
106|Sg|Seaborgium|269|0|0|0|23.2|0|0
107|Bh|Bohrium|270|0|0|0|26.5|0|0
108|Hs|Hassium|277|0|0|0|28.9|0|0
109|Mt|Meitnerium|278|0|0|0|27.2|0|0
110|Ds|Darmstadtium|281|0|0|0|26|0|0
111|Rg|Roentgenium|282|0|0|0|23.7|0|0
112|Cn|Copernicium|285|0|283|340|14|0|0
113|Nh|Nihonium|286|0|700|1400|16|0|0
114|Fl|Flerovium|289|0|0|0|9.9|0|0
115|Mc|Moscovium|290|0|670|1400|13.5|0|0
116|Lv|Livermorium|293|0|709|1085|12.9|0|0
117|Ts|Tennessine|294|0|723|883|7.2|0|0
118|Og|Oganesson|294|0|0|350|4.95|0|0
`;
export interface Element { z: number; sym: string; name: string; mass: number; en?: number; mp?: number; bp?: number; density?: number; radius?: number; ie1?: number; period: number; group: number | null; block: 's' | 'p' | 'd' | 'f'; category: string; config: string; shortConfig: string; valence: number }
const nz = (s: string) => (Number(s) > 0 ? Number(s) : undefined);
const PERIOD_END = [2, 10, 18, 36, 54, 86, 118];
const periodOf = (z: number) => PERIOD_END.findIndex(e => z <= e) + 1;
function groupOf(z: number): number | null {
  if ((z >= 57 && z <= 71) || (z >= 89 && z <= 103)) return null; const p = periodOf(z), start = [0, 0, 2, 10, 18, 36, 54, 86][p] ?? 0; let k = z - start;
  if (p === 1) return z === 1 ? 1 : 18; if (p <= 3) return k <= 2 ? k : k + 10; if (p <= 5) return k; // periods 4,5: groups 1..18 straight
  if (z > 71 && z < 87) return z - 68; if (z >= 87 && z <= 88) return z - 86; if (z >= 104) return z - 100; return k <= 2 ? k : k - 14;
}
export const CATEGORIES = ['alkali metal', 'alkaline earth metal', 'transition metal', 'post-transition metal', 'metalloid', 'nonmetal', 'halogen', 'noble gas', 'lanthanide', 'actinide'] as const;
function categoryOf(z: number, g: number | null): string {
  if (z >= 57 && z <= 71) return 'lanthanide'; if (z >= 89 && z <= 103) return 'actinide'; if ([5, 14, 32, 33, 51, 52].includes(z)) return 'metalloid'; if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return 'nonmetal';
  if (g === 1) return 'alkali metal'; if (g === 2) return 'alkaline earth metal'; if (g === 17) return 'halogen'; if (g === 18) return 'noble gas'; if (g && g >= 3 && g <= 12) return 'transition metal'; return 'post-transition metal';
}
const SUBSHELLS = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'];
const CAP: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 };
const EXCEPTIONS: Record<number, string> = { 24: '[Ar] 3d5 4s1', 29: '[Ar] 3d10 4s1', 41: '[Kr] 4d4 5s1', 42: '[Kr] 4d5 5s1', 44: '[Kr] 4d7 5s1', 45: '[Kr] 4d8 5s1', 46: '[Kr] 4d10', 47: '[Kr] 4d10 5s1', 57: '[Xe] 5d1 6s2', 58: '[Xe] 4f1 5d1 6s2', 64: '[Xe] 4f7 5d1 6s2', 78: '[Xe] 4f14 5d9 6s1', 79: '[Xe] 4f14 5d10 6s1', 89: '[Rn] 6d1 7s2', 90: '[Rn] 6d2 7s2', 91: '[Rn] 5f2 6d1 7s2', 92: '[Rn] 5f3 6d1 7s2', 93: '[Rn] 5f4 6d1 7s2', 96: '[Rn] 5f7 6d1 7s2', 103: '[Rn] 5f14 7s2 7p1' };
const NOBLE: [number, string][] = [[86, 'Rn'], [54, 'Xe'], [36, 'Kr'], [18, 'Ar'], [10, 'Ne'], [2, 'He']];
/** Occupancy per subshell from the Madelung rule, with the known exceptions applied. */
export function subshells(z: number): [string, number][] {
  const ex = EXCEPTIONS[z]; if (ex) { const core = ex.match(/^\[(\w+)\]/)![1], zc = NOBLE.find(n => n[1] === core)![0], out = subshells(zc).map(x => [...x] as [string, number]); for (const m of ex.replace(/^\[\w+\]\s*/, '').split(' ')) { const [, sh, n] = m.match(/^(\d[spdf])(\d+)$/)!; out.push([sh, Number(n)]); } return out.filter(x => x[1] > 0); }
  let left = z; const out: [string, number][] = []; for (const sh of SUBSHELLS) { if (left <= 0) break; const n = Math.min(CAP[sh[1]], left); out.push([sh, n]); left -= n; } return out;
}
export function configFor(z: number): { full: string; short: string } {
  const sub = subshells(z), order = (a: [string, number], b: [string, number]) => (+a[0][0] - +b[0][0]) || 'spdf'.indexOf(a[0][1]) - 'spdf'.indexOf(b[0][1]), sorted = [...sub].sort(order), sup = (n: number) => String(n).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
  const full = sorted.map(([s, n]) => `${s}${sup(n)}`).join(' '); const core = NOBLE.find(([zc]) => zc < z && (() => { const cs = new Set(subshells(zc).map(x => x[0])); return sub.filter(x => cs.has(x[0])).length === cs.size; })()); const rest = core ? sorted.filter(x => !subshells(core[0]).some(c => c[0] === x[0] && c[1] === x[1])) : sorted;
  return { full, short: core ? `[${core[1]}] ${rest.map(([s, n]) => `${s}${sup(n)}`).join(' ')}` : full };
}
export const ELEMENTS: Element[] = RAW.trim().split('\n').map(l => {
  const [z, sym, name, mass, en, mp, bp, dens, rad, ie] = l.split('|'), Z = Number(z), g = groupOf(Z), p = periodOf(Z), cfg = configFor(Z), last = subshells(Z).reduce((a, b) => (SUBSHELLS.indexOf(b[0]) > SUBSHELLS.indexOf(a[0]) ? b : a)), block = Z === 2 ? 's' : ((Z >= 57 && Z <= 71) || (Z >= 89 && Z <= 103) ? 'f' : (g === 1 || g === 2 ? 's' : g && g >= 13 ? 'p' : 'd')) as Element['block'];
  const val = g === null ? 3 : g <= 2 ? g : g >= 13 ? (g === 18 ? (Z === 2 ? 2 : 8) : g - 10) : (g ?? 0); void last;
  return { z: Z, sym, name, mass: Number(mass), en: nz(en), mp: nz(mp), bp: nz(bp), density: nz(dens), radius: nz(rad), ie1: nz(ie), period: p, group: g, block, category: categoryOf(Z, g), config: cfg.full, shortConfig: cfg.short, valence: val };
});
export const BY_SYMBOL: Record<string, Element> = Object.fromEntries(ELEMENTS.map(e => [e.sym, e]));
export const BY_Z = (z: number) => ELEMENTS[z - 1];
/** Common oxidation states for main elements (used by the oxidation-state tool and the periodic table). */
export const OXIDATION: Record<string, number[]> = { H: [-1, 1], Li: [1], Na: [1], K: [1], Rb: [1], Cs: [1], Be: [2], Mg: [2], Ca: [2], Sr: [2], Ba: [2], B: [3], Al: [3], Ga: [3], C: [-4, -2, 2, 4], Si: [-4, 4], Ge: [2, 4], Sn: [2, 4], Pb: [2, 4], N: [-3, 3, 5], P: [-3, 3, 5], As: [-3, 3, 5], Sb: [3, 5], Bi: [3, 5], O: [-2, -1], S: [-2, 4, 6], Se: [-2, 4, 6], Te: [-2, 4, 6], F: [-1], Cl: [-1, 1, 3, 5, 7], Br: [-1, 1, 3, 5, 7], I: [-1, 1, 3, 5, 7], Sc: [3], Ti: [2, 3, 4], V: [2, 3, 4, 5], Cr: [2, 3, 6], Mn: [2, 3, 4, 6, 7], Fe: [2, 3], Co: [2, 3], Ni: [2], Cu: [1, 2], Zn: [2], Ag: [1], Cd: [2], Au: [1, 3], Hg: [1, 2], Pt: [2, 4], Pd: [2, 4], Zr: [4], Mo: [4, 6], W: [6], He: [], Ne: [], Ar: [], Kr: [2], Xe: [2, 4, 6] };
