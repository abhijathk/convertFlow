import { combine, member } from '../combine';
import { num, ToolError } from '../define';
import { calcFor, out, sig } from './calc-ui';
import type { ToolOutput } from '../types';

function experiment(category: 'chemistry' | 'physics') {
  return (mode: string, label: string, fields: [string, string, number][], solve: (...values: number[]) => ToolOutput) =>
    member(mode, label, calcFor(category)(fields.map(([key, title, initial]) => num(key, title, initial, 0)), options =>
      solve(...fields.map(([key, title]) => {
        const raw = options[key];
        const value = Number(raw);
        const allowZero = key === 'spot';
        if (raw == null || !String(raw).trim() || !Number.isFinite(value) || value < 0 || (!allowZero && value === 0))
          throw new ToolError(`${title} must be ${allowZero ? 'zero or greater' : 'positive'}.`);
        return value;
      }))));
}

const chem = experiment('chemistry');
export const chromatography = combine({
  id: 'chromatography-lab', name: 'Chromatography Lab', category: 'chemistry', audience: 'consumer', icon: 'flask',
  description: 'Calculate TLC retention factors, peak resolution and column efficiency from measured distances and times.',
  keywords: ['TLC', 'Rf', 'HPLC', 'GC', 'theoretical plates', 'peak resolution', 'plate height'],
}, [
  chem('tlc', 'TLC retention factor', [
    ['spot', 'Distance to spot centre (mm)', 24], ['front', 'Distance to solvent front (mm)', 60],
  ], (spot, front) => {
    if (spot > front) throw new ToolError('The spot cannot be beyond the solvent front.');
    return out([['Retention factor (Rf)', sig(spot / front)]], 'Rf = spot distance / solvent front distance. Measure both from the origin.');
  }),
  chem('resolution', 'Peak resolution', [
    ['first', 'First retention time (min)', 4], ['second', 'Second retention time (min)', 4.6],
    ['w1', 'First baseline width (min)', 0.35], ['w2', 'Second baseline width (min)', 0.45],
  ], (a, b, w1, w2) => {
    if (b <= a) throw new ToolError('The second peak must come after the first.');
    return out([['Resolution (Rs)', sig(2 * (b - a) / (w1 + w2))], ['Peak spacing', sig(b - a) + ' min']],
      'Rs = 2(t₂ − t₁) / (w₁ + w₂). Use baseline widths for both peaks.');
  }),
  chem('plates', 'Column efficiency', [
    ['time', 'Retention time (min)', 5], ['width', 'Baseline width (min)', 0.2], ['length', 'Column length (mm)', 150],
  ], (time, width, length) => {
    const plates = 16 * (time / width) ** 2;
    return out([['Theoretical plates (N)', sig(plates)], ['Plate height', sig(1000 * length / plates) + ' µm']],
      'N = 16(tᵣ / w)² and H = L / N. Assumes a Gaussian peak measured at the baseline.');
  }),
]);

const physics = experiment('physics');
const area = (diameterMm: number) => Math.PI * (diameterMm / 2000) ** 2;
export const materials = combine({
  id: 'materials-lab', name: 'Material Properties Lab', category: 'physics', audience: 'consumer', icon: 'atom',
  description: 'Measure Young’s modulus, wire resistivity and linear thermal expansion from lab readings.',
  keywords: ['stress', 'strain', 'elasticity', 'resistivity', 'conductivity', 'thermal expansion', 'Young modulus'],
}, [
  physics('elastic', 'Young’s modulus', [
    ['force', 'Tensile force (N)', 100], ['diameter', 'Wire diameter (mm)', 1],
    ['length', 'Original length (m)', 1], ['extension', 'Extension (mm)', 0.64],
  ], (force, diameter, length, extension) => {
    const stress = force / area(diameter);
    const strain = extension / (1000 * length);
    return out([['Young’s modulus', sig(stress / strain / 1e9) + ' GPa'], ['Stress', sig(stress / 1e6) + ' MPa'], ['Strain', sig(strain)]],
      'E = (F / A) / (ΔL / L). Assumes a uniform round wire in the linear elastic range.');
  }),
  physics('wire', 'Wire resistivity', [
    ['resistance', 'Wire resistance (Ω)', 0.043], ['diameter', 'Wire diameter (mm)', 1], ['length', 'Wire length (m)', 2],
  ], (resistance, diameter, length) => {
    const rho = resistance * area(diameter) / length;
    return out([['Resistivity', sig(rho) + ' Ω·m'], ['Conductivity', sig(1 / rho) + ' S/m']],
      'ρ = RA / L and σ = 1 / ρ. Use a uniform round wire and subtract lead resistance first.');
  }),
  physics('expansion', 'Linear thermal expansion', [
    ['length', 'Original length (m)', 1], ['extension', 'Increase in length (mm)', 0.6], ['rise', 'Temperature rise (K)', 50],
  ], (length, extension, rise) => out([['Mean expansion coefficient', sig(extension * 1000 / (length * rise)) + ' µm/(m·K)']],
    'α = ΔL / (L₀ ΔT). For a freely expanding sample heated uniformly.')),
]);
