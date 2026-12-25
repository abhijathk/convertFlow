import type { Quantity, Unit } from './units-core';

// Exact definitions the factors are built from.
const IN = 0.0254, FT = 0.3048, MI = 1609.344, LB = 0.45359237, OZ = LB / 16, GAL = 0.003785411784, IGAL = 0.00454609, G0 = 9.80665;
const CAL = 4.184, CALIT = 4.1868, BTU = 1055.05585262, HP = 745.69987158227022, ATM = 101325, C = 299792458, SQFT = FT * FT, CUFT = FT ** 3;
const AU = 149597870700, LY = 9460730472580800, DEG = Math.PI / 180, TURN = 2 * Math.PI, EV = 1.602176634e-19, H = 6.62607015e-34;
const H1 = 3600, DAY = 86400;
const lin = (list: Unit[]): Unit[] => list;
const q = (id: string, name: string, def: [string, string], units: Unit[], note?: string, check?: Quantity['check']): Quantity => ({ id, name, def, units, note, check });

// ── Length, area and volume ──────────────────────────────────────────────
export const LENGTH = q('length', 'Length & distance', ['km', 'mi'], lin([
  ['m', 'Meters', 1], ['km', 'Kilometers', 1e3], ['hm', 'Hectometers', 100], ['dam', 'Decameters', 10], ['dm', 'Decimeters', 0.1], ['cm', 'Centimeters', 0.01], ['mm', 'Millimeters', 1e-3],
  ['µm', 'Micrometers', 1e-6], ['nm', 'Nanometers', 1e-9], ['pm', 'Picometers', 1e-12], ['fm', 'Femtometers (fermi)', 1e-15], ['Å', 'Ångströms', 1e-10], ['Mm', 'Megameters', 1e6], ['Gm', 'Gigameters', 1e9],
  ['in', 'Inches', IN], ['ft', 'Feet', FT], ['yd', 'Yards', 0.9144], ['mi', 'Miles', MI], ['nmi', 'Nautical miles', 1852], ['lea', 'Leagues (land)', 3 * MI], ['nlea', 'Leagues (nautical)', 3 * 1852],
  ['fur', 'Furlongs', 201.168], ['ch', 'Chains', 20.1168], ['rd', 'Rods', 5.0292], ['fath', 'Fathoms', 1.8288], ['lk', 'Links', 0.201168], ['cable', 'Cables (international)', 185.2],
  ['mil', 'Mils (thou)', 2.54e-5], ['µin', 'Microinches', 2.54e-8], ['bc', 'Barleycorns', IN / 3], ['hand', 'Hands', 4 * IN], ['span', 'Spans', 9 * IN], ['cubit', 'Cubits', 18 * IN], ['ell', 'Ells', 45 * IN],
  ['ftUS', 'US survey feet', 1200 / 3937], ['miUS', 'US survey miles', 5280 * 1200 / 3937],
  ['pt', 'Points (1/72 in)', IN / 72], ['pica', 'Picas', IN / 6],
  ['a0', 'Bohr radii', 5.29177210544e-11], ['ls', 'Light-seconds', C], ['lmin', 'Light-minutes', 60 * C], ['au', 'Astronomical units', AU], ['ly', 'Light-years', LY], ['pc', 'Parsecs', AU * 648000 / Math.PI], ['kpc', 'Kiloparsecs', AU * 648000 / Math.PI * 1e3],
]), 'Includes astronomical distances (AU, light-year, parsec) and the older survey and nautical units.');

export const AREA = q('area', 'Area', ['m²', 'ft²'], lin([
  ['m²', 'Square meters', 1], ['km²', 'Square kilometers', 1e6], ['ha', 'Hectares', 1e4], ['a', 'Ares', 100], ['dm²', 'Square decimeters', 0.01], ['cm²', 'Square centimeters', 1e-4], ['mm²', 'Square millimeters', 1e-6], ['µm²', 'Square micrometers', 1e-12],
  ['in²', 'Square inches', IN * IN], ['ft²', 'Square feet', SQFT], ['yd²', 'Square yards', 0.83612736], ['mi²', 'Square miles', MI * MI], ['ac', 'Acres', 4046.8564224], ['rood', 'Roods', 1011.7141056], ['perch', 'Square rods (perches)', 25.29285264],
  ['acUS', 'US survey acres', 43560 * (1200 / 3937) ** 2], ['sect', 'Sections', MI * MI], ['town', 'Townships', 36 * MI * MI], ['cmil', 'Circular mils', Math.PI / 4 * 2.54e-5 ** 2], ['dunam', 'Dunams', 1000], ['b', 'Barns', 1e-28],
]));

const VOL: Unit[] = [
  ['m³', 'Cubic meters', 1], ['km³', 'Cubic kilometers', 1e9], ['L', 'Liters', 1e-3], ['hL', 'Hectoliters', 0.1], ['dL', 'Deciliters', 1e-4], ['cL', 'Centiliters', 1e-5], ['mL', 'Milliliters', 1e-6], ['µL', 'Microliters', 1e-9], ['dm³', 'Cubic decimeters', 1e-3], ['cm³', 'Cubic centimeters', 1e-6], ['mm³', 'Cubic millimeters', 1e-9],
  ['gal', 'US gallons', GAL], ['qt', 'US quarts', GAL / 4], ['pt', 'US pints', GAL / 8], ['gill', 'US gills', GAL / 32], ['cup', 'US cups', GAL / 16], ['floz', 'US fluid ounces', GAL / 128], ['tbsp', 'US tablespoons', GAL / 256], ['tsp', 'US teaspoons', GAL / 768], ['fldr', 'US fluid drams', GAL / 1024], ['min', 'US minims', GAL / 61440],
  ['igal', 'Imperial gallons', IGAL], ['iqt', 'Imperial quarts', IGAL / 4], ['ipt', 'Imperial pints', IGAL / 8], ['igill', 'Imperial gills', IGAL / 32], ['ifloz', 'Imperial fluid ounces', IGAL / 160], ['itbsp', 'Imperial tablespoons', IGAL / 256], ['itsp', 'Imperial teaspoons', IGAL / 768],
  ['in³', 'Cubic inches', IN ** 3], ['ft³', 'Cubic feet', CUFT], ['yd³', 'Cubic yards', 0.9144 ** 3], ['mi³', 'Cubic miles', MI ** 3], ['acft', 'Acre-feet', 43560 * CUFT], ['bbl', 'Oil barrels (42 gal)', 42 * GAL], ['bblUS', 'US liquid barrels (31.5 gal)', 31.5 * GAL], ['hhd', 'Hogsheads (63 gal)', 63 * GAL], ['tun', 'Tuns (252 gal)', 252 * GAL],
];
export const VOLUME = q('volume', 'Volume (liquid)', ['L', 'gal'], VOL, 'US and imperial measures are listed separately; barrels follow the US oil (42 gal) and liquid (31.5 gal) definitions.');

const BU = 2150.42 * IN ** 3, IBU = 0.03636872;
export const VOLUME_DRY = q('volume-dry', 'Volume (dry)', ['bu', 'L'], lin([
  ['bu', 'US bushels', BU], ['pk', 'US pecks', BU / 4], ['dgal', 'US dry gallons', BU / 8], ['dqt', 'US dry quarts', BU / 32], ['dpt', 'US dry pints', BU / 64], ['dbbl', 'US dry barrels (7056 in³)', 7056 * IN ** 3],
  ['ibu', 'Imperial bushels', IBU], ['ipk', 'Imperial pecks', IBU / 4], ['igal', 'Imperial gallons', IGAL], ['iqt', 'Imperial quarts', IGAL / 4], ['ipt', 'Imperial pints', IGAL / 8],
  ['L', 'Liters', 1e-3], ['mL', 'Milliliters', 1e-6], ['m³', 'Cubic meters', 1], ['in³', 'Cubic inches', IN ** 3], ['ft³', 'Cubic feet', CUFT], ['yd³', 'Cubic yards', 0.9144 ** 3],
]));

export const VOLUME_LUMBER = q('volume-lumber', 'Volume (lumber)', ['bf', 'm³'], lin([
  ['bf', 'Board feet', 144 * IN ** 3], ['MBF', 'Thousand board feet', 144e3 * IN ** 3], ['m³', 'Cubic meters', 1], ['ft³', 'Cubic feet', CUFT], ['in³', 'Cubic inches', IN ** 3], ['yd³', 'Cubic yards', 0.9144 ** 3],
  ['cord', 'Cords (128 ft³)', 128 * CUFT], ['cordft', 'Cord feet (16 ft³)', 16 * CUFT], ['cunit', 'Cunits (100 ft³)', 100 * CUFT], ['std', 'Standards (165 ft³)', 165 * CUFT], ['L', 'Liters', 1e-3],
]), 'A board foot is 1 ft × 1 ft × 1 in (144 in³).');

export const TYPOGRAPHY = q('typography', 'Typography', ['pt', 'px'], lin([
  ['pt', 'Points (DTP, 1/72 in)', IN / 72], ['pica', 'Picas (12 pt)', IN / 6], ['px', 'CSS pixels (1/96 in)', IN / 96], ['in', 'Inches', IN], ['cm', 'Centimeters', 0.01], ['mm', 'Millimeters', 1e-3], ['tw', 'Twips (1/1440 in)', IN / 1440],
  ['Q', 'Quarter-millimeters (Q)', 2.5e-4], ['TeXpt', 'TeX points (1/72.27 in)', IN / 72.27], ['TeXpc', 'TeX picas', 12 * IN / 72.27], ['dd', 'Didot points', 0.0003759715], ['cc', 'Ciceros', 12 * 0.0003759715], ['ag', 'Agates (1/14 in)', IN / 14],
]), 'Points follow the desktop-publishing definition (72 per inch). CSS pixels assume the standard 96 per inch.');

export const IMAGE_RES = q('image-resolution', 'Image resolution', ['ppi', 'ppcm'], lin([
  ['ppi', 'Pixels per inch', 1], ['ppcm', 'Pixels per centimeter', 2.54], ['ppmm', 'Pixels per millimeter', 25.4], ['ppm', 'Pixels per meter', IN], ['ppp', 'Pixels per point', 72], ['pppica', 'Pixels per pica', 6], ['ppmile', 'Pixels per mile', 63360], ['ppkm', 'Pixels per kilometer', IN * 1000],
]), 'Dots per inch (dpi) is the same quantity as pixels per inch.');

// ── Mass, density and inertia ────────────────────────────────────────────
export const MASS = q('mass', 'Mass & weight', ['kg', 'lb'], lin([
  ['kg', 'Kilograms', 1], ['g', 'Grams', 1e-3], ['mg', 'Milligrams', 1e-6], ['µg', 'Micrograms', 1e-9], ['ng', 'Nanograms', 1e-12], ['t', 'Metric tons (tonnes)', 1000], ['q', 'Quintals', 100], ['ct', 'Carats (metric)', 2e-4],
  ['lb', 'Pounds', LB], ['oz', 'Ounces', OZ], ['dr', 'Drams', OZ / 16], ['gr', 'Grains', LB / 7000], ['st', 'Stone', 14 * LB], ['cwt', 'Hundredweight (US)', 100 * LB], ['lcwt', 'Hundredweight (UK)', 112 * LB], ['tn', 'Tons (US short)', 2000 * LB], ['lt', 'Tons (UK long)', 2240 * LB],
  ['ozt', 'Troy ounces', 0.0311034768], ['lbt', 'Troy pounds', 0.3732417216], ['dwt', 'Pennyweights', 0.00155517384], ['slug', 'Slugs', LB * G0 / FT], ['kip', 'Kilopounds', 1000 * LB],
  ['u', 'Atomic mass units', 1.66053906892e-27], ['me', 'Electron masses', 9.1093837139e-31], ['M⊕', 'Earth masses', 5.9722e24], ['M☉', 'Solar masses', 1.98847e30],
]), 'This converts mass. “Weight” units such as pounds and ounces are treated as mass (avoirdupois), as in everyday use.');

const LBFT3 = LB / CUFT, LBGAL = LB / GAL;
export const DENSITY = q('density', 'Density', ['g/cm³', 'lb/ft³'], lin([
  ['kg/m³', 'Kilograms per cubic meter', 1], ['g/cm³', 'Grams per cubic centimeter', 1000], ['g/mL', 'Grams per milliliter', 1000], ['kg/L', 'Kilograms per liter', 1000], ['g/L', 'Grams per liter', 1], ['mg/L', 'Milligrams per liter', 1e-3], ['mg/mL', 'Milligrams per milliliter', 1], ['t/m³', 'Tonnes per cubic meter', 1000], ['kg/dm³', 'Kilograms per cubic decimeter', 1000],
  ['lb/ft³', 'Pounds per cubic foot', LBFT3], ['lb/in³', 'Pounds per cubic inch', LB / IN ** 3], ['lb/yd³', 'Pounds per cubic yard', LB / 0.9144 ** 3], ['lb/gal', 'Pounds per US gallon', LBGAL], ['lb/igal', 'Pounds per imperial gallon', LB / IGAL],
  ['oz/in³', 'Ounces per cubic inch', OZ / IN ** 3], ['oz/ft³', 'Ounces per cubic foot', OZ / CUFT], ['oz/gal', 'Ounces per US gallon', OZ / GAL], ['gr/gal', 'Grains per US gallon', LB / 7000 / GAL], ['slug/ft³', 'Slugs per cubic foot', LB * G0 / FT / CUFT],
  ['ton/yd³', 'Short tons per cubic yard', 2000 * LB / 0.9144 ** 3], ['lton/yd³', 'Long tons per cubic yard', 2240 * LB / 0.9144 ** 3],
]));

export const SPECIFIC_VOLUME = q('specific-volume', 'Specific volume', ['m³/kg', 'ft³/lb'], lin([
  ['m³/kg', 'Cubic meters per kilogram', 1], ['L/kg', 'Liters per kilogram', 1e-3], ['cm³/g', 'Cubic centimeters per gram', 1e-3], ['mL/g', 'Milliliters per gram', 1e-3], ['m³/g', 'Cubic meters per gram', 1e3], ['dm³/kg', 'Cubic decimeters per kilogram', 1e-3],
  ['ft³/lb', 'Cubic feet per pound', CUFT / LB], ['ft³/kg', 'Cubic feet per kilogram', CUFT], ['in³/lb', 'Cubic inches per pound', IN ** 3 / LB], ['gal/lb', 'US gallons per pound', GAL / LB], ['igal/lb', 'Imperial gallons per pound', IGAL / LB],
]));

const SLUGFT2 = LB * G0 / FT * SQFT;
export const INERTIA = q('moment-of-inertia', 'Moment of inertia', ['kg·m²', 'lb·ft²'], lin([
  ['kg·m²', 'Kilogram square meters', 1], ['kg·cm²', 'Kilogram square centimeters', 1e-4], ['kg·mm²', 'Kilogram square millimeters', 1e-6], ['g·m²', 'Gram square meters', 1e-3], ['g·cm²', 'Gram square centimeters', 1e-7], ['g·mm²', 'Gram square millimeters', 1e-9],
  ['lb·ft²', 'Pound square feet', LB * SQFT], ['lb·in²', 'Pound square inches', LB * IN * IN], ['oz·ft²', 'Ounce square feet', OZ * SQFT], ['oz·in²', 'Ounce square inches', OZ * IN * IN], ['slug·ft²', 'Slug square feet', SLUGFT2], ['slug·in²', 'Slug square inches', LB * G0 / FT * IN * IN],
  ['lbf·ft·s²', 'Pound-force foot second squared', SLUGFT2], ['lbf·in·s²', 'Pound-force inch second squared', LB * G0 * IN], ['kgf·m·s²', 'Kilogram-force meter second squared', G0],
]));

// ── Temperature and heat ─────────────────────────────────────────────────
export const TEMPERATURE = q('temperature', 'Temperature', ['C', 'F'], [
  ['C', 'Celsius (°C)', 1], ['F', 'Fahrenheit (°F)', (v: number) => (v - 32) * 5 / 9, (c: number) => c * 9 / 5 + 32], ['K', 'Kelvin', (v: number) => v - 273.15, (c: number) => c + 273.15],
  ['R', 'Rankine (°R)', (v: number) => (v - 491.67) * 5 / 9, (c: number) => (c + 273.15) * 9 / 5], ['Re', 'Réaumur (°Ré)', (v: number) => v * 5 / 4, (c: number) => c * 4 / 5],
  ['De', 'Delisle (°De)', (v: number) => 100 - v * 2 / 3, (c: number) => (100 - c) * 3 / 2], ['N', 'Newton (°N)', (v: number) => v * 100 / 33, (c: number) => c * 33 / 100], ['Rø', 'Rømer (°Rø)', (v: number) => (v - 7.5) * 40 / 21, (c: number) => c * 21 / 40 + 7.5],
].map(u => (typeof u[2] === 'number' ? [u[0], u[1], (v: number) => v, (c: number) => c] : u)) as Unit[], 'Any value below absolute zero (−273.15 °C) is rejected.',
  (v, from) => { const u = TEMPERATURE.units.find(x => x[0] === from)!; return (u[2] as (v: number) => number)(v) < -273.15 - 1e-9 ? 'That is below absolute zero.' : undefined; });

export const TEMP_INTERVAL = q('temperature-interval', 'Temperature interval', ['K', 'F'], lin([
  ['K', 'Kelvins (= °C)', 1], ['C', 'Degrees Celsius', 1], ['F', 'Degrees Fahrenheit', 5 / 9], ['R', 'Degrees Rankine', 5 / 9], ['Re', 'Degrees Réaumur', 1.25], ['De', 'Degrees Delisle', 2 / 3], ['N', 'Degrees Newton', 100 / 33], ['Rø', 'Degrees Rømer', 40 / 21],
]), 'For differences between two temperatures, not absolute readings — a 10 °C rise is an 18 °F rise.');

const BTUH = BTU / H1, KCAL = 1000 * CAL;
export const THERMAL_EXPANSION = q('thermal-expansion', 'Thermal expansion', ['1/K', '1/F'], lin([
  ['1/K', 'Per kelvin', 1], ['1/C', 'Per degree Celsius', 1], ['1/F', 'Per degree Fahrenheit', 9 / 5], ['1/R', 'Per degree Rankine', 9 / 5], ['ppm/K', 'Parts per million per kelvin', 1e-6], ['ppm/C', 'ppm per degree Celsius', 1e-6], ['ppm/F', 'ppm per degree Fahrenheit', 1.8e-6], ['µm/m·K', 'Micrometers per meter-kelvin', 1e-6], ['%/K', 'Percent per kelvin', 0.01],
]));
export const THERMAL_RESISTANCE = q('thermal-resistance', 'Thermal resistance', ['K/W', 'F·h/BTU'], lin([
  ['K/W', 'Kelvins per watt', 1], ['C/W', 'Degrees Celsius per watt', 1], ['K/kW', 'Kelvins per kilowatt', 1e-3], ['K/mW', 'Kelvins per milliwatt', 1e3], ['F·h/BTU', 'Fahrenheit hours per BTU (IT)', (5 / 9) / BTUH], ['F·s/BTU', 'Fahrenheit seconds per BTU (IT)', (5 / 9) / BTU], ['K·h/kcal', 'Kelvin hours per kilocalorie (th)', H1 / KCAL], ['K·s/J', 'Kelvin seconds per joule', 1],
]));
export const THERMAL_CONDUCTIVITY = q('thermal-conductivity', 'Thermal conductivity', ['W/m·K', 'BTU/h·ft·F'], lin([
  ['W/m·K', 'Watts per meter-kelvin', 1], ['W/cm·K', 'Watts per centimeter-kelvin', 100], ['kW/m·K', 'Kilowatts per meter-kelvin', 1000], ['mW/m·K', 'Milliwatts per meter-kelvin', 1e-3], ['cal/s·cm·C', 'Calories (th) per second-centimeter-°C', CAL * 100], ['kcal/h·m·C', 'Kilocalories (th) per hour-meter-°C', KCAL / H1],
  ['BTU/h·ft·F', 'BTU (IT) per hour-foot-°F', BTUH / (FT * 5 / 9)], ['BTU·in/h·ft²·F', 'BTU (IT) inch per hour-square foot-°F', BTUH * IN / (SQFT * 5 / 9)], ['BTU·in/s·ft²·F', 'BTU (IT) inch per second-square foot-°F', BTU * IN / (SQFT * 5 / 9)], ['BTU/s·ft·F', 'BTU (IT) per second-foot-°F', BTU / (FT * 5 / 9)],
]));
export const SPECIFIC_HEAT = q('specific-heat', 'Specific heat capacity', ['J/kg·K', 'cal/g·C'], lin([
  ['J/kg·K', 'Joules per kilogram-kelvin', 1], ['kJ/kg·K', 'Kilojoules per kilogram-kelvin', 1000], ['J/g·K', 'Joules per gram-kelvin', 1000], ['J/g·C', 'Joules per gram-°C', 1000], ['cal/g·C', 'Calories (th) per gram-°C', 4184], ['kcal/kg·C', 'Kilocalories (th) per kilogram-°C', 4184],
  ['calIT/g·C', 'Calories (IT) per gram-°C', 4186.8], ['BTU/lb·F', 'BTU (IT) per pound-°F', BTU / (LB * 5 / 9)], ['BTU/lb·R', 'BTU (IT) per pound-°R', BTU / (LB * 5 / 9)], ['Wh/kg·K', 'Watt-hours per kilogram-kelvin', 3600], ['kWh/kg·K', 'Kilowatt-hours per kilogram-kelvin', 3.6e6],
]));
export const ENERGY_DENSITY = q('energy-density', 'Energy density & heating value (per volume)', ['MJ/m³', 'BTU/ft³'], lin([
  ['J/m³', 'Joules per cubic meter', 1], ['kJ/m³', 'Kilojoules per cubic meter', 1e3], ['MJ/m³', 'Megajoules per cubic meter', 1e6], ['J/L', 'Joules per liter', 1e3], ['kJ/L', 'Kilojoules per liter', 1e6], ['cal/cm³', 'Calories (th) per cubic centimeter', CAL * 1e6], ['kcal/m³', 'Kilocalories (th) per cubic meter', KCAL], ['kcal/L', 'Kilocalories (th) per liter', KCAL * 1e3],
  ['Wh/L', 'Watt-hours per liter', 3.6e6], ['kWh/m³', 'Kilowatt-hours per cubic meter', 3.6e6], ['BTU/ft³', 'BTU (IT) per cubic foot', BTU / CUFT], ['BTU/gal', 'BTU (IT) per US gallon', BTU / GAL], ['therm/ft³', 'Therms (US) per cubic foot', 1.054804e8 / CUFT],
  ['MJ/L', 'Megajoules per liter', 1e9], ['CHU/ft³', 'Centigrade heat units per cubic foot', 1899.100534716 / CUFT], ['therm/igal', 'Therms (EC) per imperial gallon', 1.05505585262e8 / IGAL],
]), 'Energy stored per unit volume, also the heating (calorific) value of a gas or liquid fuel.');
export const HEAT_FLUX = q('heat-flux-density', 'Heat flux density', ['W/m²', 'BTU/h·ft²'], lin([
  ['W/m²', 'Watts per square meter', 1], ['kW/m²', 'Kilowatts per square meter', 1e3], ['mW/m²', 'Milliwatts per square meter', 1e-3], ['W/cm²', 'Watts per square centimeter', 1e4], ['W/in²', 'Watts per square inch', 1 / (IN * IN)], ['W/ft²', 'Watts per square foot', 1 / SQFT],
  ['BTU/s·ft²', 'BTU (IT) per second-square foot', BTU / SQFT], ['BTU/min·ft²', 'BTU (IT) per minute-square foot', BTU / 60 / SQFT], ['BTU/h·ft²', 'BTU (IT) per hour-square foot', BTUH / SQFT], ['cal/s·cm²', 'Calories (th) per second-square centimeter', CAL * 1e4], ['cal/min·cm²', 'Calories (th) per minute-square centimeter', CAL * 1e4 / 60], ['kcal/h·m²', 'Kilocalories (th) per hour-square meter', KCAL / H1], ['erg/s·cm²', 'Ergs per second-square centimeter', 1e-3],
]));
export const HEAT_TRANSFER = q('heat-transfer-coefficient', 'Heat transfer coefficient', ['W/m²·K', 'BTU/h·ft²·F'], lin([
  ['W/m²·K', 'Watts per square meter-kelvin', 1], ['kW/m²·K', 'Kilowatts per square meter-kelvin', 1e3], ['W/cm²·C', 'Watts per square centimeter-°C', 1e4], ['W/m²·C', 'Watts per square meter-°C', 1],
  ['BTU/h·ft²·F', 'BTU (IT) per hour-square foot-°F', BTUH / (SQFT * 5 / 9)], ['BTU/s·ft²·F', 'BTU (IT) per second-square foot-°F', BTU / (SQFT * 5 / 9)], ['cal/s·cm²·C', 'Calories (th) per second-square centimeter-°C', CAL * 1e4], ['kcal/h·m²·C', 'Kilocalories (th) per hour-square meter-°C', KCAL / H1], ['kcalIT/h·m²·K', 'Kilocalories (IT) per hour-square meter-K', 1.163],
]));

// ── Time, speed and motion ───────────────────────────────────────────────
export const TIME = q('time', 'Time', ['h', 'min'], lin([
  ['s', 'Seconds', 1], ['ms', 'Milliseconds', 1e-3], ['µs', 'Microseconds', 1e-6], ['ns', 'Nanoseconds', 1e-9], ['ps', 'Picoseconds', 1e-12], ['fs', 'Femtoseconds', 1e-15], ['sh', 'Shakes', 1e-8],
  ['min', 'Minutes', 60], ['h', 'Hours', H1], ['d', 'Days', DAY], ['wk', 'Weeks', 7 * DAY], ['fn', 'Fortnights', 14 * DAY], ['mo', 'Months (average, 30.4375 d)', 30.4375 * DAY], ['yr', 'Years (365.25 d)', 365.25 * DAY], ['yr365', 'Years (365 d)', 365 * DAY],
  ['dec', 'Decades', 3652.5 * DAY], ['cent', 'Centuries', 36525 * DAY], ['mill', 'Millennia', 365250 * DAY], ['sd', 'Sidereal days', 86164.0905], ['lunar', 'Synodic months (29.53 d)', 29.530588853 * DAY],
]));
export const SPEED = q('speed', 'Speed & velocity', ['km/h', 'mph'], lin([
  ['m/s', 'Meters per second', 1], ['km/h', 'Kilometers per hour', 1 / 3.6], ['km/s', 'Kilometers per second', 1000], ['cm/s', 'Centimeters per second', 0.01], ['mm/s', 'Millimeters per second', 1e-3], ['m/min', 'Meters per minute', 1 / 60], ['m/h', 'Meters per hour', 1 / H1],
  ['mph', 'Miles per hour', 0.44704], ['mi/s', 'Miles per second', MI], ['mi/min', 'Miles per minute', MI / 60], ['ft/s', 'Feet per second', FT], ['ft/min', 'Feet per minute', FT / 60], ['ft/h', 'Feet per hour', FT / H1], ['in/s', 'Inches per second', IN], ['yd/s', 'Yards per second', 0.9144],
  ['kn', 'Knots', 1852 / H1], ['mach', 'Mach (sea level, 15 °C: 340.29 m/s)', 340.29], ['c', 'Speed of light', C],
]));
export const ACCELERATION = q('acceleration', 'Acceleration', ['m/s²', 'g'], lin([
  ['m/s²', 'Meters per second squared', 1], ['km/s²', 'Kilometers per second squared', 1000], ['cm/s²', 'Gal (centimeters per second squared)', 0.01], ['mGal', 'Milligal', 1e-5], ['mm/s²', 'Millimeters per second squared', 1e-3], ['km/h·s', 'Kilometers per hour per second', 1 / 3.6], ['mph/s', 'Miles per hour per second', 0.44704],
  ['ft/s²', 'Feet per second squared', FT], ['in/s²', 'Inches per second squared', IN], ['mi/s²', 'Miles per second squared', MI], ['kn/s', 'Knots per second', 1852 / H1], ['g', 'Standard gravity (g)', G0],
]));
export const ANGLE = q('angle', 'Angle', ['deg', 'rad'], lin([
  ['deg', 'Degrees', DEG], ['rad', 'Radians', 1], ['mrad', 'Milliradians', 1e-3], ['µrad', 'Microradians', 1e-6], ['′', 'Arcminutes', DEG / 60], ['″', 'Arcseconds', DEG / 3600], ['mas', 'Milliarcseconds', DEG / 3.6e6], ['grad', 'Gradians (gon)', Math.PI / 200],
  ['turn', 'Turns (revolutions)', TURN], ['quad', 'Quadrants', Math.PI / 2], ['sext', 'Sextants', Math.PI / 3], ['oct', 'Octants', Math.PI / 4], ['sign', 'Signs (30°)', Math.PI / 6], ['pt', 'Compass points', TURN / 32], ['hr', 'Hour angles', TURN / 24], ['mil', 'Mils (NATO, 1/6400)', TURN / 6400], ['milSU', 'Mils (USSR, 1/6000)', TURN / 6000],
]));
export const ANGULAR_VELOCITY = q('angular-velocity', 'Angular velocity', ['rpm', 'rad/s'], lin([
  ['rad/s', 'Radians per second', 1], ['rad/min', 'Radians per minute', 1 / 60], ['rad/h', 'Radians per hour', 1 / H1], ['deg/s', 'Degrees per second', DEG], ['deg/min', 'Degrees per minute', DEG / 60], ['deg/h', 'Degrees per hour', DEG / H1],
  ['rev/s', 'Revolutions per second', TURN], ['rpm', 'Revolutions per minute', TURN / 60], ['rev/h', 'Revolutions per hour', TURN / H1], ['rev/d', 'Revolutions per day', TURN / DAY], ['gon/s', 'Gradians per second', Math.PI / 200],
]));
export const ANGULAR_ACCEL = q('angular-acceleration', 'Angular acceleration', ['rad/s²', 'rpm/s'], lin([
  ['rad/s²', 'Radians per second squared', 1], ['rad/min²', 'Radians per minute squared', 1 / 3600], ['deg/s²', 'Degrees per second squared', DEG], ['deg/min²', 'Degrees per minute squared', DEG / 3600], ['rev/s²', 'Revolutions per second squared', TURN], ['rev/min²', 'Revolutions per minute squared', TURN / 3600], ['rpm/s', 'Revolutions per minute per second', TURN / 60], ['rpm/min', 'Revolutions per minute per minute', TURN / 3600],
]));
export const FREQUENCY = q('frequency', 'Frequency', ['MHz', 'GHz'], lin([
  ['Hz', 'Hertz', 1], ['mHz', 'Millihertz', 1e-3], ['µHz', 'Microhertz', 1e-6], ['kHz', 'Kilohertz', 1e3], ['MHz', 'Megahertz', 1e6], ['GHz', 'Gigahertz', 1e9], ['THz', 'Terahertz', 1e12], ['PHz', 'Petahertz', 1e15],
  ['cps', 'Cycles per second', 1], ['rpm', 'Revolutions per minute', 1 / 60], ['bpm', 'Beats per minute', 1 / 60], ['/h', 'Per hour', 1 / H1], ['/d', 'Per day', 1 / DAY], ['fl', 'Frames per second', 1],
]));
const wl = (key: string, label: string, m: number): Unit => [key, label, (v: number) => C / (v * m), (f: number) => C / (f * m)];
export const WAVELENGTH = q('frequency-wavelength', 'Frequency ↔ wavelength', ['MHz', 'm'], [
  ['Hz', 'Hertz', 1], ['kHz', 'Kilohertz', 1e3], ['MHz', 'Megahertz', 1e6], ['GHz', 'Gigahertz', 1e9], ['THz', 'Terahertz', 1e12], ['PHz', 'Petahertz', 1e15],
  wl('km', 'Wavelength, kilometers', 1e3), wl('m', 'Wavelength, meters', 1), wl('cm', 'Wavelength, centimeters', 0.01), wl('mm', 'Wavelength, millimeters', 1e-3), wl('µm', 'Wavelength, micrometers', 1e-6), wl('nm', 'Wavelength, nanometers', 1e-9), wl('Å', 'Wavelength, ångströms', 1e-10), wl('ft', 'Wavelength, feet', FT), wl('in', 'Wavelength, inches', IN),
  ['cm⁻¹', 'Wavenumber (cm⁻¹)', 100 * C], ['eV', 'Photon energy (eV)', EV / H], ['J', 'Photon energy (J)', 1 / H],
], 'Wavelengths are in vacuum: λ = c ÷ f, with c = 299 792 458 m/s. Photon energy uses E = hf.');

// ── Force, pressure, energy and power ────────────────────────────────────
export const FORCE = q('force', 'Force', ['N', 'lbf'], lin([
  ['N', 'Newtons', 1], ['kN', 'Kilonewtons', 1e3], ['MN', 'Meganewtons', 1e6], ['mN', 'Millinewtons', 1e-3], ['µN', 'Micronewtons', 1e-6], ['dyn', 'Dynes', 1e-5], ['sn', 'Sthènes', 1e3],
  ['kgf', 'Kilogram-force (kilopond)', G0], ['gf', 'Gram-force', G0 / 1000], ['tf', 'Tonne-force', G0 * 1000], ['lbf', 'Pound-force', LB * G0], ['ozf', 'Ounce-force', OZ * G0], ['kip', 'Kips', 1000 * LB * G0], ['tonf', 'Short tons-force', 2000 * LB * G0], ['ltonf', 'Long tons-force', 2240 * LB * G0], ['pdl', 'Poundals', LB * FT],
]));
export const TORQUE = q('torque', 'Torque & moment of force', ['N·m', 'lbf·ft'], lin([
  ['N·m', 'Newton meters', 1], ['kN·m', 'Kilonewton meters', 1e3], ['N·cm', 'Newton centimeters', 0.01], ['N·mm', 'Newton millimeters', 1e-3], ['mN·m', 'Millinewton meters', 1e-3], ['dyn·m', 'Dyne meters', 1e-5], ['dyn·cm', 'Dyne centimeters', 1e-7],
  ['kgf·m', 'Kilogram-force meters', G0], ['kgf·cm', 'Kilogram-force centimeters', G0 / 100], ['kgf·mm', 'Kilogram-force millimeters', G0 / 1000], ['gf·cm', 'Gram-force centimeters', G0 / 1e5],
  ['lbf·ft', 'Pound-force feet', LB * G0 * FT], ['lbf·in', 'Pound-force inches', LB * G0 * IN], ['ozf·ft', 'Ounce-force feet', OZ * G0 * FT], ['ozf·in', 'Ounce-force inches', OZ * G0 * IN], ['kip·ft', 'Kip-feet', 1000 * LB * G0 * FT], ['pdl·ft', 'Poundal feet', LB * FT * FT],
]), 'Torque and moment of force share the same units.');

const MMHG = 133.322387415, MMH2O = G0, PSI = LB * G0 / (IN * IN);
export const PRESSURE = q('pressure', 'Pressure & stress', ['bar', 'psi'], lin([
  ['Pa', 'Pascals', 1], ['hPa', 'Hectopascals', 100], ['kPa', 'Kilopascals', 1e3], ['MPa', 'Megapascals', 1e6], ['GPa', 'Gigapascals', 1e9], ['mPa', 'Millipascals', 1e-3], ['N/m²', 'Newtons per square meter', 1], ['N/mm²', 'Newtons per square millimeter', 1e6],
  ['bar', 'Bar', 1e5], ['mbar', 'Millibar', 100], ['µbar', 'Microbar (barye)', 0.1], ['dyn/cm²', 'Dynes per square centimeter', 0.1], ['atm', 'Standard atmospheres', ATM], ['at', 'Technical atmospheres', 98066.5], ['kgf/cm²', 'Kilogram-force per square cm', 98066.5], ['kgf/m²', 'Kilogram-force per square meter', G0],
  ['psi', 'Pounds per square inch', PSI], ['ksi', 'Kilopounds per square inch', 1000 * PSI], ['psf', 'Pounds per square foot', LB * G0 / SQFT], ['tsi', 'Short tons-force per square inch', 2000 * PSI], ['pdl/ft²', 'Poundals per square foot', LB * FT / SQFT],
  ['mmHg', 'Millimeters of mercury', MMHG], ['torr', 'Torr', ATM / 760], ['cmHg', 'Centimeters of mercury', 10 * MMHG], ['inHg', 'Inches of mercury', 3386.389], ['mmH₂O', 'Millimeters of water', MMH2O], ['cmH₂O', 'Centimeters of water', 10 * MMH2O], ['mH₂O', 'Meters of water', 1000 * MMH2O], ['inH₂O', 'Inches of water (conventional)', 249.08891], ['ftH₂O', 'Feet of water (conventional)', 2989.06692],
]));

const HPH = HP * H1;
export const ENERGY = q('energy', 'Energy & work', ['kcal', 'kJ'], lin([
  ['J', 'Joules', 1], ['kJ', 'Kilojoules', 1e3], ['MJ', 'Megajoules', 1e6], ['GJ', 'Gigajoules', 1e9], ['TJ', 'Terajoules', 1e12], ['mJ', 'Millijoules', 1e-3], ['µJ', 'Microjoules', 1e-6], ['nJ', 'Nanojoules', 1e-9], ['N·m', 'Newton meters', 1],
  ['Wh', 'Watt-hours', 3600], ['kWh', 'Kilowatt-hours', 3.6e6], ['MWh', 'Megawatt-hours', 3.6e9], ['GWh', 'Gigawatt-hours', 3.6e12], ['TWh', 'Terawatt-hours', 3.6e15], ['Ws', 'Watt-seconds', 1],
  ['cal', 'Calories (thermochemical)', CAL], ['kcal', 'Kilocalories (food Calorie)', KCAL], ['calIT', 'Calories (IT)', CALIT], ['kcalIT', 'Kilocalories (IT)', 1000 * CALIT],
  ['BTU', 'BTU (IT)', BTU], ['BTUth', 'BTU (thermochemical)', 1054.350264488889], ['MBTU', 'Thousand BTU (MBtu)', 1000 * BTU], ['MMBTU', 'Million BTU (MMBtu)', 1e6 * BTU], ['therm', 'Therms (US)', 1.054804e8], ['thermEC', 'Therms (EC)', 1.05505585262e8],
  ['ft·lbf', 'Foot-pounds force', LB * G0 * FT], ['in·lbf', 'Inch-pounds force', LB * G0 * IN], ['ft·pdl', 'Foot-poundals', LB * FT * FT], ['hp·h', 'Horsepower-hours (mechanical)', HPH], ['PSh', 'Metric horsepower-hours', 735.49875 * H1],
  ['kgf·m', 'Kilogram-force meters', G0], ['erg', 'Ergs', 1e-7], ['L·atm', 'Liter-atmospheres', ATM * 1e-3],
  ['eV', 'Electronvolts', EV], ['keV', 'Kiloelectronvolts', EV * 1e3], ['MeV', 'Megaelectronvolts', EV * 1e6], ['GeV', 'Gigaelectronvolts', EV * 1e9], ['Ha', 'Hartrees', 4.3597447222e-18], ['Ry', 'Rydbergs', 2.1798723611e-18],
  ['tTNT', 'Tons of TNT', 4.184e9], ['ktTNT', 'Kilotons of TNT', 4.184e12], ['MtTNT', 'Megatons of TNT', 4.184e15], ['toe', 'Tonnes of oil equivalent', 4.1868e10], ['boe', 'Barrels of oil equivalent', 6.1178632e9], ['tce', 'Tonnes of coal equivalent', 2.9307e10],
]), 'Calories are thermochemical (4.184 J) unless marked IT (4.1868 J). The food “Calorie” is the kilocalorie.');

export const POWER = q('power', 'Power', ['kW', 'hp'], lin([
  ['W', 'Watts', 1], ['kW', 'Kilowatts', 1e3], ['MW', 'Megawatts', 1e6], ['GW', 'Gigawatts', 1e9], ['TW', 'Terawatts', 1e12], ['mW', 'Milliwatts', 1e-3], ['µW', 'Microwatts', 1e-6], ['nW', 'Nanowatts', 1e-9], ['J/s', 'Joules per second', 1], ['J/h', 'Joules per hour', 1 / H1], ['kJ/h', 'Kilojoules per hour', 1e3 / H1],
  ['hp', 'Horsepower (mechanical)', HP], ['PS', 'Horsepower (metric: PS, CV, pk)', 735.49875], ['hpe', 'Horsepower (electric)', 746], ['hpb', 'Horsepower (boiler)', 9809.5], ['hpw', 'Horsepower (water)', 746.043],
  ['BTU/s', 'BTU (IT) per second', BTU], ['BTU/min', 'BTU (IT) per minute', BTU / 60], ['BTU/h', 'BTU (IT) per hour', BTUH], ['MBH', 'Thousand BTU per hour (MBH)', 1000 * BTUH], ['cal/s', 'Calories (th) per second', CAL], ['kcal/h', 'Kilocalories (th) per hour', KCAL / H1], ['kcal/s', 'Kilocalories (th) per second', KCAL],
  ['ft·lbf/s', 'Foot-pounds force per second', LB * G0 * FT], ['ft·lbf/min', 'Foot-pounds force per minute', LB * G0 * FT / 60], ['ft·lbf/h', 'Foot-pounds force per hour', LB * G0 * FT / H1], ['erg/s', 'Ergs per second', 1e-7], ['kgf·m/s', 'Kilogram-force meters per second', G0],
  ['TR', 'Tons of refrigeration', 3516.852842067], ['lusec', 'Lusecs', 1.33322e-4],
]));

// Fuel economy: base is km per liter; "per 100" and gallon-per-mile forms are reciprocals.
const KMPL_USMPG = MI / 1000 / (GAL * 1000), KMPL_UKMPG = MI / 1000 / (IGAL * 1000);
const recip = (key: string, label: string, k: number): Unit => [key, label, (v: number) => k / v, (b: number) => k / b];
export const FUEL_ECONOMY = q('fuel-economy', 'Fuel economy', ['L/100km', 'mi/gal'], [
  ['km/L', 'Kilometers per liter', 1], ['mi/L', 'Miles per liter', MI / 1000], ['km/gal', 'Kilometers per US gallon', 1 / (GAL * 1000)], ['mi/gal', 'Miles per US gallon (mpg)', KMPL_USMPG], ['mi/igal', 'Miles per imperial gallon (mpg UK)', KMPL_UKMPG], ['m/L', 'Meters per liter', 1e-3],
  recip('L/100km', 'Liters per 100 km', 100), recip('L/km', 'Liters per kilometer', 1), recip('L/100mi', 'Liters per 100 miles', MI / 10), recip('gal/100mi', 'US gallons per 100 miles', KMPL_USMPG * 100), recip('igal/100mi', 'Imperial gallons per 100 miles', KMPL_UKMPG * 100),
  ['km/m³', 'Kilometers per cubic meter', 1e-3],
], 'Distance-per-volume and volume-per-distance units run in opposite directions: a higher mpg means a lower L/100 km.', (v, from) => (from.includes('/100') || from === 'L/km') && v === 0 ? 'Fuel use per distance cannot be zero.' : undefined);

export const FUEL_MASS = q('fuel-efficiency-mass', 'Specific fuel consumption (mass)', ['g/kWh', 'lb/hp·h'], lin([
  ['kg/J', 'Kilograms per joule', 1], ['kg/MJ', 'Kilograms per megajoule', 1e-6], ['g/MJ', 'Grams per megajoule', 1e-9], ['g/kJ', 'Grams per kilojoule', 1e-6], ['kg/kWh', 'Kilograms per kilowatt-hour', 1 / 3.6e6], ['g/kWh', 'Grams per kilowatt-hour', 1e-3 / 3.6e6], ['lb/kWh', 'Pounds per kilowatt-hour', LB / 3.6e6], ['lb/hp·h', 'Pounds per horsepower-hour', LB / HPH], ['g/PS·h', 'Grams per metric horsepower-hour', 1e-3 / (735.49875 * H1)], ['lb/BTU', 'Pounds per BTU (IT)', LB / BTU], ['lb/MBTU', 'Pounds per million BTU', LB / (1e6 * BTU)],
]), 'Mass of fuel burned per unit of energy delivered. Lower is better.');
export const FUEL_VOLUME = q('fuel-efficiency-volume', 'Specific fuel consumption (volume)', ['L/kWh', 'gal/hp·h'], lin([
  ['m³/J', 'Cubic meters per joule', 1], ['L/MJ', 'Liters per megajoule', 1e-3 / 1e6], ['mL/kJ', 'Milliliters per kilojoule', 1e-6 / 1e3], ['L/kWh', 'Liters per kilowatt-hour', 1e-3 / 3.6e6], ['L/hp·h', 'Liters per horsepower-hour', 1e-3 / HPH], ['gal/kWh', 'US gallons per kilowatt-hour', GAL / 3.6e6], ['gal/hp·h', 'US gallons per horsepower-hour', GAL / HPH], ['igal/hp·h', 'Imperial gallons per horsepower-hour', IGAL / HPH], ['gal/MBTU', 'US gallons per million BTU', GAL / (1e6 * BTU)], ['ft³/MBTU', 'Cubic feet per million BTU', CUFT / (1e6 * BTU)],
]), 'Volume of fuel burned per unit of energy delivered. Lower is better.');

// ── Data ─────────────────────────────────────────────────────────────────
const dec = ['k', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y'], bin = ['Ki', 'Mi', 'Gi', 'Ti', 'Pi', 'Ei', 'Zi', 'Yi'];
const decName = ['kilo', 'mega', 'giga', 'tera', 'peta', 'exa', 'zetta', 'yotta'], binName = ['kibi', 'mebi', 'gibi', 'tebi', 'pebi', 'exbi', 'zebi', 'yobi'];
const dataUnits = (suffixBit: string, suffixByte: string, bitName: string, byteName: string, perSec: string): Unit[] => [
  ...dec.map((p, i): Unit => [`${p}${suffixBit}${perSec}`, `${decName[i][0].toUpperCase()}${decName[i].slice(1)}${bitName}`, 1000 ** (i + 1)]),
  ...bin.map((p, i): Unit => [`${p}${suffixBit}${perSec}`, `${binName[i][0].toUpperCase()}${binName[i].slice(1)}${bitName}`, 1024 ** (i + 1)]),
  ...dec.map((p, i): Unit => [`${p}${suffixByte}${perSec}`, `${decName[i][0].toUpperCase()}${decName[i].slice(1)}${byteName}`, 8 * 1000 ** (i + 1)]),
  ...bin.map((p, i): Unit => [`${p}${suffixByte}${perSec}`, `${binName[i][0].toUpperCase()}${binName[i].slice(1)}${byteName}`, 8 * 1024 ** (i + 1)]),
];
export const DATA_STORAGE = q('data-storage', 'Data storage', ['GB', 'GiB'], lin([
  ['bit', 'Bits', 1], ['nibble', 'Nibbles', 4], ['B', 'Bytes', 8], ['word', 'Words (16-bit)', 16], ['dword', 'Double words (32-bit)', 32], ['qword', 'Quad words (64-bit)', 64],
  ...dataUnits('b', 'B', 'bits', 'bytes', ''),
  ['floppy', 'Floppy disks (1.44 MB)', 8 * 1474560], ['cd', 'CDs (700 MiB)', 8 * 700 * 1048576], ['dvd', 'DVDs (4.7 GB)', 8 * 4.7e9], ['dvddl', 'Dual-layer DVDs (8.5 GB)', 8 * 8.5e9], ['bd', 'Blu-ray discs (25 GB)', 8 * 25e9], ['bddl', 'Dual-layer Blu-ray (50 GB)', 8 * 50e9],
]), 'Decimal units (kB, MB, GB…) are powers of 1000; binary units (KiB, MiB, GiB…) are powers of 1024. Capital B is a byte, lowercase b a bit.');
export const DATA_TRANSFER = q('data-transfer', 'Data transfer rate', ['Mb/s', 'MB/s'], lin([
  ['b/s', 'Bits per second', 1], ['B/s', 'Bytes per second', 8],
  ...dataUnits('b', 'B', 'bits per second', 'bytes per second', '/s'),
  ['modem56', '56k modem', 56000], ['isdn', 'ISDN (2 B channels)', 128000], ['T1', 'T1 line', 1.544e6], ['E1', 'E1 line', 2.048e6], ['T3', 'T3 line', 44.736e6],
  ['eth10', 'Ethernet 10BASE-T', 1e7], ['eth100', 'Fast Ethernet', 1e8], ['eth1G', 'Gigabit Ethernet', 1e9], ['eth10G', '10 Gigabit Ethernet', 1e10],
  ['OC-1', 'OC-1', 51.84e6], ['OC-3', 'OC-3', 155.52e6], ['OC-12', 'OC-12', 622.08e6], ['OC-48', 'OC-48', 2488.32e6], ['OC-192', 'OC-192', 9953.28e6],
  ['usb1', 'USB 1.1 (12 Mbit/s)', 12e6], ['usb2', 'USB 2.0 (480 Mbit/s)', 480e6], ['usb3', 'USB 3.2 Gen 1 (5 Gbit/s)', 5e9], ['usb3g2', 'USB 3.2 Gen 2 (10 Gbit/s)', 10e9], ['tb3', 'Thunderbolt 3 (40 Gbit/s)', 40e9], ['sata3', 'SATA III (6 Gbit/s)', 6e9], ['fw400', 'FireWire 400', 400e6], ['fw800', 'FireWire 800', 800e6],
]), 'Nominal link speeds. Real throughput is lower once protocol overhead is counted.');

const PREFIXES: [string, string, number][] = [['quetta', 'Q', 1e30], ['ronna', 'R', 1e27], ['yotta', 'Y', 1e24], ['zetta', 'Z', 1e21], ['exa', 'E', 1e18], ['peta', 'P', 1e15], ['tera', 'T', 1e12], ['giga', 'G', 1e9], ['mega', 'M', 1e6], ['kilo', 'k', 1e3], ['hecto', 'h', 1e2], ['deca', 'da', 10], ['(none)', '1', 1],
  ['deci', 'd', 1e-1], ['centi', 'c', 1e-2], ['milli', 'm', 1e-3], ['micro', 'µ', 1e-6], ['nano', 'n', 1e-9], ['pico', 'p', 1e-12], ['femto', 'f', 1e-15], ['atto', 'a', 1e-18], ['zepto', 'z', 1e-21], ['yocto', 'y', 1e-24], ['ronto', 'r', 1e-27], ['quecto', 'q', 1e-30]];
export const SI_PREFIXES = q('prefixes', 'SI & binary prefixes', ['M', 'k'], lin([
  ...PREFIXES.map(([n, s, f]): Unit => [s === '1' ? '1' : s, s === '1' ? 'Base unit (×1)' : n[0].toUpperCase() + n.slice(1), f]),
  ...bin.map((p, i): Unit => [p, binName[i][0].toUpperCase() + binName[i].slice(1) + ' (binary)', 1024 ** (i + 1)]),
]), 'Converts a quantity written with one prefix into another (for example 5 mega → 5 000 kilo). The newest prefixes (quetta, ronna, ronto, quecto) were adopted in 2022.');

// ── Fluids and concentration ─────────────────────────────────────────────
const MIN = 60, GPM = GAL / MIN;
export const FLOW = q('flow', 'Flow (volume)', ['L/min', 'gal/min'], lin([
  ['m³/s', 'Cubic meters per second', 1], ['m³/min', 'Cubic meters per minute', 1 / MIN], ['m³/h', 'Cubic meters per hour', 1 / H1], ['m³/d', 'Cubic meters per day', 1 / DAY], ['L/s', 'Liters per second', 1e-3], ['L/min', 'Liters per minute', 1e-3 / MIN], ['L/h', 'Liters per hour', 1e-3 / H1], ['L/d', 'Liters per day', 1e-3 / DAY], ['mL/s', 'Milliliters per second', 1e-6], ['mL/min', 'Milliliters per minute', 1e-6 / MIN], ['ML/d', 'Megaliters per day', 1e3 / DAY],
  ['gal/s', 'US gallons per second', GAL], ['gal/min', 'US gallons per minute (GPM)', GPM], ['gal/h', 'US gallons per hour', GAL / H1], ['gal/d', 'US gallons per day', GAL / DAY], ['MGD', 'Million US gallons per day', 1e6 * GAL / DAY], ['igal/s', 'Imperial gallons per second', IGAL], ['igal/min', 'Imperial gallons per minute', IGAL / MIN], ['igal/h', 'Imperial gallons per hour', IGAL / H1],
  ['ft³/s', 'Cubic feet per second (cfs)', CUFT], ['ft³/min', 'Cubic feet per minute (CFM)', CUFT / MIN], ['ft³/h', 'Cubic feet per hour', CUFT / H1], ['in³/s', 'Cubic inches per second', IN ** 3], ['in³/min', 'Cubic inches per minute', IN ** 3 / MIN], ['yd³/min', 'Cubic yards per minute', 0.9144 ** 3 / MIN], ['bbl/d', 'Oil barrels per day', 42 * GAL / DAY], ['bbl/h', 'Oil barrels per hour', 42 * GAL / H1], ['acft/d', 'Acre-feet per day', 43560 * CUFT / DAY],
]));
export const FLOW_MASS = q('flow-mass', 'Flow (mass)', ['kg/h', 'lb/h'], lin([
  ['kg/s', 'Kilograms per second', 1], ['kg/min', 'Kilograms per minute', 1 / MIN], ['kg/h', 'Kilograms per hour', 1 / H1], ['kg/d', 'Kilograms per day', 1 / DAY], ['g/s', 'Grams per second', 1e-3], ['g/min', 'Grams per minute', 1e-3 / MIN], ['g/h', 'Grams per hour', 1e-3 / H1], ['mg/s', 'Milligrams per second', 1e-6], ['mg/min', 'Milligrams per minute', 1e-6 / MIN], ['t/h', 'Tonnes per hour', 1000 / H1], ['t/d', 'Tonnes per day', 1000 / DAY],
  ['lb/s', 'Pounds per second', LB], ['lb/min', 'Pounds per minute', LB / MIN], ['lb/h', 'Pounds per hour', LB / H1], ['lb/d', 'Pounds per day', LB / DAY], ['oz/s', 'Ounces per second', OZ], ['oz/min', 'Ounces per minute', OZ / MIN], ['tn/h', 'Short tons per hour', 2000 * LB / H1], ['tn/d', 'Short tons per day', 2000 * LB / DAY], ['lt/h', 'Long tons per hour', 2240 * LB / H1], ['gr/h', 'Grains per hour', LB / 7000 / H1],
]));
export const FLOW_MOLAR = q('flow-molar', 'Flow (molar)', ['mol/s', 'mol/min'], lin([
  ['mol/s', 'Moles per second', 1], ['mol/min', 'Moles per minute', 1 / MIN], ['mol/h', 'Moles per hour', 1 / H1], ['mol/d', 'Moles per day', 1 / DAY], ['mmol/s', 'Millimoles per second', 1e-3], ['mmol/min', 'Millimoles per minute', 1e-3 / MIN], ['mmol/h', 'Millimoles per hour', 1e-3 / H1], ['µmol/s', 'Micromoles per second', 1e-6], ['µmol/min', 'Micromoles per minute', 1e-6 / MIN],
  ['kmol/s', 'Kilomoles per second', 1e3], ['kmol/min', 'Kilomoles per minute', 1e3 / MIN], ['kmol/h', 'Kilomoles per hour', 1e3 / H1], ['lbmol/s', 'Pound-moles per second', 453.59237], ['lbmol/min', 'Pound-moles per minute', 453.59237 / MIN], ['lbmol/h', 'Pound-moles per hour', 453.59237 / H1],
]));
export const MASS_FLUX = q('mass-flux-density', 'Mass flux density', ['kg/s·m²', 'lb/h·ft²'], lin([
  ['kg/s·m²', 'Kilograms per second-square meter', 1], ['kg/h·m²', 'Kilograms per hour-square meter', 1 / H1], ['kg/s·cm²', 'Kilograms per second-square centimeter', 1e4], ['g/s·m²', 'Grams per second-square meter', 1e-3], ['g/s·cm²', 'Grams per second-square centimeter', 10], ['g/h·cm²', 'Grams per hour-square centimeter', 10 / H1], ['mg/s·m²', 'Milligrams per second-square meter', 1e-6],
  ['lb/s·ft²', 'Pounds per second-square foot', LB / SQFT], ['lb/min·ft²', 'Pounds per minute-square foot', LB / MIN / SQFT], ['lb/h·ft²', 'Pounds per hour-square foot', LB / H1 / SQFT], ['kg/h·ft²', 'Kilograms per hour-square foot', 1 / H1 / SQFT], ['lb/s·in²', 'Pounds per second-square inch', LB / (IN * IN)],
]));
export const CONC_MOLAR = q('concentration-molar', 'Concentration (molar)', ['mol/L', 'mmol/L'], lin([
  ['mol/m³', 'Moles per cubic meter', 1], ['mol/L', 'Moles per liter (molar, M)', 1000], ['mol/dm³', 'Moles per cubic decimeter', 1000], ['mol/cm³', 'Moles per cubic centimeter', 1e6], ['mol/mL', 'Moles per milliliter', 1e6], ['kmol/m³', 'Kilomoles per cubic meter', 1000],
  ['mmol/L', 'Millimoles per liter (mM)', 1], ['mmol/m³', 'Millimoles per cubic meter', 1e-3], ['mmol/mL', 'Millimoles per milliliter', 1000], ['µmol/L', 'Micromoles per liter (µM)', 1e-3], ['nmol/L', 'Nanomoles per liter (nM)', 1e-6], ['pmol/L', 'Picomoles per liter (pM)', 1e-9], ['µmol/mL', 'Micromoles per milliliter', 1], ['lbmol/ft³', 'Pound-moles per cubic foot', 453.59237 / CUFT], ['lbmol/gal', 'Pound-moles per US gallon', 453.59237 / GAL],
]), 'Pure unit conversion. To go between molarity and mass-based units you also need the molar mass — use the Chemistry tools for that.');
export const CONC_MASS = q('concentration-mass', 'Concentration (mass per volume)', ['g/L', 'mg/L'], lin([
  ['kg/m³', 'Kilograms per cubic meter', 1], ['g/L', 'Grams per liter', 1], ['g/m³', 'Grams per cubic meter', 1e-3], ['g/mL', 'Grams per milliliter', 1000], ['g/dL', 'Grams per deciliter', 10], ['g/100mL', 'Grams per 100 milliliters', 10], ['mg/L', 'Milligrams per liter', 1e-3], ['mg/dL', 'Milligrams per deciliter', 1e-2], ['mg/mL', 'Milligrams per milliliter', 1], ['µg/L', 'Micrograms per liter', 1e-6], ['µg/mL', 'Micrograms per milliliter', 1e-3], ['µg/dL', 'Micrograms per deciliter', 1e-5], ['ng/mL', 'Nanograms per milliliter', 1e-6], ['pg/mL', 'Picograms per milliliter', 1e-9],
  ['lb/gal', 'Pounds per US gallon', LB / GAL], ['lb/ft³', 'Pounds per cubic foot', LB / CUFT], ['oz/gal', 'Ounces per US gallon', OZ / GAL], ['gr/gal', 'Grains per US gallon', LB / 7000 / GAL], ['gr/ft³', 'Grains per cubic foot', LB / 7000 / CUFT],
]), 'In dilute water solutions 1 mg/L is about 1 ppm.');
export const CONC_RATIO = q('concentration-ratio', 'Fractions, % & ppm', ['%', 'ppm'], lin([
  ['1', 'Fraction (ratio)', 1], ['%', 'Percent', 0.01], ['‰', 'Per mille', 1e-3], ['bp', 'Basis points', 1e-4], ['ppm', 'Parts per million', 1e-6], ['ppb', 'Parts per billion (10⁹)', 1e-9], ['ppt', 'Parts per trillion (10¹²)', 1e-12], ['ppq', 'Parts per quadrillion', 1e-15],
]), 'Dimensionless proportions. The “billion” here is the short-scale 10⁹.');
export const VISCOSITY_DYN = q('viscosity-dynamic', 'Viscosity (dynamic)', ['cP', 'Pa·s'], lin([
  ['Pa·s', 'Pascal seconds', 1], ['mPa·s', 'Millipascal seconds', 1e-3], ['µPa·s', 'Micropascal seconds', 1e-6], ['N·s/m²', 'Newton seconds per square meter', 1], ['kg/m·s', 'Kilograms per meter-second', 1], ['kg/m·h', 'Kilograms per meter-hour', 1 / H1],
  ['P', 'Poise', 0.1], ['cP', 'Centipoise', 1e-3], ['dyn·s/cm²', 'Dyne seconds per square centimeter', 0.1], ['g/cm·s', 'Grams per centimeter-second', 0.1], ['lb/ft·s', 'Pounds per foot-second', LB / FT], ['lb/ft·h', 'Pounds per foot-hour', LB / FT / H1],
  ['lbf·s/ft²', 'Pound-force seconds per square foot', LB * G0 / SQFT], ['lbf·s/in²', 'Pound-force seconds per square inch (reyn)', LB * G0 / (IN * IN)], ['pdl·s/ft²', 'Poundal seconds per square foot', LB * FT / SQFT], ['kgf·s/m²', 'Kilogram-force seconds per square meter', G0],
]));
export const VISCOSITY_KIN = q('viscosity-kinematic', 'Viscosity (kinematic)', ['cSt', 'mm²/s'], lin([
  ['m²/s', 'Square meters per second', 1], ['m²/h', 'Square meters per hour', 1 / H1], ['cm²/s', 'Square centimeters per second', 1e-4], ['mm²/s', 'Square millimeters per second', 1e-6], ['St', 'Stokes', 1e-4], ['cSt', 'Centistokes', 1e-6],
  ['ft²/s', 'Square feet per second', SQFT], ['ft²/h', 'Square feet per hour', SQFT / H1], ['in²/s', 'Square inches per second', IN * IN],
]));
export const SURFACE_TENSION = q('surface-tension', 'Surface tension', ['mN/m', 'dyn/cm'], lin([
  ['N/m', 'Newtons per meter', 1], ['mN/m', 'Millinewtons per meter', 1e-3], ['N/cm', 'Newtons per centimeter', 100], ['dyn/cm', 'Dynes per centimeter', 1e-3], ['erg/cm²', 'Ergs per square centimeter', 1e-3], ['J/m²', 'Joules per square meter', 1], ['mJ/m²', 'Millijoules per square meter', 1e-3],
  ['kgf/m', 'Kilogram-force per meter', G0], ['gf/cm', 'Gram-force per centimeter', G0 / 10], ['lbf/ft', 'Pound-force per foot', LB * G0 / FT], ['lbf/in', 'Pound-force per inch', LB * G0 / IN], ['pdl/in', 'Poundals per inch', LB * FT / IN],
]));
const PERM0 = 5.72135e-11, PERM23 = 5.74525e-11;
export const PERMEANCE = q('permeance', 'Water-vapor permeance', ['perm', 'ng/Pa·s·m²'], lin([
  ['kg/Pa·s·m²', 'Kilograms per pascal-second-square meter', 1], ['g/Pa·s·m²', 'Grams per pascal-second-square meter', 1e-3], ['ng/Pa·s·m²', 'Nanograms per pascal-second-square meter', 1e-12], ['perm', 'US perms (0 °C)', PERM0], ['perm23', 'US perms (23 °C)', PERM23], ['metric perm', 'Metric perms (g/24h·m²·mmHg)', 1e-3 / DAY / MMHG],
]), 'Used for vapor barriers and building materials. US perms are grains per hour per square foot per inch of mercury.');
export const PERMEABILITY = q('permeability', 'Water-vapor permeability', ['perm·in', 'ng/Pa·s·m'], lin([
  ['kg/Pa·s·m', 'Kilograms per pascal-second-meter', 1], ['g/Pa·s·m', 'Grams per pascal-second-meter', 1e-3], ['ng/Pa·s·m', 'Nanograms per pascal-second-meter', 1e-12], ['perm·in', 'Perm-inches (0 °C)', PERM0 * IN], ['perm·in23', 'Perm-inches (23 °C)', PERM23 * IN], ['perm·cm', 'Perm-centimeters (0 °C)', PERM0 * 0.01],
]), 'Permeance multiplied by thickness. A property of the material rather than of one sample.');

// ── Electricity ──────────────────────────────────────────────────────────
const ABC = 10, STATC = 1 / (10 * C), STATV = C / 1e6, ABV = 1e-8, STATA = 1 / (10 * C);
const pre = (base: string, name: string, f = 1): Unit[] => [['k', 'kilo', 1e3], ['m', 'milli', 1e-3], ['µ', 'micro', 1e-6], ['n', 'nano', 1e-9], ['p', 'pico', 1e-12]].map(([p, n, k]) => [`${p}${base}`, `${(n as string)[0].toUpperCase()}${(n as string).slice(1)}${name}`, (k as number) * f] as Unit);
export const CHARGE = q('charge', 'Electric charge', ['C', 'mAh'], lin([
  ['C', 'Coulombs', 1], ...pre('C', 'coulombs'), ['A·s', 'Ampere-seconds', 1], ['A·min', 'Ampere-minutes', 60], ['Ah', 'Ampere-hours', H1], ['mAh', 'Milliampere-hours', 3.6], ['kAh', 'Kiloampere-hours', 3.6e6], ['e', 'Elementary charges', EV], ['F', 'Faradays', 96485.33212331], ['abC', 'Abcoulombs (EMU)', ABC], ['statC', 'Statcoulombs (franklin, esu)', STATC],
]), 'Handy for battery capacity: 1000 mAh = 3600 C.');
const perLen = (u: string, k: number): Unit[] => [[`${u}/m`, `${u === 'C' ? 'Coulombs' : u} per meter`, k], [`${u}/cm`, `${u === 'C' ? 'Coulombs' : u} per centimeter`, k * 100], [`${u}/in`, `${u === 'C' ? 'Coulombs' : u} per inch`, k / IN], [`${u}/ft`, `${u === 'C' ? 'Coulombs' : u} per foot`, k / FT], [`${u}/yd`, `${u === 'C' ? 'Coulombs' : u} per yard`, k / 0.9144], [`${u}/mi`, `${u === 'C' ? 'Coulombs' : u} per mile`, k / MI]];
export const LINEAR_CHARGE = q('linear-charge-density', 'Linear charge density', ['C/m', 'C/ft'], lin([...perLen('C', 1), ['µC/m', 'Microcoulombs per meter', 1e-6], ['nC/m', 'Nanocoulombs per meter', 1e-9], ['abC/m', 'Abcoulombs per meter', ABC], ['abC/cm', 'Abcoulombs per centimeter', ABC * 100], ['abC/in', 'Abcoulombs per inch', ABC / IN], ['statC/m', 'Statcoulombs per meter', STATC], ['statC/cm', 'Statcoulombs per centimeter', STATC * 100], ['statC/in', 'Statcoulombs per inch', STATC / IN]]));
export const SURFACE_CHARGE = q('surface-charge-density', 'Surface charge density', ['C/m²', 'C/cm²'], lin([
  ['C/m²', 'Coulombs per square meter', 1], ['C/cm²', 'Coulombs per square centimeter', 1e4], ['C/in²', 'Coulombs per square inch', 1 / (IN * IN)], ['C/ft²', 'Coulombs per square foot', 1 / SQFT], ['µC/m²', 'Microcoulombs per square meter', 1e-6], ['nC/m²', 'Nanocoulombs per square meter', 1e-9], ['mC/m²', 'Millicoulombs per square meter', 1e-3],
  ['abC/m²', 'Abcoulombs per square meter', ABC], ['abC/cm²', 'Abcoulombs per square centimeter', ABC * 1e4], ['abC/in²', 'Abcoulombs per square inch', ABC / (IN * IN)], ['statC/m²', 'Statcoulombs per square meter', STATC], ['statC/cm²', 'Statcoulombs per square centimeter', STATC * 1e4], ['statC/in²', 'Statcoulombs per square inch', STATC / (IN * IN)],
]));
export const VOLUME_CHARGE = q('volume-charge-density', 'Volume charge density', ['C/m³', 'C/cm³'], lin([
  ['C/m³', 'Coulombs per cubic meter', 1], ['C/cm³', 'Coulombs per cubic centimeter', 1e6], ['C/L', 'Coulombs per liter', 1e3], ['C/in³', 'Coulombs per cubic inch', 1 / IN ** 3], ['C/ft³', 'Coulombs per cubic foot', 1 / CUFT], ['µC/m³', 'Microcoulombs per cubic meter', 1e-6], ['nC/m³', 'Nanocoulombs per cubic meter', 1e-9], ['mC/m³', 'Millicoulombs per cubic meter', 1e-3],
  ['abC/m³', 'Abcoulombs per cubic meter', ABC], ['abC/cm³', 'Abcoulombs per cubic centimeter', ABC * 1e6], ['statC/m³', 'Statcoulombs per cubic meter', STATC], ['statC/cm³', 'Statcoulombs per cubic centimeter', STATC * 1e6],
]));
export const CURRENT = q('current', 'Electric current', ['A', 'mA'], lin([
  ['A', 'Amperes', 1], ['kA', 'Kiloamperes', 1e3], ['MA', 'Megaamperes', 1e6], ['mA', 'Milliamperes', 1e-3], ['µA', 'Microamperes', 1e-6], ['nA', 'Nanoamperes', 1e-9], ['pA', 'Picoamperes', 1e-12], ['C/s', 'Coulombs per second', 1], ['W/V', 'Watts per volt', 1], ['abA', 'Abamperes (biot)', 10], ['Bi', 'Biots', 10], ['statA', 'Statamperes', STATA],
]));
export const LINEAR_CURRENT = q('linear-current-density', 'Linear current density', ['A/m', 'A/cm'], lin([
  ['A/m', 'Amperes per meter', 1], ['A/cm', 'Amperes per centimeter', 100], ['A/mm', 'Amperes per millimeter', 1000], ['A/in', 'Amperes per inch', 1 / IN], ['A/ft', 'Amperes per foot', 1 / FT], ['kA/m', 'Kiloamperes per meter', 1e3], ['mA/m', 'Milliamperes per meter', 1e-3],
  ['abA/m', 'Abamperes per meter', 10], ['abA/cm', 'Abamperes per centimeter', 1000], ['abA/in', 'Abamperes per inch', 10 / IN], ['statA/m', 'Statamperes per meter', STATA], ['statA/cm', 'Statamperes per centimeter', STATA * 100], ['statA/in', 'Statamperes per inch', STATA / IN], ['Oe', 'Oersteds (equivalent)', 1000 / (4 * Math.PI)],
]));
export const SURFACE_CURRENT = q('surface-current-density', 'Surface current density', ['A/m²', 'A/cm²'], lin([
  ['A/m²', 'Amperes per square meter', 1], ['A/cm²', 'Amperes per square centimeter', 1e4], ['A/mm²', 'Amperes per square millimeter', 1e6], ['A/in²', 'Amperes per square inch', 1 / (IN * IN)], ['A/ft²', 'Amperes per square foot', 1 / SQFT], ['kA/m²', 'Kiloamperes per square meter', 1e3], ['mA/cm²', 'Milliamperes per square centimeter', 10], ['µA/cm²', 'Microamperes per square centimeter', 0.01],
  ['A/cmil', 'Amperes per circular mil', 1 / (Math.PI / 4 * 2.54e-5 ** 2)], ['abA/m²', 'Abamperes per square meter', 10], ['abA/cm²', 'Abamperes per square centimeter', 1e5], ['abA/in²', 'Abamperes per square inch', 10 / (IN * IN)], ['statA/m²', 'Statamperes per square meter', STATA], ['statA/cm²', 'Statamperes per square centimeter', STATA * 1e4], ['statA/in²', 'Statamperes per square inch', STATA / (IN * IN)],
]));
export const FIELD_STRENGTH = q('electric-field-strength', 'Electric field strength', ['V/m', 'kV/m'], lin([
  ['V/m', 'Volts per meter', 1], ['kV/m', 'Kilovolts per meter', 1e3], ['MV/m', 'Megavolts per meter', 1e6], ['mV/m', 'Millivolts per meter', 1e-3], ['µV/m', 'Microvolts per meter', 1e-6], ['V/cm', 'Volts per centimeter', 100], ['kV/cm', 'Kilovolts per centimeter', 1e5], ['V/mm', 'Volts per millimeter', 1e3], ['kV/mm', 'Kilovolts per millimeter', 1e6], ['V/in', 'Volts per inch', 1 / IN], ['V/ft', 'Volts per foot', 1 / FT], ['N/C', 'Newtons per coulomb', 1],
  ['abV/cm', 'Abvolts per centimeter', ABV * 100], ['statV/cm', 'Statvolts per centimeter', STATV * 100], ['statV/m', 'Statvolts per meter', STATV],
]));
export const POTENTIAL = q('electric-potential', 'Electric potential (voltage)', ['V', 'mV'], lin([
  ['V', 'Volts', 1], ['kV', 'Kilovolts', 1e3], ['MV', 'Megavolts', 1e6], ['GV', 'Gigavolts', 1e9], ['mV', 'Millivolts', 1e-3], ['µV', 'Microvolts', 1e-6], ['nV', 'Nanovolts', 1e-9], ['pV', 'Picovolts', 1e-12], ['W/A', 'Watts per ampere', 1], ['J/C', 'Joules per coulomb', 1], ['abV', 'Abvolts', ABV], ['statV', 'Statvolts', STATV],
]));
export const RESISTANCE = q('electric-resistance', 'Electric resistance', ['Ω', 'kΩ'], lin([
  ['Ω', 'Ohms', 1], ['kΩ', 'Kiloohms', 1e3], ['MΩ', 'Megaohms', 1e6], ['GΩ', 'Gigaohms', 1e9], ['TΩ', 'Teraohms', 1e12], ['mΩ', 'Milliohms', 1e-3], ['µΩ', 'Microohms', 1e-6], ['nΩ', 'Nanoohms', 1e-9], ['V/A', 'Volts per ampere', 1], ['abΩ', 'Abohms', 1e-9], ['statΩ', 'Statohms', 8.987551787368176e11], ['RK', 'von Klitzing constant (h/e²)', 25812.80745],
]));
export const RESISTIVITY = q('electric-resistivity', 'Electric resistivity', ['Ω·m', 'Ω·cm'], lin([
  ['Ω·m', 'Ohm meters', 1], ['Ω·cm', 'Ohm centimeters', 0.01], ['Ω·mm', 'Ohm millimeters', 1e-3], ['kΩ·m', 'Kiloohm meters', 1e3], ['MΩ·cm', 'Megaohm centimeters', 1e4], ['µΩ·m', 'Microohm meters', 1e-6], ['µΩ·cm', 'Microohm centimeters', 1e-8], ['nΩ·m', 'Nanoohm meters', 1e-9], ['mΩ·m', 'Milliohm meters', 1e-3],
  ['Ω·in', 'Ohm inches', IN], ['Ω·ft', 'Ohm feet', FT], ['Ω·cmil/ft', 'Ohm circular mils per foot', Math.PI / 4 * 2.54e-5 ** 2 / FT], ['Ω·mm²/m', 'Ohm square millimeters per meter', 1e-6], ['abΩ·cm', 'Abohm centimeters', 1e-11], ['statΩ·cm', 'Statohm centimeters', 8.987551787368176e9],
]));
export const CONDUCTANCE = q('electric-conductance', 'Electric conductance', ['S', 'mS'], lin([
  ['S', 'Siemens', 1], ['kS', 'Kilosiemens', 1e3], ['MS', 'Megasiemens', 1e6], ['mS', 'Millisiemens', 1e-3], ['µS', 'Microsiemens', 1e-6], ['nS', 'Nanosiemens', 1e-9], ['pS', 'Picosiemens', 1e-12], ['mho', 'Mhos', 1], ['mmho', 'Millimhos', 1e-3], ['µmho', 'Micromhos', 1e-6], ['A/V', 'Amperes per volt', 1], ['abmho', 'Abmhos (absiemens)', 1e9], ['statmho', 'Statmhos', 1 / 8.987551787368176e11], ['G0', 'Conductance quantum (2e²/h)', 7.748091729e-5],
]));
export const CONDUCTIVITY = q('electric-conductivity', 'Electric conductivity', ['S/m', 'mS/cm'], lin([
  ['S/m', 'Siemens per meter', 1], ['kS/m', 'Kilosiemens per meter', 1e3], ['MS/m', 'Megasiemens per meter', 1e6], ['mS/m', 'Millisiemens per meter', 1e-3], ['µS/m', 'Microsiemens per meter', 1e-6], ['pS/m', 'Picosiemens per meter', 1e-12], ['S/cm', 'Siemens per centimeter', 100], ['mS/cm', 'Millisiemens per centimeter', 0.1], ['µS/cm', 'Microsiemens per centimeter', 1e-4],
  ['mho/m', 'Mhos per meter', 1], ['mho/cm', 'Mhos per centimeter', 100], ['abmho/m', 'Abmhos per meter', 1e9], ['abmho/cm', 'Abmhos per centimeter', 1e11], ['statmho/m', 'Statmhos per meter', 1 / 8.987551787368176e11], ['%IACS', 'Percent IACS (copper standard)', 5.8e5],
]), 'In water testing 1 µS/cm is very roughly 0.5–0.7 ppm of dissolved solids; the exact ratio depends on the salts.');
export const CAPACITANCE = q('capacitance', 'Capacitance', ['µF', 'nF'], lin([
  ['F', 'Farads', 1], ['kF', 'Kilofarads', 1e3], ['mF', 'Millifarads', 1e-3], ['µF', 'Microfarads', 1e-6], ['nF', 'Nanofarads', 1e-9], ['pF', 'Picofarads', 1e-12], ['fF', 'Femtofarads', 1e-15], ['C/V', 'Coulombs per volt', 1], ['abF', 'Abfarads', 1e9], ['statF', 'Statfarads (cm)', 1.1126500560536184e-12],
]));
export const INDUCTANCE = q('inductance', 'Inductance', ['mH', 'µH'], lin([
  ['H', 'Henries', 1], ['kH', 'Kilohenries', 1e3], ['mH', 'Millihenries', 1e-3], ['µH', 'Microhenries', 1e-6], ['nH', 'Nanohenries', 1e-9], ['pH', 'Picohenries', 1e-12], ['Wb/A', 'Webers per ampere', 1], ['V·s/A', 'Volt seconds per ampere', 1], ['Ω·s', 'Ohm seconds', 1], ['abH', 'Abhenries (EMU cm)', 1e-9], ['statH', 'Stathenries', 8.987551787368176e11],
]));

// ── Magnetism and radiation ──────────────────────────────────────────────
export const MMF = q('magnetomotive-force', 'Magnetomotive force', ['A', 'Gb'], lin([
  ['A', 'Ampere-turns', 1], ['kA', 'Kiloampere-turns', 1e3], ['mA', 'Milliampere-turns', 1e-3], ['abA', 'Abampere-turns', 10], ['Gb', 'Gilberts', 10 / (4 * Math.PI)],
]));
export const MAG_FIELD = q('magnetic-field-strength', 'Magnetic field strength', ['A/m', 'Oe'], lin([
  ['A/m', 'Amperes per meter', 1], ['kA/m', 'Kiloamperes per meter', 1e3], ['mA/m', 'Milliamperes per meter', 1e-3], ['A/cm', 'Amperes per centimeter', 100], ['A/mm', 'Amperes per millimeter', 1e3], ['A/in', 'Amperes per inch', 1 / IN], ['Oe', 'Oersteds', 1000 / (4 * Math.PI)], ['kOe', 'Kilooersteds', 1e6 / (4 * Math.PI)], ['mOe', 'Millioersteds', 1 / (4 * Math.PI)], ['Gb/cm', 'Gilberts per centimeter', 1000 / (4 * Math.PI)],
]));
export const MAG_FLUX = q('magnetic-flux', 'Magnetic flux', ['Wb', 'Mx'], lin([
  ['Wb', 'Webers', 1], ['mWb', 'Milliwebers', 1e-3], ['µWb', 'Microwebers', 1e-6], ['nWb', 'Nanowebers', 1e-9], ['V·s', 'Volt seconds', 1], ['T·m²', 'Tesla square meters', 1], ['Mx', 'Maxwells', 1e-8], ['kMx', 'Kilomaxwells', 1e-5], ['G·cm²', 'Gauss square centimeters', 1e-8], ['up', 'Unit poles', 4 * Math.PI * 1e-8],
]));
export const MAG_DENSITY = q('magnetic-flux-density', 'Magnetic flux density', ['T', 'G'], lin([
  ['T', 'Tesla', 1], ['mT', 'Millitesla', 1e-3], ['µT', 'Microtesla', 1e-6], ['nT', 'Nanotesla', 1e-9], ['kT', 'Kilotesla', 1e3], ['Wb/m²', 'Webers per square meter', 1], ['V·s/m²', 'Volt seconds per square meter', 1], ['G', 'Gauss', 1e-4], ['kG', 'Kilogauss', 0.1], ['mG', 'Milligauss', 1e-7], ['γ', 'Gamma', 1e-9], ['Mx/cm²', 'Maxwells per square centimeter', 1e-4], ['Mx/m²', 'Maxwells per square meter', 1e-8], ['line/in²', 'Lines per square inch', 1e-8 / (IN * IN)],
]), 'Earth’s field is about 25–65 µT (0.25–0.65 G).');
export const ABSORBED_DOSE = q('absorbed-dose', 'Radiation: absorbed dose', ['Gy', 'rad'], lin([
  ['Gy', 'Grays', 1], ['kGy', 'Kilograys', 1e3], ['mGy', 'Milligrays', 1e-3], ['µGy', 'Micrograys', 1e-6], ['nGy', 'Nanograys', 1e-9], ['J/kg', 'Joules per kilogram', 1], ['rad', 'Rads', 0.01], ['krad', 'Kilorads', 10], ['mrad', 'Millirads', 1e-5], ['cGy', 'Centigrays', 0.01], ['erg/g', 'Ergs per gram', 1e-4],
]));
export const DOSE_EQUIV = q('dose-equivalent', 'Radiation: dose equivalent', ['mSv', 'mrem'], lin([
  ['Sv', 'Sieverts', 1], ['mSv', 'Millisieverts', 1e-3], ['µSv', 'Microsieverts', 1e-6], ['nSv', 'Nanosieverts', 1e-9], ['cSv', 'Centisieverts', 0.01], ['rem', 'Rem', 0.01], ['mrem', 'Millirem', 1e-5], ['µrem', 'Microrem', 1e-8], ['J/kg', 'Joules per kilogram', 1],
]), 'Equivalent and effective dose, which weight absorbed dose by radiation type or tissue.');
export const ACTIVITY = q('radioactivity', 'Radiation: activity', ['Bq', 'Ci'], lin([
  ['Bq', 'Becquerels', 1], ['kBq', 'Kilobecquerels', 1e3], ['MBq', 'Megabecquerels', 1e6], ['GBq', 'Gigabecquerels', 1e9], ['TBq', 'Terabecquerels', 1e12], ['PBq', 'Petabecquerels', 1e15], ['mBq', 'Millibecquerels', 1e-3], ['µBq', 'Microbecquerels', 1e-6],
  ['Ci', 'Curies', 3.7e10], ['mCi', 'Millicuries', 3.7e7], ['µCi', 'Microcuries', 3.7e4], ['nCi', 'Nanocuries', 37], ['pCi', 'Picocuries', 0.037], ['kCi', 'Kilocuries', 3.7e13], ['Rd', 'Rutherfords', 1e6], ['dps', 'Disintegrations per second', 1], ['dpm', 'Disintegrations per minute', 1 / 60], ['1/s', 'Per second', 1],
]));
export const EXPOSURE = q('radiation-exposure', 'Radiation: exposure', ['R', 'C/kg'], lin([
  ['C/kg', 'Coulombs per kilogram', 1], ['mC/kg', 'Millicoulombs per kilogram', 1e-3], ['µC/kg', 'Microcoulombs per kilogram', 1e-6], ['nC/kg', 'Nanocoulombs per kilogram', 1e-9], ['R', 'Roentgens', 2.58e-4], ['mR', 'Milliroentgens', 2.58e-7], ['µR', 'Microroentgens', 2.58e-10], ['kR', 'Kiloroentgens', 0.258],
]), 'One roentgen is 2.58 × 10⁻⁴ coulombs per kilogram of dry air.');

// ── Light and sound ──────────────────────────────────────────────────────
const SFT = SQFT;
export const LUMINANCE = q('luminance', 'Luminance', ['cd/m²', 'fL'], lin([
  ['cd/m²', 'Candelas per square meter (nit)', 1], ['kcd/m²', 'Kilocandelas per square meter', 1e3], ['mcd/m²', 'Millicandelas per square meter', 1e-3], ['cd/cm²', 'Candelas per square centimeter', 1e4], ['cd/ft²', 'Candelas per square foot', 1 / SFT], ['cd/in²', 'Candelas per square inch', 1 / (IN * IN)], ['lm/m²·sr', 'Lumens per square meter per steradian', 1],
  ['sb', 'Stilbs', 1e4], ['lam', 'Lamberts', 1e4 / Math.PI], ['mlam', 'Millilamberts', 10 / Math.PI], ['fL', 'Foot-lamberts', 1 / (Math.PI * SFT)], ['asb', 'Apostilbs (blondels)', 1 / Math.PI], ['sk', 'Skots', 1e-3 / Math.PI], ['br', 'Brils', 1e-7 / Math.PI],
]));
export const LUMINOUS_INTENSITY = q('luminous-intensity', 'Luminous intensity', ['cd', 'lm/sr'], lin([
  ['cd', 'Candelas', 1], ['mcd', 'Millicandelas', 1e-3], ['kcd', 'Kilocandelas', 1e3], ['lm/sr', 'Lumens per steradian', 1], ['cp', 'Candlepower (modern)', 1], ['icand', 'International candles (≈)', 1.02], ['hef', 'Hefner candles (≈)', 0.903],
]), 'The international and Hefner candles are historical units, given here to the usual approximation.');
export const ILLUMINATION = q('illumination', 'Illuminance', ['lx', 'fc'], lin([
  ['lx', 'Lux', 1], ['klx', 'Kilolux', 1e3], ['mlx', 'Millilux', 1e-3], ['lm/m²', 'Lumens per square meter', 1], ['lm/cm²', 'Lumens per square centimeter', 1e4], ['lm/ft²', 'Lumens per square foot', 1 / SFT], ['fc', 'Foot-candles', 1 / SFT], ['ph', 'Phots', 1e4], ['nx', 'Nox', 1e-3], ['W/cm²', 'Watts per square centimeter at 555 nm', 683e4],
]));
const dbU = (key: string, label: string, ref: number, k: number): Unit => [key, label, (v: number) => ref * 10 ** (v / k), (b: number) => k * Math.log10(b / ref)];
export const SOUND_PRESSURE = q('sound-pressure', 'Sound pressure & level', ['dB', 'Pa'], [
  ['Pa', 'Pascals', 1], ['mPa', 'Millipascals', 1e-3], ['µPa', 'Micropascals', 1e-6], ['hPa', 'Hectopascals', 100], ['kPa', 'Kilopascals', 1e3], ['bar', 'Bar', 1e5], ['µbar', 'Microbar', 0.1], ['dyn/cm²', 'Dynes per square centimeter', 0.1], ['psi', 'Pounds per square inch', PSI],
  dbU('dB', 'Decibels SPL in air (re 20 µPa)', 20e-6, 20), dbU('dBw', 'Decibels in water (re 1 µPa)', 1e-6, 20),
], 'Level units (dB) are logarithmic: every 20 dB is a tenfold change in pressure. The air reference is 20 µPa, the threshold of hearing.', (v, from) => (from === 'dB' || from === 'dBw' ? undefined : v < 0 ? 'Pressure cannot be negative.' : undefined));
export const SOUND_INTENSITY = q('sound-intensity', 'Sound intensity & level', ['dBI', 'W/m²'], [
  ['W/m²', 'Watts per square meter', 1], ['mW/m²', 'Milliwatts per square meter', 1e-3], ['µW/m²', 'Microwatts per square meter', 1e-6], ['pW/m²', 'Picowatts per square meter', 1e-12], ['W/cm²', 'Watts per square centimeter', 1e4], ['erg/s·cm²', 'Ergs per second-square centimeter', 1e-3],
  dbU('dBI', 'Decibels (re 1 pW/m²)', 1e-12, 10),
], 'Every 10 dB is a tenfold change in intensity. The reference 10⁻¹² W/m² is the threshold of hearing.');
export const LOUDNESS = q('loudness', 'Loudness', ['phon', 'sone'], [
  ['sone', 'Sones', 1], ['phon', 'Phons', (v: number) => 2 ** ((v - 40) / 10), (b: number) => 40 + 10 * Math.log2(b)],
], 'The phon–sone relation 1 sone = 40 phon, doubling every 10 phon, is valid from about 40 phon upward.');
export const LEVEL_RATIO = q('level-ratio', 'Decibels, bels & nepers', ['dB', 'Np'], [
  ['×', 'Power ratio (×)', 1], ['dB', 'Decibels (power)', (v: number) => 10 ** (v / 10), (b: number) => 10 * Math.log10(b)], ['B', 'Bels (power)', (v: number) => 10 ** v, (b: number) => Math.log10(b)], ['Np', 'Nepers (field)', (v: number) => Math.exp(2 * v), (b: number) => Math.log(b) / 2],
  ['×A', 'Amplitude ratio (×)', (v: number) => v * v, (b: number) => Math.sqrt(b)],
].map(u => (typeof u[2] === 'number' ? [u[0], u[1], (v: number) => v, (b: number) => b] : u)) as Unit[], 'Power ratio and decibel-power are the baseline; 1 Np ≈ 8.686 dB. Amplitude (voltage, pressure) ratios square into power ratios.');

// ── Everyday: cooking ────────────────────────────────────────────────────
const TSP = GAL / 768;
export const COOKING = q('cooking-volume', 'Cooking measures', ['cup', 'mL'], lin([
  ['drop', 'Drops (US, 1/96 tsp)', TSP / 96], ['smidgen', 'Smidgens (1/32 tsp)', TSP / 32], ['pinch', 'Pinches (1/16 tsp)', TSP / 16], ['dash', 'Dashes (1/8 tsp)', TSP / 8], ['tsp', 'US teaspoons', TSP], ['tbsp', 'US tablespoons', 3 * TSP], ['floz', 'US fluid ounces', 6 * TSP], ['cup', 'US cups', 48 * TSP], ['pt', 'US pints', 96 * TSP], ['qt', 'US quarts', 192 * TSP], ['gal', 'US gallons', 768 * TSP],
  ['mtsp', 'Metric teaspoons (5 mL)', 5e-6], ['mtbsp', 'Metric tablespoons (15 mL)', 15e-6], ['atbsp', 'Australian tablespoons (20 mL)', 20e-6], ['mcup', 'Metric cups (250 mL)', 250e-6], ['mL', 'Milliliters', 1e-6], ['dL', 'Deciliters', 1e-4], ['L', 'Liters', 1e-3],
  ['ifloz', 'Imperial fluid ounces', IGAL / 160], ['ipt', 'Imperial pints', IGAL / 8], ['igal', 'Imperial gallons', IGAL], ['ijc', 'Imperial cups (10 fl oz)', IGAL / 16],
]), 'US customary measures with the metric cup (250 mL) and the Australian tablespoon (20 mL). Volumes only; a cup of flour and a cup of honey weigh different amounts.');
const STICK = 4 * OZ;
export const BUTTER = q('butter', 'Butter', ['stick', 'g'], lin([
  ['g', 'Grams', 1e-3], ['kg', 'Kilograms', 1], ['oz', 'Ounces', OZ], ['lb', 'Pounds', LB], ['stick', 'US sticks (4 oz)', STICK], ['tbsp', 'Tablespoons', STICK / 8], ['tsp', 'Teaspoons', STICK / 24], ['cup', 'Cups', STICK * 2], ['pack', 'Packs (250 g)', 0.25],
]), 'One US stick is 4 oz (113 g) — 8 tablespoons or ½ cup. The pack is the common 250 g block.');
const GAS: [number, number][] = [[0.25, 121], [0.5, 135], [1, 140], [2, 150], [3, 160], [4, 180], [5, 190], [6, 200], [7, 220], [8, 230], [9, 240]];
const gasToC = (g: number) => { if (g <= 0.25) return 121 - (0.25 - g) * 0; for (let i = 1; i < GAS.length; i++) if (g <= GAS[i][0]) return GAS[i - 1][1] + (GAS[i][1] - GAS[i - 1][1]) * (g - GAS[i - 1][0]) / (GAS[i][0] - GAS[i - 1][0]); return GAS[GAS.length - 1][1] + (g - 9) * 10; };
const cToGas = (c: number) => { if (c <= 121) return 0.25; for (let i = 1; i < GAS.length; i++) if (c <= GAS[i][1]) return GAS[i - 1][0] + (GAS[i][0] - GAS[i - 1][0]) * (c - GAS[i - 1][1]) / (GAS[i][1] - GAS[i - 1][1]); return 9 + (c - 240) / 10; };
export const OVEN = q('oven-temperature', 'Oven temperature', ['C', 'gas'], [
  ['C', 'Celsius (°C)', 1], ['F', 'Fahrenheit (°F)', (v: number) => (v - 32) * 5 / 9, (c: number) => c * 9 / 5 + 32],
  ['fan', 'Fan oven (°C)', (v: number) => v + 20, (c: number) => c - 20],
  ['gas', 'Gas mark (UK)', gasToC, cToGas],
], 'Gas marks follow the UK scale (¼ = 121 °C … 9 = 240 °C) and are interpolated between the published steps. A fan oven runs about 20 °C cooler than the same recipe in a conventional oven.');

// ── Units from around the world ──────────────────────────────────────────
// Regional, traditional and historical measures. Where a unit varied by place or period, the label says
// which standard is used; units that were never standardised are left out rather than guessed.
const world = (qty: Quantity, units: Unit[], note: string) => { qty.units.push(...units); qty.note = (qty.note ? qty.note + ' ' : '') + note; };
const SHAKU = 10 / 33, TSUBO = 400 / 121, SHO = 2401 / 1331 * 1e-3, TOLA = 0.0116638038;

world(LENGTH, [
  ['li', 'Li 里 (China)', 500], ['zhang', 'Zhang 丈 (China)', 10 / 3], ['chi', 'Chi 尺 (China)', 1 / 3], ['cun', 'Cun 寸 (China)', 1 / 30],
  ['shaku', 'Shaku 尺 (Japan, Korea ja)', SHAKU], ['sun', 'Sun 寸 (Japan)', SHAKU / 10], ['ken', 'Ken 間 (Japan)', 6 * SHAKU], ['jo', 'Jō 丈 (Japan)', 10 * SHAKU], ['cho', 'Chō 町 (Japan)', 360 * SHAKU], ['ri', 'Ri 里 (Japan)', 12960 * SHAKU],
  ['wa', 'Wa วา (Thailand)', 2], ['sen', 'Sen เส้น (Thailand)', 40], ['sok', 'Sok ศอก (Thailand)', 0.5], ['khuep', 'Khuep คืบ (Thailand)', 0.25],
  ['verst', 'Verst (Russia)', 1066.8], ['sazhen', 'Sazhen (Russia)', 2.1336], ['arshin', 'Arshin (Russia)', 0.7112], ['vershok', 'Vershok (Russia)', 0.04445],
  ['vara', 'Vara (Spain, Castilian)', 0.8359], ['mil-sc', 'Mil (Scandinavia, 10 km)', 10000], ['cubitEg', 'Royal cubit (ancient Egypt)', 0.5236], ['pes', 'Pes, Roman foot (≈)', 0.2957], ['mp', 'Mille passus, Roman mile (≈)', 1479],
], 'World units: Chinese market system (li, zhang, chi, cun), Japanese shakkan-hō (shaku, ken, chō, ri), Thai (wa, sen), Russian imperial (verst, sazhen, arshin) and the Scandinavian mil. Roman units are approximate.');
world(AREA, [
  ['mu', 'Mu 亩 (China)', 10000 / 15], ['qing', 'Qing 顷 (China)', 100 * 10000 / 15],
  ['tsubo', 'Tsubo 坪 (Japan) / Pyeong 평 (Korea) / Ping (Taiwan)', TSUBO], ['se', 'Se 畝 (Japan)', 30 * TSUBO], ['tan', 'Tan 反 (Japan)', 300 * TSUBO], ['chou', 'Chō 町 (Japan)', 3000 * TSUBO],
  ['rai', 'Rai ไร่ (Thailand)', 1600], ['ngan', 'Ngan งาน (Thailand)', 400], ['twa', 'Square wa ตารางวา (Thailand)', 4],
  ['guntha', 'Guntha (India, Maharashtra)', 1089 * SQFT], ['cent', 'Cent (South India)', 435.6 * SQFT], ['ground', 'Ground (Chennai)', 2400 * SQFT], ['marla', 'Marla (India, Pakistan)', 272.25 * SQFT], ['kanal', 'Kanal (India, Pakistan)', 5445 * SQFT], ['murabba', 'Murabba (Punjab)', 25 * 4046.8564224],
  ['des', 'Desyatina (Russia)', 2400 * 2.1336 ** 2],
], 'World units: Chinese mu, Japanese tsubo/tan/chō (the tsubo is also the Korean pyeong and Taiwanese ping), Thai rai, South Asian marla, kanal, cent and guntha, and the Russian desyatina. Bigha and katha differ by state and are not included.');
world(MASS, [
  ['jin', 'Jin 斤 (China)', 0.5], ['liang', 'Liang 两 (China)', 0.05], ['qian', 'Qian 钱 (China)', 0.005], ['dan', 'Dan 担 (China)', 50],
  ['kan', 'Kan 貫 (Japan)', 3.75], ['momme', 'Momme 匁 (Japan)', 0.00375], ['kin', 'Kin 斤 (Japan)', 0.6], ['don', 'Don 돈 (Korea)', 0.00375], ['geun', 'Geun 근 (Korea, meat)', 0.6],
  ['tola', 'Tola (India, Pakistan, Gulf)', TOLA], ['masha', 'Masha (India)', TOLA / 12], ['seer', 'Seer (India)', 80 * TOLA], ['maund', 'Maund (India)', 3200 * TOLA],
  ['baht', 'Baht, gold weight (Thailand)', 0.015244], ['mithqal', 'Mithqal (Islamic gold, ≈)', 0.00425],
  ['pood', 'Pood (Russia)', 16.3804964], ['funt', 'Funt (Russia)', 0.4095], ['zolot', 'Zolotnik (Russia)', 0.0042659],
  ['arrobaES', 'Arroba (Spain)', 11.502], ['arrobaBR', 'Arroba (Brazil)', 15], ['pfund', 'Pfund (Germany, 500 g)', 0.5], ['zentner', 'Zentner (Germany, 50 kg)', 50],
  ['catty', 'Catty (Hong Kong, Singapore)', 0.60478982], ['tael', 'Tael (Hong Kong)', 0.0377994],
], 'World units: Chinese jin and liang, Japanese kan and momme, Korean don and geun, the South Asian tola, seer and maund, Thai baht, Russian pood, Spanish arroba and German Pfund. Where a unit varied by place, the label names the standard used.');
world(VOLUME, [
  ['sheng', 'Sheng 升 (China)', 1e-3], ['dou', 'Dou 斗 (China)', 1e-2], ['sho', 'Shō 升 (Japan, Korea doe)', SHO], ['go', 'Gō 合 (Japan)', SHO / 10], ['to', 'To 斗 (Japan)', 10 * SHO], ['koku', 'Koku 石 (Japan)', 100 * SHO],
  ['vedro', 'Vedro (Russia)', 0.01229941], ['shtof', 'Shtof (Russia)', 0.001229941], ['thang', 'Thang ถัง (Thailand)', 0.02],
  ['wbottle', 'Wine bottle (0.75 L)', 7.5e-4], ['magnum', 'Magnum (1.5 L)', 1.5e-3],
], 'World units: the Japanese shō, gō and koku (the shō is also the Korean doe), Chinese sheng and dou, Russian vedro and shtof, and Thai thang.');
world(TIME, [
  ['shichen', 'Shichen 时辰 (China, double hour)', 7200], ['ke', 'Ke 刻 (China)', 900], ['ghati', 'Ghati / Ghatika (India, 24 min)', 1440], ['muhurta', 'Muhurta (India, 48 min)', 2880], ['prahar', 'Prahar (India, 3 h)', 10800], ['hijri', 'Hijri year (≈354.37 d)', 354.36708 * DAY],
], 'World units: traditional Chinese and Indian divisions of the day, and the average Islamic lunar (Hijri) year.');
world(COOKING, [
  ['jcup', 'Cup (Japan, 200 mL)', 2e-4], ['rcup', 'Rice cup, gō (Japan, rice cookers)', SHO / 10], ['osaji', 'Ōsaji, tablespoon (Japan, 15 mL)', 15e-6], ['kosaji', 'Kosaji, teaspoon (Japan, 5 mL)', 5e-6],
  ['ccup', 'Canadian cup (227 mL)', 2.273e-4], ['lcup', 'US legal / nutrition-label cup (240 mL)', 2.4e-4], ['dsp', 'Dessertspoon (UK, 10 mL)', 1e-5], ['ukt', 'Tablespoon (UK, metric, 15 mL)', 15e-6],
], 'Adds the Japanese cup and rice cup, the Canadian cup and the US nutrition-label cup, which all differ slightly from the US customary cup.');

export const NUMBER_NAMES = q('number-names', 'Number names (world)', ['lakh', 'million'], lin([
  ['1', 'Units (×1)', 1], ['dozen', 'Dozen', 12], ['score', 'Score', 20], ['gross', 'Gross', 144], ['ggross', 'Great gross', 1728], ['hundred', 'Hundred', 100], ['thousand', 'Thousand', 1e3],
  ['man', 'Man / Wàn 万 / Myriad (China, Japan, Korea, 10⁴)', 1e4], ['lakh', 'Lakh (India, 10⁵)', 1e5], ['million', 'Million', 1e6], ['crore', 'Crore (India, 10⁷)', 1e7], ['oku', 'Oku / Yì 亿 / Eok 억 (East Asia, 10⁸)', 1e8], ['arab', 'Arab (India, 10⁹)', 1e9], ['billion', 'Billion (short scale, 10⁹)', 1e9],
  ['kharab', 'Kharab (India, 10¹¹)', 1e11], ['trillion', 'Trillion (short scale, 10¹²)', 1e12], ['cho', 'Chō / Zhào 兆 / Jo 조 (East Asia, 10¹²)', 1e12], ['neel', 'Neel (India, 10¹³)', 1e13], ['milliard', 'Milliard (long scale, 10⁹)', 1e9], ['billionL', 'Billion (long scale, 10¹²)', 1e12], ['billiard', 'Billiard (long scale, 10¹⁵)', 1e15], ['trillionL', 'Trillion (long scale, 10¹⁸)', 1e18],
]), 'Large-number names differ by region: India counts in lakh and crore, China, Japan and Korea in groups of 10⁴, and much of continental Europe uses the long scale, where a billion is a million million.');

// ── More units (audit against unitconverters.net and onlineconversion.com) ─
const more = (qty: Quantity, units: Unit[]) => { qty.units.push(...units); };
const PC = AU * 648000 / Math.PI, BTUTH = 1054.350264488889, KCALIT = 4186.8;
more(LENGTH, [
  ['Tm', 'Terameters', 1e12], ['Pm', 'Petameters', 1e15], ['am', 'Attometers', 1e-18], ['Mpc', 'Megaparsecs', PC * 1e6], ['Gpc', 'Gigaparsecs', PC * 1e9], ['lh', 'Light-hours', 3600 * C], ['ld', 'Light-days', DAY * C],
  ['R⊕', 'Earth equatorial radii', 6378137], ['R⊕p', 'Earth polar radii', 6356752.3142], ['R☉', 'Solar radii', 6.957e8], ['lP', 'Planck lengths', 1.616255e-35], ['re', 'Classical electron radii', 2.8179403262e-15], ['xu', 'X units', 1.0021e-13],
  ['nmiUK', 'Nautical miles (UK Admiralty)', 1853.184], ['nleaUK', 'Nautical leagues (UK)', 3 * 1853.184], ['kyd', 'Kiloyards', 914.4], ['myr', 'Myriameters', 1e4], ['rope', 'Ropes (20 ft)', 20 * FT], ['cal', 'Calibers (1/100 in)', IN / 100], ['cin', 'Centiinches', IN / 100],
  ['fingerC', 'Fingers (cloth, 4½ in)', 4.5 * IN], ['nailC', 'Nails (cloth, 2¼ in)', 2.25 * IN], ['handbr', 'Handbreadths (3 in)', 3 * IN], ['fingerbr', 'Fingerbreadths (¾ in)', 0.75 * IN], ['smoot', 'Smoots', 1.7018], ['ffield', 'Football fields (US, 100 yd)', 91.44], ['marathon', 'Marathons', 42195],
  ['toise', 'Toises (France)', 1.949036], ['piedroi', 'Paris feet, pied du roi (France)', 0.3248394], ['ligne', 'Lignes (France)', 0.0022558], ['arpentL', 'Arpents, linear (Quebec)', 58.47131], ['alenDK', 'Alen (Denmark)', 0.6277], ['alnSE', 'Aln (Sweden)', 0.5938], ['famn', 'Famn (Sweden)', 1.7813],
  ['fuss', 'Fuss (Prussia)', 0.31385], ['rute', 'Rute (Prussia)', 3.7662], ['scmi', 'Scots miles', 1814.2], ['irmi', 'Irish miles', 2048.26], ['varaMX', 'Vara (Mexico)', 0.838], ['varaTX', 'Vara (Texas)', 100 / 3 * IN], ['varaCA', 'Vara (California)', 0.8381], ['braza', 'Braza (Spain)', 1.6718],
  ['cubitGr', 'Cubits (Greek)', 0.46272], ['lcubit', 'Long cubits (21 in)', 21 * IN], ['reed', 'Reeds (Biblical, 6 cubits)', 6 * 18 * IN], ['lreed', 'Long reeds (6 long cubits)', 6 * 21 * IN], ['actus', 'Actus (Roman)', 35.48],
]);
more(AREA, [
  ['ch²', 'Square chains', 20.1168 ** 2], ['mil²', 'Square mils', 2.54e-5 ** 2], ['cin', 'Circular inches', Math.PI / 4 * IN * IN], ['homestead', 'Homesteads (160 ac)', 160 * 4046.8564224], ['arpent', 'Arpents (Quebec, Louisiana)', 58.47131 ** 2],
  ['cuerda', 'Cuerdas (Puerto Rico)', 3930.395625], ['plaza', 'Plazas (Latin America)', 6400], ['varaCast²', 'Square varas castellanas', 0.8359 ** 2], ['σe', 'Thomson electron cross-sections', 6.6524587321e-29], ['Mm²', 'Square megameters', 1e12],
]);
const BIB_BATH = 0.022;
more(VOLUME, [
  ['ML', 'Megaliters', 1e3], ['GL', 'Gigaliters', 1e6], ['nL', 'Nanoliters', 1e-12], ['pL', 'Picoliters', 1e-15], ['drop', 'Drops (metric, 0.05 mL)', 5e-8], ['ibbl', 'Barrels (UK, 36 imp gal)', 36 * IGAL],
  ['mcup', 'Metric cups (250 mL)', 2.5e-4], ['icup', 'Imperial cups (10 fl oz)', IGAL / 16], ['mtbsp', 'Metric tablespoons (15 mL)', 1.5e-5], ['mtsp', 'Metric teaspoons (5 mL)', 5e-6], ['dsp', 'US dessertspoons', GAL / 384], ['idsp', 'Imperial dessertspoons', IGAL / 384], ['imin', 'Imperial minims', IGAL / 76800],
  ['RT', 'Register tons (100 ft³)', 100 * CUFT], ['ccf', 'Hundred cubic feet (CCF)', 100 * CUFT], ['acin', 'Acre-inches', 43560 * SQFT * IN], ['dast', 'Decasteres', 10], ['st', 'Steres', 1], ['cord', 'Cords (128 ft³)', 128 * CUFT], ['bf', 'Board feet', 144 * IN ** 3],
  ['cor', 'Cor / homer (Biblical)', 10 * BIB_BATH], ['bath', 'Bath (Biblical)', BIB_BATH], ['hin', 'Hin (Biblical)', BIB_BATH / 6], ['cab', 'Cab (Biblical)', BIB_BATH / 18], ['log', 'Log (Biblical)', BIB_BATH / 72], ['V⊕', 'Earth volumes', 1.08321e21],
]);
more(VOLUME_DRY, [['ephah', 'Ephah (Biblical)', BIB_BATH], ['seah', 'Seah (Biblical)', BIB_BATH / 3], ['omer', 'Omer (Biblical)', BIB_BATH / 10], ['homer', 'Homer / cor (Biblical)', 10 * BIB_BATH], ['cabD', 'Cab (Biblical)', BIB_BATH / 18], ['logD', 'Log (Biblical)', BIB_BATH / 72], ['kL', 'Kiloliters', 1]]);
more(VOLUME_LUMBER, [['cord80', 'Cords of solid wood (80 ft³)', 80 * CUFT], ...[[1, 8], [1, 4], [3, 8], [1, 2], [3, 4]].map(([a, b]): Unit => [`MSF${a}/${b}`, `Thousand sq ft of ${a}/${b}-inch panel`, 1000 * SQFT * IN * a / b])]);
more(MASS, [
  ['hg', 'Hectograms', 0.1], ['dag', 'Decagrams', 0.01], ['dg', 'Decigrams', 1e-4], ['cg', 'Centigrams', 1e-5], ['pg', 'Picograms', 1e-15], ['kt', 'Kilotonnes', 1e6], ['Mt', 'Megatonnes', 1e9], ['Gt', 'Gigatonnes', 1e12],
  ['qrUS', 'Quarters (US, 25 lb)', 25 * LB], ['qrUK', 'Quarters (UK, 28 lb)', 28 * LB], ['scr', 'Scruples (apothecary)', 20 * LB / 7000], ['drAp', 'Drams (apothecary)', 60 * LB / 7000], ['ATus', 'Assay tons (US)', 0.029166667], ['ATuk', 'Assay tons (UK)', 0.032666667],
  ['mp', 'Proton masses', 1.67262192595e-27], ['mn', 'Neutron masses', 1.67492750056e-27], ['mμ', 'Muon masses', 1.883531627e-28], ['md', 'Deuteron masses', 3.3435837768e-27], ['mP', 'Planck masses', 2.176434e-8], ['MJ', 'Jupiter masses', 1.89813e27], ['Da', 'Daltons', 1.66053906892e-27], ['kDa', 'Kilodaltons', 1.66053906892e-24],
  ['talentH', 'Talent (Biblical Hebrew)', 34.2], ['minaH', 'Mina (Biblical Hebrew)', 0.571], ['shekel', 'Shekel (Biblical Hebrew)', 0.0114], ['bekah', 'Bekah (Biblical Hebrew)', 0.0057], ['gerah', 'Gerah (Biblical Hebrew)', 0.00057],
  ['talentG', 'Talent (ancient Greek)', 20.4], ['minaG', 'Mina (ancient Greek)', 0.34], ['tetradr', 'Tetradrachma (ancient Greek)', 0.0136], ['drachma', 'Drachma (ancient Greek)', 0.0034], ['denarius', 'Denarius (Roman)', 0.00385], ['assarion', 'Assarion (Roman)', 0.00024], ['lepton', 'Lepton (Roman)', 0.00003],
  ['arrobaPT', 'Arroba (Portugal)', 14.688], ['libraES', 'Libra (Spain)', 0.46009], ['libraPT', 'Libra (Portugal)', 0.459], ['livre', 'Livre (France)', 0.48951], ['onza', 'Onza (Spain)', 0.02876], ['okka', 'Okka (Turkey)', 1.2829], ['mace', 'Mace (Hong Kong)', 0.00377994], ['candy', 'Candy (India, ≈)', 254],
]);
more(SPEED, [
  ['km/min', 'Kilometers per minute', 1000 / 60], ['cm/min', 'Centimeters per minute', 0.01 / 60], ['cm/h', 'Centimeters per hour', 0.01 / H1], ['mm/min', 'Millimeters per minute', 1e-3 / 60], ['mm/h', 'Millimeters per hour', 1e-3 / H1], ['m/d', 'Meters per day', 1 / DAY], ['km/d', 'Kilometers per day', 1000 / DAY],
  ['yd/min', 'Yards per minute', 0.9144 / 60], ['yd/h', 'Yards per hour', 0.9144 / H1], ['in/min', 'Inches per minute', IN / 60], ['in/h', 'Inches per hour', IN / H1], ['mi/d', 'Miles per day', MI / DAY], ['fur/fn', 'Furlongs per fortnight', 201.168 / (14 * DAY)], ['nmi/min', 'Nautical miles per minute', 1852 / 60],
  ['knUK', 'Knots (UK Admiralty)', 1853.184 / H1], ['v1', 'First cosmic velocity (orbit)', 7899.9], ['v2', 'Second cosmic velocity (escape)', 11186], ['v3', 'Third cosmic velocity (leave Sun)', 16650], ['vE', 'Earth’s orbital speed', 29780],
  ['sw', 'Sound in pure water (20 °C)', 1482], ['ssw', 'Sound in sea water (20 °C)', 1522], ['mach20', 'Mach (air at 20 °C, 343.2 m/s)', 343.2], ['machSI', 'Mach (stratosphere, 295.05 m/s)', 295.0464], ['cw', 'Light in water', C / 1.333], ['cg', 'Light in glass (n = 1.5)', C / 1.5],
]);
more(ACCELERATION, [['dm/s²', 'Decimeters per second squared', 0.1], ['dam/s²', 'Decameters per second squared', 10], ['hm/s²', 'Hectometers per second squared', 100], ['µm/s²', 'Micrometers per second squared', 1e-6], ['nm/s²', 'Nanometers per second squared', 1e-9], ['yd/s²', 'Yards per second squared', 0.9144], ['µGal', 'Microgal', 1e-8]]);
more(ANGULAR_VELOCITY, [['rad/d', 'Radians per day', 1 / DAY], ['deg/d', 'Degrees per day', DEG / DAY]]);
more(TIME, [['as', 'Attoseconds', 1e-18], ['leap', 'Leap years (366 d)', 366 * DAY], ['hsid', 'Sidereal hours', 86164.0905 / 24], ['smin', 'Sidereal minutes', 86164.0905 / 1440], ['ssec', 'Sidereal seconds', 86164.0905 / 86400],
  ['quinq', 'Quinquennia (5 yr)', 5 * 365.25 * DAY], ['sept', 'Septennia (7 yr)', 7 * 365.25 * DAY], ['oct', 'Octennia (8 yr)', 8 * 365.25 * DAY], ['nov', 'Novennia (9 yr)', 9 * 365.25 * DAY], ['quind', 'Quindecennia (15 yr)', 15 * 365.25 * DAY], ['tP', 'Planck times', 5.391247e-44], ['jiffy', 'Jiffies (1/60 s, electronics)', 1 / 60]]);
more(ENERGY, [['aJ', 'Attojoules', 1e-18], ['TRh', 'Ton-hours (refrigeration)', 12000 * BTU], ['foeKL', 'Fuel oil equivalent (kiloliter)', 4.0197627e10], ['foeBBL', 'Fuel oil equivalent (US barrel)', 6.3907779e9], ['GtTNT', 'Gigatons of TNT', 4.184e18],
  ['gf·m', 'Gram-force meters', G0 / 1000], ['gf·cm', 'Gram-force centimeters', G0 / 1e5], ['kgf·cm', 'Kilogram-force centimeters', G0 / 100], ['ozf·in', 'Ounce-force inches', OZ * G0 * IN], ['quad', 'Quads (10¹⁵ BTU)', 1e15 * BTU], ['Q', 'Q units (10¹⁸ BTU)', 1e18 * BTU]]);
more(POWER, [['PW', 'Petawatts', 1e15], ['hW', 'Hectowatts', 100], ['daW', 'Decawatts', 10], ['dW', 'Deciwatts', 0.1], ['pW', 'Picowatts', 1e-12], ['J/min', 'Joules per minute', 1 / 60], ['kJ/min', 'Kilojoules per minute', 1000 / 60],
  ['BTUth/h', 'BTU (th) per hour', BTUTH / H1], ['BTUth/min', 'BTU (th) per minute', BTUTH / 60], ['BTUth/s', 'BTU (th) per second', BTUTH], ['kcalIT/h', 'Kilocalories (IT) per hour', KCALIT / H1], ['kcalIT/min', 'Kilocalories (IT) per minute', KCALIT / 60], ['kcalIT/s', 'Kilocalories (IT) per second', KCALIT],
  ['kcal/min', 'Kilocalories (th) per minute', KCAL / 60], ['calIT/h', 'Calories (IT) per hour', CALIT / H1], ['calIT/min', 'Calories (IT) per minute', CALIT / 60], ['calIT/s', 'Calories (IT) per second', CALIT], ['cal/h', 'Calories (th) per hour', CAL / H1], ['cal/min', 'Calories (th) per minute', CAL / 60]]);
more(PRESSURE, [['TPa', 'Terapascals', 1e12], ['daPa', 'Decapascals', 10], ['cPa', 'Centipascals', 0.01], ['µPa', 'Micropascals', 1e-6], ['nPa', 'Nanopascals', 1e-9], ['N/cm²', 'Newtons per square centimeter', 1e4], ['kgf/mm²', 'Kilogram-force per square millimeter', G0 * 1e6],
  ['tonf/ft²', 'Short tons-force per square foot', 2000 * LB * G0 / SQFT], ['ltonf/ft²', 'Long tons-force per square foot', 2240 * LB * G0 / SQFT], ['ltonf/in²', 'Long tons-force per square inch', 2240 * PSI], ['inHg60', 'Inches of mercury (60 °F)', 3376.85], ['inH₂O60', 'Inches of water (60 °F)', 248.84], ['ftH₂O60', 'Feet of water (60 °F)', 2986.08]]);
more(FORCE, [['daN', 'Decanewtons', 10], ['hN', 'Hectonewtons', 100], ['dN', 'Decinewtons', 0.1], ['cN', 'Centinewtons', 0.01], ['nN', 'Nanonewtons', 1e-9], ['pN', 'Piconewtons', 1e-12], ['GN', 'Giganewtons', 1e9], ['J/m', 'Joules per meter', 1], ['J/cm', 'Joules per centimeter', 100]]);
more(TORQUE, [['µN·m', 'Micronewton meters', 1e-6], ['dyn·mm', 'Dyne millimeters', 1e-8], ['gf·mm', 'Gram-force millimeters', G0 / 1e6], ['tonf·m', 'Short ton-force meters', 2000 * LB * G0], ['ltonf·m', 'Long ton-force meters', 2240 * LB * G0], ['tf·m', 'Tonne-force meters', 1000 * G0], ['pdl·in', 'Poundal inches', LB * FT * IN]]);
more(INERTIA, [['kgf·cm·s²', 'Kilogram-force centimeter second squared', G0 / 100], ['ozf·in·s²', 'Ounce-force inch second squared', OZ * G0 * IN]]);
more(DATA_STORAGE, [['block', 'Blocks (512 B)', 8 * 512], ['fd35dd', 'Floppy disks (3.5″ DD, 720 KiB)', 8 * 737280], ['fd35ed', 'Floppy disks (3.5″ ED, 2.88 MB)', 8 * 2949120], ['fd525dd', 'Floppy disks (5.25″ DD, 360 KiB)', 8 * 368640], ['fd525hd', 'Floppy disks (5.25″ HD, 1.2 MB)', 8 * 1228800],
  ['zip100', 'Zip disks (100 MB)', 8 * 100431872], ['zip250', 'Zip disks (250 MB)', 8 * 250640384], ['jaz2', 'Jaz disks (2 GB)', 8 * 2e9], ['cd74', 'CDs (74 min, 650 MiB)', 8 * 650 * 1048576], ['dvdss2', 'DVDs (1 layer, 2 sides, 9.4 GB)', 8 * 9.4e9], ['dvdds2', 'DVDs (2 layers, 2 sides, 17.08 GB)', 8 * 17.08e9], ['bdxl', 'BDXL discs (100 GB)', 8 * 100e9]]);
more(DATA_TRANSFER, [['m110', 'Modem (110 bit/s)', 110], ['m300', 'Modem (300 bit/s)', 300], ['m1200', 'Modem (1200 bit/s)', 1200], ['m2400', 'Modem (2400 bit/s)', 2400], ['m9600', 'Modem (9600 bit/s)', 9600], ['m14k', 'Modem (14.4k)', 14400], ['m28k', 'Modem (28.8k)', 28800], ['m33k', 'Modem (33.6k)', 33600],
  ['DS0', 'DS0 / ISDN single channel (64k)', 64000], ['H0', 'H0 channel (384k)', 384000], ['H11', 'H11 channel (1.536M)', 1.536e6], ['H12', 'H12 channel (1.92M)', 1.92e6], ['T1C', 'T1C line', 3.152e6], ['T2', 'T2 line', 6.312e6], ['T4', 'T4 line', 274.176e6], ['E2', 'E2 line', 8.448e6], ['E3', 'E3 line', 34.368e6], ['E4', 'E4 line', 139.264e6], ['OC-24', 'OC-24', 1244.16e6], ['OC-768', 'OC-768', 39813.12e6],
  ...([['SCSI (Sync)', 5], ['SCSI (Fast)', 10], ['SCSI (Fast Ultra)', 20], ['SCSI (Fast Wide)', 20], ['SCSI (Fast Ultra Wide)', 40], ['SCSI (Ultra-2)', 80], ['SCSI (Ultra-3 / Ultra160)', 160], ['SCSI (Ultra320)', 320], ['IDE (PIO mode 0)', 3.3], ['IDE (PIO mode 4)', 16.7], ['IDE (DMA mode 2)', 16.7], ['IDE (UDMA-33)', 33.3], ['IDE (UDMA-66)', 66.7], ['IDE (UDMA-100)', 100], ['IDE (UDMA-133)', 133]] as [string, number][]).map(([n, mb], i): Unit => [`bus${i}`, `${n}, ${mb} MB/s`, mb * 8e6]),
  ['wifi4', 'Wi-Fi 4 / 802.11n (600 Mbit/s max)', 600e6], ['wifi5', 'Wi-Fi 5 / 802.11ac (6.9 Gbit/s max)', 6.93e9], ['wifi6', 'Wi-Fi 6 / 802.11ax (9.6 Gbit/s max)', 9.6e9], ['wifi7', 'Wi-Fi 7 / 802.11be (46 Gbit/s max)', 46e9],
  ['usb4', 'USB4 (40 Gbit/s)', 40e9], ['usb4v2', 'USB4 v2 (80 Gbit/s)', 80e9], ['tb5', 'Thunderbolt 5 (80 Gbit/s)', 80e9], ['hdmi21', 'HDMI 2.1 (48 Gbit/s)', 48e9], ['dp21', 'DisplayPort 2.1 UHBR20 (80 Gbit/s)', 80e9], ['eth25G', '25 Gigabit Ethernet', 25e9], ['eth100G', '100 Gigabit Ethernet', 100e9], ['eth400G', '400 Gigabit Ethernet', 400e9]]);
more(DENSITY, [['kg/cm³', 'Kilograms per cubic centimeter', 1e6], ['g/mm³', 'Grams per cubic millimeter', 1e6], ['mg/m³', 'Milligrams per cubic meter', 1e-6], ['µg/m³', 'Micrograms per cubic meter', 1e-9], ['µg/L', 'Micrograms per liter', 1e-6], ['ng/L', 'Nanograms per liter', 1e-9], ['hg/L', 'Hectograms per liter', 100], ['dg/L', 'Decigrams per liter', 0.1], ['cg/L', 'Centigrams per liter', 0.01],
  ['oz/igal', 'Ounces per imperial gallon', OZ / IGAL], ['gr/igal', 'Grains per imperial gallon', LB / 7000 / IGAL], ['gr/ft³', 'Grains per cubic foot', LB / 7000 / CUFT], ['psi/kft', 'psi per 1000 ft (mud gradient)', PSI / (1000 * FT * G0)], ['ρ⊕', 'Earth’s mean density', 5513]]);
more(FLOW, [['cm³/d', 'Cubic centimeters per day', 1e-6 / DAY], ['cm³/h', 'Cubic centimeters per hour', 1e-6 / H1], ['mL/d', 'Milliliters per day', 1e-6 / DAY], ['mL/h', 'Milliliters per hour', 1e-6 / H1], ['igal/d', 'Imperial gallons per day', IGAL / DAY], ['kbbl/d', 'Thousand barrels per day', 42e3 * GAL / DAY], ['Mbbl/d', 'Million barrels per day', 42e6 * GAL / DAY], ['bbl/min', 'Oil barrels per minute', 42 * GAL / MIN], ['bbl/s', 'Oil barrels per second', 42 * GAL],
  ['acft/yr', 'Acre-feet per year', 43560 * CUFT / (365.25 * DAY)], ['acft/h', 'Acre-feet per hour', 43560 * CUFT / H1], ['ccf/d', 'Hundred cubic feet per day', 100 * CUFT / DAY], ['ccf/h', 'Hundred cubic feet per hour', 100 * CUFT / H1], ['ccf/min', 'Hundred cubic feet per minute', 100 * CUFT / MIN],
  ['floz/s', 'US fluid ounces per second', GAL / 128], ['floz/min', 'US fluid ounces per minute', GAL / 128 / MIN], ['floz/h', 'US fluid ounces per hour', GAL / 128 / H1], ['ifloz/s', 'Imperial fluid ounces per second', IGAL / 160], ['ifloz/min', 'Imperial fluid ounces per minute', IGAL / 160 / MIN], ['ifloz/h', 'Imperial fluid ounces per hour', IGAL / 160 / H1],
  ['yd³/h', 'Cubic yards per hour', 0.9144 ** 3 / H1], ['yd³/s', 'Cubic yards per second', 0.9144 ** 3], ['in³/h', 'Cubic inches per hour', IN ** 3 / H1], ['Mft³/d', 'Million cubic feet per day (MMcf/d)', 1e6 * CUFT / DAY], ['bcm/yr', 'Billion cubic meters per year', 1e9 / (365.25 * DAY)]]);
more(FLOW_MASS, [['g/d', 'Grams per day', 1e-3 / DAY], ['mg/h', 'Milligrams per hour', 1e-6 / H1], ['mg/d', 'Milligrams per day', 1e-6 / DAY], ['µg/s', 'Micrograms per second', 1e-9], ['t/s', 'Tonnes per second', 1000], ['t/min', 'Tonnes per minute', 1000 / MIN], ['t/yr', 'Tonnes per year', 1000 / (365.25 * DAY)], ['kt/yr', 'Kilotonnes per year', 1e6 / (365.25 * DAY)], ['Mt/yr', 'Megatonnes per year', 1e9 / (365.25 * DAY)]]);
more(FLOW_MOLAR, [['nmol/s', 'Nanomoles per second', 1e-9], ['pmol/s', 'Picomoles per second', 1e-12], ['mmol/d', 'Millimoles per day', 1e-3 / DAY], ['kmol/d', 'Kilomoles per day', 1e3 / DAY], ['Mmol/s', 'Megamoles per second', 1e6]]);
more(VISCOSITY_DYN, [['kP', 'Kilopoise', 100], ['dP', 'Decipoise', 0.01], ['mP', 'Millipoise', 1e-4], ['µP', 'Micropoise', 1e-7], ['nPa·s', 'Nanopascal seconds', 1e-9]]);
// Saybolt Universal Seconds (ASTM D2161, at 100 °F) and Engler degrees (Ubbelohde) are non-linear in centistokes.
const sus = (cst: number) => 4.6324 * cst + (1 + 0.03264 * cst) / ((3930.2 + 262.7 * cst + 23.97 * cst ** 2 + 1.646 * cst ** 3) * 1e-5);
const susToCst = (v: number) => { if (!(v >= sus(1.8))) return NaN; let lo = 1.8, hi = v; for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (sus(mid) < v) lo = mid; else hi = mid; } return (lo + hi) / 2; };
more(VISCOSITY_KIN, [['kSt', 'Kilostokes', 0.1], ['mSt', 'Millistokes', 1e-7], ['µSt', 'Microstokes', 1e-10],
  ['SUS', 'Saybolt Universal Seconds (100 °F)', (v: number) => susToCst(v) * 1e-6, (b: number) => (b * 1e6 >= 1.8 ? sus(b * 1e6) : NaN)],
  ['°E', 'Engler degrees', (v: number) => (v >= 1 ? (7.31 * v - 6.31 / v) * 1e-6 : NaN), (b: number) => { const n = b * 1e6; const e = (n + Math.sqrt(n * n + 4 * 7.31 * 6.31)) / (2 * 7.31); return n > 0 && e >= 1 ? e : NaN; }]]);
VISCOSITY_KIN.note = 'Saybolt seconds follow ASTM D2161 (valid from about 32 SUS / 1.8 cSt) and Engler degrees the Ubbelohde formula; both are approximations of timed-flow measurements.';
more(CHARGE, [['MC', 'Megacoulombs', 1e6]]);
more(CONDUCTANCE, [['e²/h', 'Conductance quantum e²/h (quantized Hall)', 3.874045846e-5]]);
more(CONDUCTIVITY, [['statmho/cm', 'Statmhos per centimeter', 100 / 8.987551787368176e11]]);
more(RESISTIVITY, [['µΩ·in', 'Microohm inches', 1e-6 * IN]]);
more(FIELD_STRENGTH, [['kV/in', 'Kilovolts per inch', 1000 / IN], ['V/mil', 'Volts per mil (dielectric strength)', 1 / 2.54e-5], ['statV/in', 'Statvolts per inch', STATV / IN]]);
more(CAPACITANCE, [['MF', 'Megafarads', 1e6], ['aF', 'Attofarads', 1e-18], ['jar', 'Jars (historical)', 1.11265e-9], ['puff', 'Puffs (picofarads)', 1e-12]]);
more(INDUCTANCE, [['MH', 'Megahenries', 1e6], ['fH', 'Femtohenries', 1e-15]]);
more(MAG_FLUX, [['Mline', 'Megalines', 0.01], ['T·cm²', 'Tesla square centimeters', 1e-4], ['Φ0', 'Magnetic flux quanta', 2.067833848e-15]]);
more(MAG_DENSITY, [['Wb/cm²', 'Webers per square centimeter', 1e4], ['Wb/in²', 'Webers per square inch', 1 / (IN * IN)]]);
more(SURFACE_CURRENT, [['A/mil²', 'Amperes per square mil', 1 / 2.54e-5 ** 2]]);
more(SURFACE_TENSION, [['erg/mm²', 'Ergs per square millimeter', 0.1]]);
more(VOLUME_CHARGE, [['abC/in³', 'Abcoulombs per cubic inch', 10 / IN ** 3]]);
more(LUMINOUS_INTENSITY, [['candDE', 'Candles (German, ≈)', 1.05], ['candUK', 'Candles (UK, ≈)', 1.0], ['pentane', 'Pentane candles (10 cp)', 10], ['carcel', 'Carcel units (≈)', 9.74]]);
more(ILLUMINATION, [['flame', 'Flames (4 fc)', 4 / SQFT]]);
more(LUMINANCE, [['W/cm²·sr', 'Watts per sq cm per steradian (555 nm)', 683e4]]);
more(SPECIFIC_HEAT, [['kgf·m/kg·K', 'Kilogram-force meters per kilogram-kelvin', G0], ['lbf·ft/lb·R', 'Pound-force feet per pound-°R', G0 * FT / (5 / 9)], ['BTU/lb·C', 'BTU (IT) per pound-°C', BTU / LB]]);
more(THERMAL_CONDUCTIVITY, [['calIT/s·cm·C', 'Calories (IT) per second-centimeter-°C', CALIT * 100], ['kcalIT/h·m·C', 'Kilocalories (IT) per hour-meter-°C', 1.163], ['BTUth·ft/h·ft²·F', 'BTU (th) foot per hour-square foot-°F', BTUTH / H1 / (FT * 5 / 9)], ['BTUth·in/h·ft²·F', 'BTU (th) inch per hour-square foot-°F', BTUTH / H1 * IN / (SQFT * 5 / 9)], ['BTUth·in/s·ft²·F', 'BTU (th) inch per second-square foot-°F', BTUTH * IN / (SQFT * 5 / 9)]]);
more(HEAT_FLUX, [['kcalIT/h·m²', 'Kilocalories (IT) per hour-square meter', 1.163], ['kcalIT/h·ft²', 'Kilocalories (IT) per hour-square foot', 1.163 / SQFT], ['calIT/s·cm²', 'Calories (IT) per second-square centimeter', CALIT * 1e4], ['calIT/min·cm²', 'Calories (IT) per minute-square centimeter', CALIT * 1e4 / 60], ['calIT/h·cm²', 'Calories (IT) per hour-square centimeter', CALIT * 1e4 / H1], ['cal/h·cm²', 'Calories (th) per hour-square centimeter', CAL * 1e4 / H1],
  ['hp/ft²', 'Horsepower per square foot', HP / SQFT], ['PS/ft²', 'Metric horsepower per square foot', 735.49875 / SQFT], ['ft·lbf/min·ft²', 'Foot-pounds force per minute-square foot', LB * G0 * FT / 60 / SQFT], ['BTUth/s·ft²', 'BTU (th) per second-square foot', BTUTH / SQFT], ['BTUth/h·ft²', 'BTU (th) per hour-square foot', BTUTH / H1 / SQFT], ['BTUth/s·in²', 'BTU (th) per second-square inch', BTUTH / (IN * IN)], ['CHU/h·ft²', 'Centigrade heat units per hour-square foot', 1899.100534716 / H1 / SQFT]]);
more(HEAT_TRANSFER, [['calIT/s·cm²·C', 'Calories (IT) per second-sq cm-°C', CALIT * 1e4], ['kcalIT/h·ft²·C', 'Kilocalories (IT) per hour-sq ft-°C', 1.163 / SQFT], ['BTUth/s·ft²·F', 'BTU (th) per second-sq ft-°F', BTUTH / (SQFT * 5 / 9)], ['BTUth/h·ft²·F', 'BTU (th) per hour-sq ft-°F', BTUTH / H1 / (SQFT * 5 / 9)]]);
more(THERMAL_RESISTANCE, [['F·h/BTUth', 'Fahrenheit hours per BTU (th)', (5 / 9) / (BTUTH / H1)], ['F·s/BTUth', 'Fahrenheit seconds per BTU (th)', (5 / 9) / BTUTH]]);
more(THERMAL_EXPANSION, [['1/Re', 'Per degree Réaumur', 0.8]]);
more(TYPOGRAPHY, [['m', 'Meters', 1], ['chX', 'Characters (X, 1/12 in)', IN / 12]]);
more(FUEL_ECONOMY, [['nmi/L', 'Nautical miles per liter', 1.852], ['nmi/gal', 'Nautical miles per US gallon', 1.852 / (GAL * 1000)], ['km/igal', 'Kilometers per imperial gallon', 1 / (IGAL * 1000)], ['m/gal', 'Meters per US gallon', 1e-3 / (GAL * 1000)]]);
more(CONC_MASS, [['lb/igal', 'Pounds per imperial gallon', LB / IGAL], ['gr/igal', 'Grains per imperial gallon', LB / 7000 / IGAL], ['lb/MG', 'Pounds per million US gallons', LB / (1e6 * GAL)], ['lb/MIG', 'Pounds per million imperial gallons', LB / (1e6 * IGAL)]]);
more(WAVELENGTH, [['EHz', 'Exahertz', 1e18], ['mHz', 'Millihertz', 1e-3], ['µHz', 'Microhertz', 1e-6], ['nHz', 'Nanohertz', 1e-9], wl('pm', 'Wavelength, picometers', 1e-12), wl('λCe', 'Electron Compton wavelengths', 2.42631023538e-12), wl('λCp', 'Proton Compton wavelengths', 1.3214098536e-15), wl('λCn', 'Neutron Compton wavelengths', 1.31959090382e-15)]);

export const HEAT_AREA = q('heat-density', 'Heat density (per area)', ['J/cm²', 'Ly'], lin([
  ['J/m²', 'Joules per square meter', 1], ['kJ/m²', 'Kilojoules per square meter', 1e3], ['MJ/m²', 'Megajoules per square meter', 1e6], ['J/cm²', 'Joules per square centimeter', 1e4], ['Wh/m²', 'Watt-hours per square meter', 3600], ['kWh/m²', 'Kilowatt-hours per square meter', 3.6e6],
  ['Ly', 'Langleys (cal/cm²)', CAL * 1e4], ['kcal/m²', 'Kilocalories (th) per square meter', KCAL], ['BTU/ft²', 'BTU (IT) per square foot', BTU / SQFT], ['BTUth/ft²', 'BTU (th) per square foot', BTUTH / SQFT],
]), 'Energy received per unit area — solar irradiation (kWh/m²), radiant exposure and the langley used in meteorology.');
export const HEATING_VALUE = q('heating-value-mass', 'Heating value (per mass)', ['MJ/kg', 'BTU/lb'], lin([
  ['J/kg', 'Joules per kilogram', 1], ['kJ/kg', 'Kilojoules per kilogram', 1e3], ['MJ/kg', 'Megajoules per kilogram', 1e6], ['kWh/kg', 'Kilowatt-hours per kilogram', 3.6e6], ['Wh/kg', 'Watt-hours per kilogram', 3600],
  ['cal/g', 'Calories (th) per gram', CAL * 1e3], ['calIT/g', 'Calories (IT) per gram', CALIT * 1e3], ['kcal/kg', 'Kilocalories (th) per kilogram', CAL * 1e3], ['BTU/lb', 'BTU (IT) per pound', BTU / LB], ['BTUth/lb', 'BTU (th) per pound', BTUTH / LB], ['CHU/lb', 'Centigrade heat units per pound', 1899.100534716 / LB],
]), 'Calorific value of a fuel, or specific energy of a battery (Wh/kg). It is the inverse of specific fuel consumption.');
export const DOSE_RATE = q('dose-rate', 'Radiation: absorbed dose rate', ['Gy/h', 'rad/h'], lin([
  ['Gy/s', 'Grays per second', 1], ['Gy/min', 'Grays per minute', 1 / 60], ['Gy/h', 'Grays per hour', 1 / H1], ['mGy/s', 'Milligrays per second', 1e-3], ['mGy/h', 'Milligrays per hour', 1e-3 / H1], ['µGy/h', 'Micrograys per hour', 1e-6 / H1], ['nGy/h', 'Nanograys per hour', 1e-9 / H1], ['W/kg', 'Watts per kilogram', 1],
  ['rad/s', 'Rads per second', 0.01], ['rad/h', 'Rads per hour', 0.01 / H1], ['mrad/h', 'Millirads per hour', 1e-5 / H1],
]));
export const DOSE_EQ_RATE = q('dose-equivalent-rate', 'Radiation: dose equivalent rate', ['µSv/h', 'mrem/h'], lin([
  ['Sv/h', 'Sieverts per hour', 1], ['mSv/h', 'Millisieverts per hour', 1e-3], ['µSv/h', 'Microsieverts per hour', 1e-6], ['nSv/h', 'Nanosieverts per hour', 1e-9], ['Sv/s', 'Sieverts per second', H1], ['mSv/yr', 'Millisieverts per year', 1e-3 / (365.25 * 24)], ['µSv/d', 'Microsieverts per day', 1e-6 / 24],
  ['rem/h', 'Rem per hour', 0.01], ['mrem/h', 'Millirem per hour', 1e-5], ['µrem/h', 'Microrem per hour', 1e-8], ['mrem/yr', 'Millirem per year', 1e-5 / (365.25 * 24)],
]), 'Geiger counters usually read in µSv/h. Natural background is roughly 0.05–0.3 µSv/h, depending on location and altitude.');
