// Short lines under each tool and each calculator in the section apps, kept to a few words the way unitsFlow
// lists its converters ("Length · 115 units"). The full About text still shows on each calculator's screen.
export const TOOL_BRIEF: Record<string, string> = {
  // businessFlow
  'home-finance': 'Payment, affordability, refinance', 'auto-finance': 'Loan, lease, cash back', 'finance-calculators': 'Interest, savings, bonds, returns',
  'retirement-calculators': '401(k), pension, Social Security', 'tax-calculators': 'Income, paycheck, sales tax', 'debt-calculators': 'Credit cards, loans, payoff',
  'money-tools': 'Depreciation, budget, currency', 'document-generator': 'Invoices, receipts, quotes', 'business-calculators': 'Margin, break-even, commission',
  'ad-metrics': 'ROAS, CTR, CPC, CPM', 'work-pay-calculators': 'Salary, rates, billable hours', 'podcast-feed-and-invoice': 'RSS feeds and invoices',
  // chemistryFlow
  'periodic-table': 'All 118 elements', 'formula-directory': 'Compounds and structures', 'stoichiometry-tools': 'Moles, equations, names',
  'solutions-lab': 'Solutions, dilutions, recipes', 'acids-titration': 'pH, buffers, titration', 'physical-chemistry': 'Energy, gases, cells, units',
  'atoms-ions-complexes': 'Electrons, oxidation, complexes', 'analysis-spectroscopy': 'Solubility, salts, spectra', 'organic-lab': 'Synthesis, reagents, safety',
  'molecule-studio': 'Draw, 3D, stereo', 'mechanism-animator': 'Mechanisms step by step', 'plot-studio': 'Plots and curve fits',
  'lab-timer': 'Several timers at once', 'lab-notebook': 'Experiment notes', 'chromatography-lab': 'TLC, resolution, plates',
};

const M: Record<string, Record<string, string>> = {
  'home-finance': { mortgage: 'Monthly payment and cost', amort: 'Schedule and extra payments', payoff: 'Pay off sooner', afford: 'Home price you can afford', refi: 'When refinancing pays off', dti: 'Debt-to-income ratio', down: 'Down payment needed', rentbuy: 'Renting against buying', rental: 'Income, costs and return', apr: 'True APR with fees', fha: 'FHA loan payments', va: 'VA loan payments', equity: 'Borrow against your home', rent: 'Rent you can afford' },
  'auto-finance': { loan: 'Monthly payment and cost', cash: 'Rebate against low rate', lease: 'Monthly lease payment' },
  'finance-calculators': { tvm: 'Solve for any unknown', fvpv: 'Future and present value', rate: 'Rate to reach a goal', savings: 'Growth with deposits', cd: 'Certificate of deposit', bond: 'Price and yield', mutual: 'Cost of fund fees', avg: 'Average and annual return', irr: 'Internal rate and NPV', payback: 'Time to earn it back', annuity: 'Value of regular payments' },
  'retirement-calculators': { retire: 'Are you on track?', k401: 'Balance with employer match', pension: 'Pension or lump sum', ss: 'Benefit by claiming age', roth: 'Tax now or later', rmd: 'Required withdrawal' },
  'tax-calculators': { income: 'Tax by country', pay: 'Take-home pay', marriage: 'Penalty or bonus', estate: 'Federal estate tax', sales: 'Price with tax', property: 'Yearly and monthly' },
  'debt-calculators': { card: 'Time or payment to clear', plan: 'Snowball or avalanche', consolidate: 'One loan or several', repay: 'Time or payment', loan: 'Payments and total cost', college: 'Future cost and saving' },
  'money-tools': { depr: 'Three methods, by year', budget: 'Income against spending', currency: 'Live exchange rates', stock: 'Gain or loss on a trade', basis: 'Average price paid', counter: 'Count notes and coins' },
  'business-calculators': { margin: 'Margin from cost and price', markup: 'Price from cost', breakeven: 'Units to cover costs', revenue: 'Growth over time', commission: 'Pay from sales' },
  'ad-metrics': { roas: 'Return on ad spend', ctr: 'Clicks per view', cpc: 'Cost per click', cpm: 'Cost per 1,000 views', conversion: 'Sales per visit' },
  'work-pay-calculators': { salary: 'Hourly, weekly, yearly', freelance: 'Rate to charge', hours: 'Billable time and pay' },
  'podcast-feed-and-invoice': { podcast: 'Build a podcast feed', feedreader: 'Read a feed', invoice: 'Invoice, quote, receipt' },
  'stoichiometry-tools': { 'molar-mass--molar': 'Mass and composition', 'molar-mass--moles': 'Grams, moles, particles', 'molar-mass--empirical': 'From percentages', 'equation-balancer--balance': 'Balance an equation', 'equation-balancer--stoich': 'Limiting reagent and yield', 'nomenclature-lab--name': 'Name from formula', 'nomenclature-lab--formula': 'Formula from name', 'nomenclature-lab--organic': 'Name simple chains' },
  'solutions-lab': { 'solution-calculators--prep': 'Solute to weigh', 'solution-calculators--dil': 'Stock volume needed', 'solution-calculators--serial': 'Plan a dilution series', 'solution-calculators--mix': 'Concentration after mixing', 'solution-calculators--conv': 'Between concentration units', 'solution-calculators--wizard': 'From a stock bottle', 'preparation-lab--recipe': 'Common lab solutions', 'preparation-lab--standards': 'Amount to weigh' },
  'acids-titration': { 'ph-buffer-tools--ph': 'Strong and weak acids', 'ph-buffer-tools--conv': 'pH, pOH, [H⁺], [OH⁻]', 'ph-buffer-tools--buffer': 'Buffer pH', 'ph-buffer-tools--mix': 'pH after mixing', 'titration-tools--calc': 'Concentration from titre', 'titration-tools--curve': 'Curve and indicators', 'gravimetric-analysis--g': 'Mass from precipitate' },
  'physical-chemistry': { 'thermochemistry--heat': 'Heat from temperature change', 'thermochemistry--hrxn': 'Reaction ΔH°, ΔS°, ΔG°', 'thermochemistry--gibbs': 'Solve for any value', 'thermochemistry--calorimetry': 'Enthalpy from a calorimeter', 'gas-laws--ideal': 'Solve PV = nRT', 'gas-laws--combined': 'Two states of a gas', 'gas-laws--dalton': 'Partial pressures', 'gas-laws--graham': 'Effusion rates', 'gas-laws--density': 'Density of a gas', 'gas-laws--vdw': 'Real against ideal gas', 'electrochemistry--cell': 'Cell from two half-cells', 'electrochemistry--nernst': 'Non-standard potential', 'electrochemistry--electrolysis': 'Mass deposited', 'electrochemistry--series': 'Reduction potentials', 'chemistry-units--unit': 'Chemistry units', 'formula-finder--solve': '34 relations' },
  'atoms-ions-complexes': { 'electron-configuration--config': 'For any element or ion', 'electron-configuration--quantum': 'Allowed values by shell', 'oxidation-states--ox': 'Oxidation numbers', 'coordination-organometallic--cft': 'd-electrons and naming', 'coordination-organometallic--om': 'Count valence electrons' },
  'analysis-spectroscopy': { 'solubility-tools--check': 'Soluble or not', 'solubility-tools--ksp': 'Ksp and solubility', 'solubility-tools--precip': 'Precipitate or not', 'solubility-tools--table': 'Table and Ksp list', 'salt-analysis--cation': 'From your test results', 'salt-analysis--anion': 'From your test results', 'salt-analysis--scheme': 'Group reagents and flames', 'spectroscopy--ir': 'Assign IR peaks', 'spectroscopy--nmr': 'Assign NMR shifts', 'spectroscopy--mult': 'n + 1 splitting', 'spectroscopy--ms': 'Isotope pattern', 'spectroscopy--dbe': 'Rings plus π bonds' },
  'organic-lab': { 'synthesis-studio--route': 'Plan a route', 'synthesis-studio--reactions': 'Transformations', 'synthesis-studio--named': 'Name reactions', 'reagent-guide--search': 'What a reagent does', 'safety-guide--s': 'Hazards and handling' },
  'chromatography-lab': { tlc: 'Rf from a TLC plate', resolution: 'How well peaks separate', plates: 'Plates and plate height' },
  'size-converter': { shoes: 'US, UK, EU, AU, JP', womens: 'Dress and top sizes', mens: 'Suits, shirts, trousers', rings: 'US, UK, EU, JP', paper: 'A, B, C and US sizes' },
};
export const modeBrief = (tool: string, mode: string): string | undefined => M[tool]?.[mode];
