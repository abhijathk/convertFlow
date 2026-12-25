import { describe, it, expect } from 'vitest';
import * as E from '../lib/toolkit/everyday-core';
import { getTool, defaultOpts, runTool } from '../lib/toolkit/registry';
import { TOOL_ABOUT } from '../lib/toolkit/about';

const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(tol);
const IDS = ['size-converter', 'coordinate-tools', 'geometry-calculators', 'calendar-tools', 'science-calculators', 'workshop-calculators', 'word-games', 'grade-calculators', 'health-calculators', 'money-tools', 'random-generators', 'math-tools'];

describe('everyday tools: every mode runs with its defaults', () => {
  it('runs each mode and shows no NaN / undefined', async () => {
    for (const id of IDS) {
      const t = getTool(id)!; expect(t, id).toBeTruthy(); expect(TOOL_ABOUT[id], `${id} about`).toBeTruthy();
      for (const m of t.modes!) {
        if (id === 'money-tools' && m.value === 'currency') continue; // needs the network
        const input = t.examples?.[m.value] ?? '';
        const r = await runTool(t, input, { ...defaultOpts(t), mode: m.value });
        expect(r.text, `${id}/${m.value}`).not.toMatch(/NaN|undefined|Infinity(?!\b.*∞)/);
        if (t.aboutByMode && ['size-converter', 'coordinate-tools', 'geometry-calculators', 'calendar-tools', 'science-calculators', 'workshop-calculators', 'grade-calculators'].includes(id)) expect(t.aboutByMode[m.value], `${id}/${m.value} about`).toBeTruthy();
      }
    }
    expect(getTool('typing-test')?.custom).toBe('typing');
  });
});

describe('coordinates', () => {
  it('parses every common notation', () => {
    expect(E.parsePoint('40.7128, -74.0060')).toEqual([40.7128, -74.006]);
    const [la, lo] = E.parsePoint('40°42′46″N 74°0′22″W'); near(la, 40.712778, 1e-6); near(lo, -74.006111, 1e-6);
    const [la2, lo2] = E.parsePoint('51 30.44 N, 0 7.65 W'); near(la2, 51.507333, 1e-6); near(lo2, -0.1275, 1e-6);
    expect(() => E.parsePoint('95, 10')).toThrow(/Latitude/);
    expect(E.toDMS(-33.8688, 'lat')).toBe('33°52′07.68″S');
  });
  it('Vincenty matches the published Flinders Peak → Buninyong example', () => {
    const v = E.vincenty(-(37 + 57 / 60 + 3.7203 / 3600), 144 + 25 / 60 + 29.5244 / 3600, -(37 + 39 / 60 + 10.1561 / 3600), 143 + 55 / 60 + 35.3839 / 3600);
    near(v.m, 54972.271, 0.01); near(v.brg1, 306 + 52 / 60 + 5.37 / 3600, 1e-4);
  });
  it('great circle, midpoint and destination are consistent', () => {
    near(E.haversine(51.5, 0, 40.7, -74) / 1000, 5575, 10);
    const [a, b] = E.destination(51.5, 0, 45, 100000); near(E.haversine(51.5, 0, a, b), 100000, 0.5); near(E.bearing(51.5, 0, a, b), 45, 0.5);
    expect(E.compass(44)).toBe('NE');
  });
  it('UTM round-trips and matches a known point', () => {
    const u = E.toUTM(48.8584, 2.2945); expect(u.zone).toBe(31); expect(u.band).toBe('U'); near(u.e, 448252.0, 0.1); near(u.n, 5411954.91, 0.1); // checked against an independent Krüger-series implementation
    const [la, lo] = E.fromUTM(31, 'N', u.e, u.n); near(la, 48.8584, 1e-7); near(lo, 2.2945, 1e-7);
    const s = E.toUTM(-33.8568, 151.2153); expect(s.hemi).toBe('S'); const [la2, lo2] = E.fromUTM(s.zone, 'S', s.e, s.n); near(la2, -33.8568, 1e-7); near(lo2, 151.2153, 1e-7);
    expect(E.utmZone(60, 5)).toBe(32);
  });
  it('OS National Grid matches the Ordnance Survey worked example and round-trips', () => {
    const g = E.osgb36ToGrid(52 + 39 / 60 + 27.2531 / 3600, 1 + 43 / 60 + 4.5177 / 3600);
    near(g.e, 651409.903, 0.001); near(g.n, 313177.27, 0.001);
    const [la, lo] = E.gridToOsgb36(651409.903, 313177.27); near(la, 52 + 39 / 60 + 27.2531 / 3600, 1e-8); near(lo, 1 + 43 / 60 + 4.5177 / 3600, 1e-8);
    expect(E.gridRef(651409, 313177)).toBe('TG 51409 13177');
    expect(E.parseGridRef('TG 51409 13177')).toEqual({ e: 651409, n: 313177 });
    expect(E.parseGridRef('TQ3080')).toEqual({ e: 530000, n: 180000 });
    const w = E.wgs84ToOsgb(51.50101, -0.14156); expect(E.gridRef(w.e, w.n, 3)).toMatch(/^TQ 29\d 79\d$/);
    const [a, b] = E.osgbToWgs84(w.e, w.n); near(a, 51.50101, 1e-6); near(b, -0.14156, 1e-6);
  });
});

describe('geometry', () => {
  it('solves triangles in every case', () => {
    const [t] = E.solveTriangle({ a: 3, b: 4, c: 5 }); near(t.C, 90, 1e-9); near(E.triangleExtras(t).area, 6, 1e-9);
    const [s] = E.solveTriangle({ a: 7, b: 9, C: 60 }); near(s.c, Math.sqrt(49 + 81 - 63), 1e-9);
    const [x] = E.solveTriangle({ A: 30, B: 60, c: 10 }); near(x.a, 5, 1e-9); near(x.b, 5 * Math.sqrt(3), 1e-9);
    expect(E.solveTriangle({ a: 6, b: 8, A: 30 })).toHaveLength(2);
    expect(() => E.solveTriangle({ a: 1, b: 2, c: 5 })).toThrow();
    expect(() => E.solveTriangle({ A: 60, B: 60, C: 60 })).toThrow(/side/);
  });
  it('converts Euler angles and quaternions both ways', () => {
    const q = E.eulerToQuat(30, 15, 10), [y, p, r] = E.quatToEuler(...q); near(y, 30, 1e-9); near(p, 15, 1e-9); near(r, 10, 1e-9);
    const [w, , , z] = E.eulerToQuat(90, 0, 0); near(w, Math.SQRT1_2, 1e-12); near(z, Math.SQRT1_2, 1e-12);
  });
  it('tool results for shapes and solids', async () => {
    const t = getTool('geometry-calculators')!, run = (o: Record<string, string | number>) => runTool(t, '', { ...defaultOpts(t), ...o });
    expect((await run({ mode: 'shape2d', 'shape2d.shape': 'circle', 'shape2d.circle_r': 1 })).text).toMatch(/Area\s+3\.14159 m²/);
    expect((await run({ mode: 'solid3d', 'solid3d.solid': 'sphere', 'solid3d.sphere_r': 10, 'solid3d.u': 'cm' })).text).toMatch(/Litres\s+4\.18879/);
    expect((await run({ mode: 'right', 'right.a': '', 'right.b': '', 'right.c': '10', 'right.A': '30' })).text).toMatch(/Leg a\s+5\b/);
  });
});

describe('sizes', () => {
  it('shoe systems are consistent with each other', () => {
    for (const s of ['usM', 'usW', 'uk', 'eu', 'au', 'auW', 'jp', 'mondo'] as const) near(E.shoeFromFoot(s, E.footFromShoe(s, 9)), 9, 1e-9);
    near(E.shoeFromFoot('uk', E.footFromShoe('usM', 9)), 8, 1e-9);
    near(E.shoeFromFoot('usW', E.footFromShoe('usM', 9)), 10.5, 1e-9);
    const eu = E.shoeFromFoot('eu', E.footFromShoe('usM', 9)); expect(eu).toBeGreaterThan(41.5); expect(eu).toBeLessThan(43.5);
  });
  it('ring sizes follow the published formulas', () => {
    const r = E.ringFromDiameter(E.ringDiameterFrom('us', '7')); near(r.d, 17.3196, 1e-4); expect(r.uk).toMatch(/^N|^O/); near(r.iso, 54.41, 0.01);
    near(E.ringDiameterFrom('uk', 'A'), 37.8 / Math.PI, 1e-12); near(E.ringDiameterFrom('jp', '9'), 15.667, 0.001);
  });
});

describe('weather, atmosphere and water', () => {
  it('matches published tables', () => {
    near(E.windChill(-10, 20), -17.9, 0.1);
    near(E.heatIndex(32.2, 70), 40.6, 0.6); // 90 °F, 70% → 105 °F
    near(E.dewPoint(25, 60), 16.7, 0.1); near(E.relHumidity(25, E.dewPoint(25, 60)), 60, 1e-6);
    const s = E.isa(0); near(s.T, 288.15, 1e-9); near(s.p, 101325, 1e-6); near(s.rho, 1.225, 0.0005); near(s.a, 340.29, 0.01);
    const t = E.isa(11019.13); near(t.T, 216.65, 0.01); near(t.p, 22632, 2);
    near(E.waterDensity(4), 999.97, 0.01); near(E.waterDensity(20), 998.2, 0.01);
    near(E.mixState((2 * E.waterEnthalpy(80, 'water') + 0.5 * E.waterEnthalpy(-10, 'ice')) / 2.5).t, 47.03, 0.01); // 2 kg water at 80 °C + 0.5 kg ice at −10 °C
    near(E.sgToBrix(E.brixToSG(12)), 12, 0.05); near(E.sgToBaume(1.1), 13.18, 0.01);
  });
  it('dates and zodiacs', () => {
    expect(E.isLeap(2000)).toBe(true); expect(E.isLeap(1900)).toBe(false); expect(E.isLeap(2024)).toBe(true);
    near(E.julianDate(Date.UTC(2000, 0, 1, 12)), 2451545, 1e-9);
    expect(E.chineseZodiac(2024).animal).toBe('Dragon'); expect(E.chineseZodiac(2024).element).toBe('Wood');
    expect(E.westernZodiac(3, 21)).toBe('Aries'); expect(E.westernZodiac(12, 25)).toBe('Capricorn'); expect(E.westernZodiac(1, 19)).toBe('Capricorn'); expect(E.westernZodiac(1, 20)).toBe('Aquarius');
  });
});

describe('word games and other modes', () => {
  it('transforms text', async () => {
    const t = getTool('word-games')!, run = (mode: string, s: string, o: Record<string, string | number> = {}) => runTool(t, s, { ...defaultOpts(t), mode, ...o });
    expect((await run('pig', 'Hello apple string')).text).toBe('Ellohay appleway ingstray');
    expect((await run('nato', 'SOS 1')).text).toBe('Sierra Oscar Sierra / One');
    expect((await run('nato', 'Sierra Oscar Sierra / One', { 'nato.dir': 'from' })).text).toBe('SOS 1');
    expect((await run('numeronym', 'internationalization')).text).toBe('i18n');
    expect((await run('leet', 'leet')).text).toBe('1337');
  });
  it('health, money and grades', async () => {
    const h = getTool('health-calculators')!, hr = (o: Record<string, string | number>) => runTool(h, '', { ...defaultOpts(h), ...o });
    expect((await hr({ mode: 'lab', 'lab.t': 'glucose', 'lab.v': 100, 'lab.from': 'us' })).text).toMatch(/5\.55 mmol\/L/);
    expect((await hr({ mode: 'lab', 'lab.t': 'a1c', 'lab.v': 7, 'lab.from': 'us' })).text).toMatch(/53 mmol\/mol/);
    expect((await hr({ mode: 'bmr', 'bmr.sex': 'm', 'bmr.age': 30, 'bmr.kg': 80, 'bmr.cm': 180 })).text).toMatch(/1,780 kcal\/day/);
    const g = getTool('grade-calculators')!;
    expect((await runTool(g, '', { ...defaultOpts(g), mode: 'gpa', 'gpa.rows': 'A, 3\nB, 3' })).text).toMatch(/Term GPA\s+3\.500/);
    const m = getTool('money-tools')!;
    expect((await runTool(m, '', { ...defaultOpts(m), mode: 'basis', 'basis.rows': '10, 100\n10, 200', 'basis.now': 0 })).text).toMatch(/Average cost per share\s+\$150\.00\b/);
    const r = getTool('random-generators')!;
    const lot = await runTool(r, '', { ...defaultOpts(r), mode: 'lottery', 'lottery.game': '6-49', 'lottery.lines': 3 });
    expect(lot.text.split('\n')).toHaveLength(3); expect(lot.calc!.headline!.value).toBe('1 in 13,983,816');
  });
});
