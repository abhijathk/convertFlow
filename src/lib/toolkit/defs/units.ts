// Unit Converters: every quantity from unitconverters.net (plus cooking measures), merged into a few
// grouped tools. Each tool has a "Quantity" selector; each quantity is one converter with an
// all-units table. The maths lives in units-core.ts and the unit tables in units-data.ts.
import { consumer, sel, num, ToolError } from '../define';
import { combine, member } from '../combine';
import type { Member } from '../combine';
import type { ToolDef, ToolOutput } from '../types';
import { convert, fmtNum, unitLabel, type Quantity } from '../units-core';
import * as D from '../units-data';

const leaf = (qty: Quantity): ToolDef => {
  const choices = qty.units.map(u => [u[0], unitLabel(u)] as [string, string]);
  return consumer('units', {
    id: qty.id, name: qty.name, description: `Convert ${qty.name.toLowerCase()} between ${qty.units.length} units.`, input: 'none', live: true,
    options: [num('v', 'Value', 1), sel('from', 'From', choices, qty.def[0]), sel('to', 'To', choices, qty.def[1])],
    run: (_s, o): ToolOutput => {
      const v = Number(o.v), from = String(o.from), to = String(o.to);
      if (!Number.isFinite(v)) throw new ToolError('Enter a number to convert.');
      const bad = qty.check?.(v, from); if (bad) throw new ToolError(bad);
      const f = qty.units.find(u => u[0] === from)!, t = qty.units.find(u => u[0] === to)!;
      const result = convert(qty, v, from, to);
      if (!Number.isFinite(result)) throw new ToolError('That value has no equivalent in the chosen unit.');
      const line = `${fmtNum(v)} ${f[0]} = ${fmtNum(result)} ${t[0]}`;
      const rows = qty.units.map(u => ({ cells: [unitLabel(u), fmtNum(convert(qty, v, from, u[0]))], strong: u[0] === to }));
      return { text: line, stats: [[`${fmtNum(v)} ${f[0]}`, `${fmtNum(result)} ${t[0]}`]], calc: { headline: { label: `${fmtNum(v)} ${f[1]} equals`, value: `${fmtNum(result)} ${t[0]}` }, tables: [{ title: 'All units', head: ['Unit', 'Value'], rows }] } };
    },
  });
};

const about = (qty: Quantity) => {
  const sample = qty.units.slice(0, 4).map(u => u[1].toLowerCase()).join(', ');
  return { title: `${qty.name} converter`, text: [`Convert ${qty.name.toLowerCase()} between ${qty.units.length} units — for example ${sample}.`, qty.note ?? 'Pick the unit you have and the unit you want. The table lists the same value in every other unit.'] };
};

/** Each tool's groups and quantities, so a phone app can list them without loading the tool itself. */
export const UNIT_PARTS: Record<string, [group: string, quantities: Quantity[]][]> = {};

const tool = (id: string, name: string, description: string, icon: string, keywords: string[], parts: [string, Quantity[]][]): ToolDef => {
  UNIT_PARTS[id] = parts;
  const members: Member[] = [], aboutByMode: NonNullable<ToolDef['aboutByMode']> = {}, kw = new Set(keywords);
  for (const [group, list] of parts) for (const qty of list) { members.push(member(qty.id, qty.name, leaf(qty), group)); aboutByMode[qty.id] = about(qty); kw.add(qty.name.toLowerCase()); }
  return combine({ id, name, description, icon, category: 'units', audience: 'consumer', keywords: [...kw], calcLayout: true, aboutByMode, modeLabel: 'Quantity' }, members);
};

export const lengthAreaVolume = tool('convert-length-area-volume', 'Length, Area & Volume', 'Meters, miles, light-years and world units (li, shaku, verst, wa); acres, hectares, tsubo, mu, rai, marla; liters, gallons, barrels, bushels, shō and koku; plus points, picas and image resolution.', 'ruler',
  ['length converter', 'tsubo to sqm', 'tola to grams', 'bigha', 'jin to kg', 'shaku', 'rai to sqm', 'pood', 'distance', 'miles to km', 'feet to meters', 'inches to cm', 'acres to hectares', 'liters to gallons', 'cubic meters', 'light year', 'parsec', 'board foot', 'bushel', 'ppi', 'points to pixels'],
  [['Length', [D.LENGTH]], ['Area', [D.AREA]], ['Volume', [D.VOLUME, D.VOLUME_DRY, D.VOLUME_LUMBER]], ['Print & screen', [D.TYPOGRAPHY, D.IMAGE_RES]]]);

export const massDensity = tool('convert-mass-density', 'Mass, Density & Inertia', 'Kilograms, pounds, stone, troy ounces and carats, plus jin, tola, momme, pood, arroba and other regional weights; density, specific volume and moment of inertia.', 'ruler',
  ['weight converter', 'kg to lb', 'pounds to kg', 'ounces to grams', 'stone', 'troy ounce', 'carat', 'density', 'specific volume', 'moment of inertia'],
  [['Mass', [D.MASS]], ['Density & volume', [D.DENSITY, D.SPECIFIC_VOLUME]], ['Rotation', [D.INERTIA]]]);

export const temperatureHeat = tool('convert-temperature-heat', 'Temperature & Heat', 'Celsius, Fahrenheit, Kelvin and the historical scales; temperature intervals, thermal conductivity, specific heat, expansion, heat flux and heat transfer.', 'ruler',
  ['temperature converter', 'celsius to fahrenheit', 'fahrenheit to celsius', 'kelvin', 'rankine', 'thermal conductivity', 'specific heat', 'heat transfer coefficient', 'thermal resistance', 'thermal expansion'],
  [['Temperature', [D.TEMPERATURE, D.TEMP_INTERVAL]], ['Heat properties', [D.THERMAL_CONDUCTIVITY, D.SPECIFIC_HEAT, D.THERMAL_RESISTANCE, D.THERMAL_EXPANSION]], ['Heat flow', [D.HEAT_FLUX, D.HEAT_TRANSFER, D.HEAT_AREA, D.ENERGY_DENSITY, D.HEATING_VALUE]]]);

export const timeMotion = tool('convert-time-speed-angle', 'Time, Speed, Angle & Frequency', 'Seconds to centuries; km/h, mph and knots; acceleration; degrees and radians; angular velocity; hertz and wavelength.', 'ruler',
  ['time converter', 'speed converter', 'kmh to mph', 'mph to kmh', 'knots', 'mach', 'acceleration', 'g force', 'degrees to radians', 'rpm', 'hertz', 'wavelength', 'frequency to wavelength'],
  [['Time', [D.TIME]], ['Speed & acceleration', [D.SPEED, D.ACCELERATION]], ['Angles & rotation', [D.ANGLE, D.ANGULAR_VELOCITY, D.ANGULAR_ACCEL]], ['Frequency', [D.FREQUENCY, D.WAVELENGTH]]]);

export const forceEnergy = tool('convert-force-pressure-energy', 'Force, Pressure, Energy & Power', 'Newtons and pounds-force, torque, pressure (psi, bar, atm, mmHg), energy (joules, calories, kWh, BTU, eV), power (watts, horsepower) and fuel economy.', 'ruler',
  ['force converter', 'newton', 'torque converter', 'pressure converter', 'psi to bar', 'bar to psi', 'atm', 'mmhg', 'energy converter', 'joules to calories', 'kwh', 'btu', 'power converter', 'watts to horsepower', 'hp to kw', 'mpg', 'l/100km', 'fuel consumption'],
  [['Force', [D.FORCE, D.TORQUE]], ['Pressure', [D.PRESSURE]], ['Energy & power', [D.ENERGY, D.POWER]], ['Fuel', [D.FUEL_ECONOMY, D.FUEL_MASS, D.FUEL_VOLUME]]]);

export const dataUnits = tool('convert-data-prefixes', 'Data Storage, Transfer & Prefixes', 'Bits, bytes, KB vs KiB, discs and disks; Mbps and MB/s with common link speeds; SI and binary prefixes; lakh, crore and other world number names.', 'ruler',
  ['data storage converter', 'bytes', 'gb to mb', 'kb', 'gib', 'mbps to mb/s', 'bandwidth', 'download speed', 'si prefix', 'kilo mega giga', 'binary prefix'],
  [['Storage', [D.DATA_STORAGE]], ['Transfer', [D.DATA_TRANSFER]], ['Prefixes & number names', [D.SI_PREFIXES, D.NUMBER_NAMES]]]);

export const electricity = tool('convert-electricity', 'Electricity', 'Charge, current, voltage, resistance, conductance, capacitance and inductance, plus charge and current densities, resistivity, conductivity and field strength.', 'ruler',
  ['electric charge', 'mah to coulomb', 'amps', 'volts', 'ohms', 'resistance converter', 'siemens', 'capacitance converter', 'farad', 'inductance converter', 'henry', 'resistivity', 'conductivity', 'field strength'],
  [['Charge & current', [D.CHARGE, D.CURRENT]], ['Circuit values', [D.POTENTIAL, D.RESISTANCE, D.CONDUCTANCE, D.CAPACITANCE, D.INDUCTANCE]], ['Materials & fields', [D.RESISTIVITY, D.CONDUCTIVITY, D.FIELD_STRENGTH]], ['Densities', [D.LINEAR_CHARGE, D.SURFACE_CHARGE, D.VOLUME_CHARGE, D.LINEAR_CURRENT, D.SURFACE_CURRENT]]]);

export const magnetismRadiation = tool('convert-magnetism-radiation', 'Magnetism & Radiation', 'Tesla, gauss, weber and maxwell, oersted and gilbert; sievert and rem, gray and rad, becquerel and curie, roentgen.', 'ruler',
  ['magnetic flux density', 'tesla to gauss', 'weber', 'oersted', 'magnetomotive force', 'sievert to rem', 'msv', 'gray to rad', 'becquerel to curie', 'roentgen', 'radiation dose', 'radioactivity'],
  [['Magnetism', [D.MAG_DENSITY, D.MAG_FLUX, D.MAG_FIELD, D.MMF]], ['Radiation', [D.DOSE_EQUIV, D.ABSORBED_DOSE, D.DOSE_EQ_RATE, D.DOSE_RATE, D.ACTIVITY, D.EXPOSURE]]]);

export const fluids = tool('convert-flow-viscosity', 'Flow, Viscosity & Concentration', 'Volume, mass and molar flow rates, viscosity (poise, stokes), surface tension, vapor permeability, and concentration in molar, mass-per-volume, percent and ppm.', 'ruler',
  ['flow rate converter', 'gpm to lpm', 'cfm', 'cfs', 'viscosity converter', 'centipoise', 'centistokes', 'surface tension', 'permeability', 'perm', 'concentration converter', 'molar', 'ppm', 'mg/l', 'percent'],
  [['Flow', [D.FLOW, D.FLOW_MASS, D.FLOW_MOLAR, D.MASS_FLUX]], ['Viscosity & surfaces', [D.VISCOSITY_DYN, D.VISCOSITY_KIN, D.SURFACE_TENSION, D.PERMEANCE, D.PERMEABILITY]], ['Concentration', [D.CONC_MOLAR, D.CONC_MASS, D.CONC_RATIO]]]);

export const lightSound = tool('convert-light-sound', 'Light & Sound', 'Lux and foot-candles, candelas, nits and lamberts; sound pressure in pascals and decibels, intensity, loudness in phons and sones, and decibel/neper ratios.', 'ruler',
  ['illuminance', 'lux to foot candle', 'lumens', 'candela', 'luminance', 'nits', 'lambert', 'decibels', 'db to pascal', 'sound pressure level', 'spl', 'phon', 'sone', 'neper'],
  [['Light', [D.ILLUMINATION, D.LUMINANCE, D.LUMINOUS_INTENSITY]], ['Sound', [D.SOUND_PRESSURE, D.SOUND_INTENSITY, D.LOUDNESS, D.LEVEL_RATIO]]]);

export const kitchen = tool('convert-cooking', 'Cooking & Kitchen', 'Teaspoons, tablespoons, cups, drops, pinches and dashes; butter by stick, cup or gram; oven temperature in °C, °F, fan and gas mark.', 'ruler',
  ['cooking converter', 'cups to ml', 'tablespoons to ml', 'teaspoon', 'pinch', 'dash', 'butter sticks', 'gas mark', 'oven temperature', 'fan oven', 'baking'],
  [['Volume', [D.COOKING]], ['Ingredients', [D.BUTTER]], ['Oven', [D.OVEN]]]);

export const unitTools: ToolDef[] = [lengthAreaVolume, massDensity, temperatureHeat, timeMotion, forceEnergy, dataUnits, electricity, magnetismRadiation, fluids, lightSound, kitchen];
/** Every quantity, for tests. */
export const ALL_QUANTITIES: Quantity[] = Object.values(D).filter((x): x is Quantity => typeof x === 'object' && x !== null && 'units' in x);
