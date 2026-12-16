import { describe, expect, it } from 'vitest';
import { addStudents, applyCurve, assignmentStats, attendanceCsv, attendanceSummary, classOverview, dayRate, gradebookCsv, loadStore, markAll, missingWork, newClass, newStore, nextMark, parseRoster, parseScoreInput, quizToText, removeStudent, reportPages, rosterCsv, schoolDays, setScore, sortByName, studentGrade, uid, weightsWarning, type ClassData } from '../lib/toolkit/teacher-core';
import { parseQuiz } from '../lib/toolkit/print-teach';

function demo(): { c: ClassData; ann: string; ben: string; hw: string; test: string } {
  const c = newClass('Year 8 Maths');
  addStudents(c, [{ name: 'Ann Lee', sid: '101' }, { name: 'Ben Carter', sid: '102' }, { name: 'Cal Diaz', sid: '' }]);
  c.categories = [{ id: 'hw', name: 'Homework', weight: 30, drop: 0 }, { id: 'tests', name: 'Tests', weight: 70, drop: 0 }];
  c.assignments = [{ id: 'h1', name: 'HW 1', cat: 'hw', max: 10, date: '2020-01-10' }, { id: 'h2', name: 'HW 2', cat: 'hw', max: 20, date: '2020-01-17' }, { id: 't1', name: 'Test 1', cat: 'tests', max: 50, date: '2020-02-01' }];
  const [ann, ben] = c.students.map((s) => s.id);
  setScore(c, 'h1', ann, 8); setScore(c, 'h2', ann, 15); setScore(c, 't1', ann, 40);
  setScore(c, 'h1', ben, 10); setScore(c, 't1', ben, 'x');
  return { c, ann, ben, hw: 'hw', test: 'tests' };
}
describe('roster', () => {
  it('parses names, IDs and Last, First', () => {
    expect(parseRoster('Ann Lee\nBen Carter, 102\nDiaz, Cal\nCal Diaz\nann lee', false)).toEqual([{ name: 'Ann Lee', sid: '' }, { name: 'Ben Carter', sid: '102' }, { name: 'Diaz Cal', sid: '' }, { name: 'Cal Diaz', sid: '' }]);
    expect(parseRoster('Lee, Ann, S12\nCarter,Ben', true)).toEqual([{ name: 'Ann Lee', sid: 'S12' }, { name: 'Ben Carter', sid: '' }]);
    expect(parseRoster('Ann\tA1\n\n  ', false)).toEqual([{ name: 'Ann', sid: 'A1' }]);
  });
  it('adds without duplicates and removes with their data', () => {
    const { c, ann } = demo();
    expect(addStudents(c, [{ name: 'ann lee', sid: '' }, { name: 'Dee Fox', sid: '' }])).toBe(1);
    removeStudent(c, ann);
    expect(c.students.map((s) => s.name)).toEqual(['Ben Carter', 'Cal Diaz', 'Dee Fox']);
    expect(c.scores.h1[ann]).toBeUndefined();
    expect(sortByName([{ id: '1', name: 'bob', sid: '' }, { id: '2', name: 'Alice', sid: '' }]).map((s) => s.name)).toEqual(['Alice', 'bob']);
  });
});
describe('gradebook', () => {
  it('weights categories by points within each category', () => {
    const { c, ann, ben } = demo(), g = studentGrade(c, ann);
    // homework 23/30 = 76.667%, tests 40/50 = 80%; 0.3 × 76.667 + 0.7 × 80 = 79
    expect(g.cats[0]).toMatchObject({ earned: 23, max: 30 });
    expect(g.cats[0].pct).toBeCloseTo(76.6667, 4);
    expect(g.pct).toBeCloseTo(79, 9);
    expect(g.letter).toBe('C');
    // Ben: homework 10/10 = 100%, test excused, so only homework counts
    expect(studentGrade(c, ben)).toMatchObject({ pct: 100, letter: 'A' });
    expect(studentGrade(c, c.students[2].id)).toMatchObject({ pct: null, letter: '–' });
  });
  it('drops the lowest scores, counts blanks as zero on request and handles unweighted classes', () => {
    const { c, ann } = demo();
    c.categories[0].drop = 1;
    // homework percentages 80% (8/10) and 75% (15/20): the lower one (75%) is dropped, leaving 8/10
    expect(studentGrade(c, ann).cats[0]).toMatchObject({ earned: 8, max: 10, dropped: 1 });
    c.categories[0].drop = 0;
    const cal = c.students[2].id;
    c.emptyAsZero = true;
    expect(studentGrade(c, cal).pct).toBe(0);
    expect(studentGrade(c, cal, '2020-01-12').cats[0]).toMatchObject({ earned: 0, max: 10 });
    c.categories.forEach((k) => (k.weight = 0));
    expect(studentGrade(c, ann).pct).toBeCloseTo((8 + 15 + 40) / 80 * 100, 9);
  });
  it('re-scales when a category has no work yet', () => {
    const { c } = demo(), cal = c.students[2].id;
    setScore(c, 'h1', cal, 5);
    expect(studentGrade(c, cal).pct).toBe(50);
    expect(weightsWarning(c)).toBeNull();
    c.categories[0].weight = 40;
    expect(weightsWarning(c)).toContain('110%');
  });
  it('validates score entry', () => {
    expect(parseScoreInput('85')).toEqual({ ok: true, value: 85 });
    expect(parseScoreInput('72.5%')).toEqual({ ok: true, value: 72.5 });
    expect(parseScoreInput(' x ')).toEqual({ ok: true, value: 'x' });
    expect(parseScoreInput('')).toEqual({ ok: true, value: null });
    expect(parseScoreInput('-3')).toMatchObject({ ok: false });
    expect(parseScoreInput('abc')).toMatchObject({ ok: false });
    const { c, ann } = demo(); setScore(c, 'h1', ann, null);
    expect(c.scores.h1[ann]).toBeUndefined();
  });
  it('statistics, overview, missing work and curves', () => {
    const { c, ann, ben } = demo();
    expect(assignmentStats(c, 'h1')).toMatchObject({ n: 2, missing: 1, mean: 9, min: 8, max: 10, meanPct: 90 });
    expect(assignmentStats(c, 't1')).toMatchObject({ n: 1, excused: 1, missing: 1, mean: 40 });
    expect(assignmentStats(c, 'h2').n).toBe(1);
    setScore(c, 'h2', ann, null); setScore(c, 'h2', ben, null);
    expect(assignmentStats(c, 'h2')).toMatchObject({ n: 0, mean: null });
    expect(() => assignmentStats(c, 'zzz')).toThrow(/not found/);
    const o = classOverview(c);
    expect(o).toMatchObject({ count: 3, graded: 2 });
    expect(o.dist.A + o.dist.B + o.dist.C + o.dist.D + o.dist.F).toBe(2);
    expect(missingWork(c, ben, '2020-12-31').map((a) => a.id)).toEqual(['h2']);
    applyCurve(c, 'h1', (v) => v + 1);
    expect(c.scores.h1[ann]).toBe(9);
    expect(c.scores.h1[ben]).toBe(11); // extra credit is allowed up to 150%
    applyCurve(c, 'h1', (v) => v * 10);
    expect(c.scores.h1[ben]).toBe(15);
  });
  it('exports CSV', () => {
    const { c } = demo(); c.students[0].name = 'Lee, Ann';
    const csv = gradebookCsv(c).split('\n');
    expect(csv[0]).toBe('Name,ID,HW 1 (/10),HW 2 (/20),Test 1 (/50),Overall %,Grade');
    expect(csv[1]).toBe('Ben Carter,102,10,,excused,100.0,A');
    expect(csv[3]).toBe('"Lee, Ann",101,8,15,40,79.0,C');
    expect(rosterCsv(c).split('\n')[1]).toBe('Ben Carter,102');
  });
});
describe('attendance', () => {
  it('lists school days and summarises', () => {
    const d = schoolDays(2026, 1);
    expect(d).toHaveLength(20);
    expect(d[0]).toBe('2026-02-02');
    expect(schoolDays(2026, 2)).toHaveLength(22);
    const { c, ann, ben } = demo();
    c.attendance[d[0]] = { [ann]: 'P', [ben]: 'A' }; c.attendance[d[1]] = { [ann]: 'L', [ben]: 'E' }; c.attendance[d[2]] = { [ann]: 'A' };
    expect(attendanceSummary(c, ann, d)).toMatchObject({ P: 1, L: 1, A: 1, rate: (2 / 3) * 100 });
    expect(attendanceSummary(c, ben, d)).toMatchObject({ A: 1, E: 1, rate: 0 });
    expect(attendanceSummary(c, c.students[2].id, d).rate).toBeNull();
    expect(dayRate(c, d[0])).toBe(50);
    expect(dayRate(c, d[1])).toBe(100);
    expect(dayRate(c, d[10])).toBeNull();
    expect(['P', 'A', 'L', 'E', undefined].map((m) => nextMark(m as 'P'))).toEqual(['A', 'L', 'E', undefined, 'P']);
    markAll(c, d[5], 'P'); expect(Object.keys(c.attendance[d[5]])).toHaveLength(3);
    markAll(c, d[5], undefined); expect(c.attendance[d[5]]).toBeUndefined();
    expect(attendanceCsv(c, d.slice(0, 3)).split('\n')[1]).toBe('Ann Lee,P,L,A,1,1,1,0,66.7');
  });
});
describe('store, quizzes and reports', () => {
  it('survives bad or old saves', () => {
    expect(loadStore(null).classes).toHaveLength(1);
    expect(loadStore('not json').classes).toHaveLength(1);
    expect(loadStore('{"v":1,"active":"x","classes":[]}').classes).toHaveLength(1);
    const s = newStore(); s.classes[0].name = 'Saved';
    const back = loadStore(JSON.stringify(s));
    expect(back.classes[0].name).toBe('Saved');
    expect(loadStore(JSON.stringify({ v: 1, active: 'nope', classes: [{ id: 'a', name: 'Old', students: [] }] })).active).toBe('a');
    expect(loadStore(JSON.stringify({ v: 1, active: 'a', classes: [{ id: 'a', name: 'Old' }] })).classes[0].scale.length).toBeGreaterThan(1);
    expect(new Set(Array.from({ length: 50 }, uid)).size).toBe(50);
  });
  it('round-trips quiz text', () => {
    const t = 'MC: Q1 | right | wrong1 | wrong2\nTF: Q2 | false\nSA: Q3 | answer';
    expect(quizToText(parseQuiz(t))).toBe(t);
  });
  it('writes a report for each student with their numbers', () => {
    const { c, ann, ben } = demo(), dates = schoolDays(2026, 1); c.attendance[dates[0]] = { [ann]: 'P' };
    const pages = reportPages(c, [ann, ben], { paper: 'a4', school: 'Oak School', teacher: 'Ms Rivera', comment: 'Great progress this term.', showAssignments: true, showAttendance: true, showMissing: true, color: '#2563eb', dates });
    expect(pages).toHaveLength(2);
    const text = (i: number) => pages[i].prims.filter((p) => p.t === 'text').map((p) => (p as { s: string }).s);
    expect(text(0)).toContain('Ann Lee');
    expect(text(0)).toContain('79.0%');
    expect(text(0)).toContain('Grade C');
    expect(text(0)).toContain('Great progress this term.');
    expect(text(0)).toContain('15/20');
    expect(text(1)).toContain('missing');
    expect(text(1).some((s) => s.startsWith('• HW 2'))).toBe(true);
    expect(text(1)).toContain('excused');
    expect(() => reportPages(c, [], { paper: 'a4', school: '', teacher: '', comment: '', showAssignments: true, showAttendance: true, showMissing: true, color: '#000', dates })).toThrow(/at least one student/);
    pages.forEach((p) => p.prims.forEach((x) => { if (x.t === 'text') { expect(x.y).toBeLessThan(297); expect(x.x).toBeLessThan(210); } }));
    const big = newClass('Big'); addStudents(big, [{ name: 'Zed', sid: '' }]); big.assignments = Array.from({ length: 70 }, (_, i) => ({ id: `a${i}`, name: `Task ${i}`, cat: big.categories[0].id, max: 10, date: '2020-01-01' }));
    expect(reportPages(big, [big.students[0].id], { paper: 'a4', school: 'S', teacher: '', comment: '', showAssignments: true, showAttendance: false, showMissing: false, color: '#000', dates: [] }).length).toBeGreaterThan(1);
  });
});

import { addLog, addPlan, arrangeSeating, daysSince, logCsv, logFor, makeGroups, pickStudent, plansFor, resizeSeating, seatingPages, seatingSize, shiftDate, sortedTasks, swapDesks, weekOf } from '../lib/toolkit/teacher-core';
describe('seating, groups and the picker', () => {
  const big = () => { const c = newClass('Seats'); addStudents(c, Array.from({ length: 12 }, (_, i) => ({ name: `Student ${String(i + 1).padStart(2, '0')}`, sid: '' }))); c.seating = { rows: 3, cols: 4, desks: [] }; return c; };
  it('seats every student once and keeps pairs apart where it can', () => {
    const c = big(), a = c.students[0].id, b = c.students[1].id, r = arrangeSeating(c, 3, [[a, b]]);
    expect(r.unseated).toEqual([]);
    expect(c.seating.desks).toHaveLength(12);
    expect(c.seating.desks.filter(Boolean).sort()).toEqual(c.students.map((s) => s.id).sort());
    const i = c.seating.desks.indexOf(a), j = c.seating.desks.indexOf(b);
    expect(Math.abs(Math.floor(i / 4) - Math.floor(j / 4)) > 1 || Math.abs((i % 4) - (j % 4)) > 1).toBe(true);
    const copy = big(); arrangeSeating(copy, 3, []); const copy2 = big(); arrangeSeating(copy2, 3, []);
    expect(copy.seating.desks.map((d) => copy.students.findIndex((s) => s.id === d))).toEqual(copy2.seating.desks.map((d) => copy2.students.findIndex((s) => s.id === d)));
    c.seating.rows = 2; c.seating.cols = 3; expect(arrangeSeating(c, 1).unseated).toHaveLength(6);
    expect(() => seatingSize(0, 5)).toThrow(/up to 120/);
  });
  it('resizes without losing anyone and swaps desks', () => {
    const c = big(); arrangeSeating(c, 5);
    resizeSeating(c, 2, 4);
    expect(c.seating.desks).toHaveLength(8);
    expect(c.seating.desks.filter(Boolean)).toHaveLength(8);
    resizeSeating(c, 4, 4);
    expect(c.seating.desks.filter(Boolean).length).toBe(8);
    const [x, y] = [c.seating.desks[0], c.seating.desks[1]]; swapDesks(c, 0, 1);
    expect([c.seating.desks[0], c.seating.desks[1]]).toEqual([y, x]);
    swapDesks(c, 0, 99); expect(c.seating.desks).toHaveLength(16);
    expect(seatingPages(c, 'a4', 'Seating')[0].prims.filter((p) => p.t === 'text' && /^Student/.test(p.s))).toHaveLength(8);
  });
  it('groups are complete, and balanced groups mix ability', () => {
    const c = big(); c.assignments = [{ id: 'a', name: 'T', cat: c.categories[0].id, max: 100, date: '2020-01-01' }];
    c.students.forEach((s, i) => setScore(c, 'a', s.id, 100 - i * 8));
    for (const mode of ['random', 'balanced', 'size'] as const) { const g = makeGroups(c, mode === 'size' ? 3 : 4, mode, 2); expect(g.flat().map((s) => s.id).sort()).toEqual(c.students.map((s) => s.id).sort()); }
    const g = makeGroups(c, 4, 'balanced', 1), avg = g.map((grp) => grp.reduce((a, s) => a + (studentGrade(c, s.id).pct ?? 0), 0) / grp.length);
    expect(Math.max(...avg) - Math.min(...avg)).toBeLessThan(6);
    expect(g.every((grp) => grp.length === 3)).toBe(true);
    expect(makeGroups(c, 3, 'size', 1).map((x) => x.length)).toEqual([3, 3, 3, 3]);
    expect(() => makeGroups(newClass('Empty'), 2, 'random', 1)).toThrow(/Add students/);
  });
  it('the picker visits everyone before repeating', () => {
    const c = big(); let used: string[] = []; const seen = new Set<string>();
    for (let i = 0; i < 12; i++) { const r = pickStudent(c, used, i * 7919 + 13)!; expect(seen.has(r.pick.id)).toBe(false); seen.add(r.pick.id); used = r.used; }
    const again = pickStudent(c, used, 5)!; expect(again.used).toHaveLength(1);
    expect(pickStudent(newClass('x'), [], 1)).toBeNull();
  });
});
describe('planner, tasks and student log', () => {
  it('works in weeks', () => {
    expect(weekOf('2026-03-04')).toEqual(['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08']);
    expect(weekOf('2026-03-08')[0]).toBe('2026-03-02');
    expect(shiftDate('2026-03-01', 7)).toBe('2026-03-08');
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    const c = newClass('P'); addPlan(c, '2026-03-04', 'Fractions', 'Intro'); addPlan(c, '2026-03-04', 'Review');
    expect(plansFor(c, '2026-03-04')).toHaveLength(2);
    expect(plansFor(c, '2026-03-05')).toHaveLength(0);
    expect(() => addPlan(c, '2026-03-04', ' ')).toThrow(/title/);
    expect(() => addPlan(c, '', 'x')).toThrow(/date/);
  });
  it('orders tasks and flags what is late', () => {
    const c = newClass('T'); c.tasks = [{ id: '1', text: 'Mark', due: '2026-03-10', done: false }, { id: '2', text: 'Done', due: '2026-03-01', done: true }, { id: '3', text: 'Late', due: '2026-03-01', done: false }, { id: '4', text: 'No date', due: '', done: false }, { id: '5', text: 'Tomorrow', due: '2026-03-05', done: false }];
    const t = sortedTasks(c, '2026-03-04');
    expect(t.map((x) => x.id)).toEqual(['3', '5', '1', '4', '2']);
    expect(t[0].overdue).toBe(true); expect(t[1].soon).toBe(true); expect(t[2].soon).toBe(false); expect(t[4].overdue).toBe(false);
  });
  it('logs notes per student, exports and cleans up on removal', () => {
    const c = newClass('L'); addStudents(c, [{ name: 'Ann', sid: '' }, { name: 'Ben', sid: '' }]); const [a, b] = c.students.map((s) => s.id);
    addLog(c, a, 'praise', 'Helped a classmate', '2026-03-02'); addLog(c, a, 'concern', 'Late, third time', '2026-03-04'); addLog(c, b, 'note', 'Wears glasses, front row', '2026-03-03');
    expect(logFor(c, a).map((l) => l.kind)).toEqual(['concern', 'praise']);
    expect(logCsv(c).split('\n')[1]).toBe('2026-03-04,Ann,concern,"Late, third time"');
    expect(() => addLog(c, 'nobody', 'note', 'x')).toThrow(/Choose a student/);
    expect(() => addLog(c, a, 'note', ' ')).toThrow(/Write a note/);
    removeStudent(c, a); expect(c.log).toHaveLength(1);
    expect(daysSince('2026-03-01', '2026-03-31')).toBe(30);
    expect(daysSince('')).toBeNull();
  });
});
