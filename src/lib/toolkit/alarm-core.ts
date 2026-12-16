// Alarm clock scheduling: repeat days, next ring time, firing rules and snooze. Pure; the view only keeps time and plays sound.
import { ToolError } from './define';

export interface Alarm { id: string; label: string; time: string; days: number[]; on: boolean; snoozeMin: number; sound: 'beep' | 'chime' | 'siren'; firedKey?: string }
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function parseTime(s: string): { h: number; m: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m || +m[1] > 23 || +m[2] > 59) throw new ToolError('Enter the time as HH:MM, for example 06:45.');
  return { h: +m[1], m: +m[2] };
}
export const newAlarm = (id: string, time = '07:00'): Alarm => ({ id, label: '', time, days: [], on: true, snoozeMin: 9, sound: 'beep' });
const at = (d: Date, h: number, m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0);
/** The next moment this alarm will ring after `now` (null if it is off). With no repeat days it rings once, today or tomorrow. */
export function nextRing(a: Alarm, now: Date): Date | null {
  if (!a.on) return null;
  const { h, m } = parseTime(a.time);
  for (let i = 0; i < 8; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), t = at(day, h, m);
    if (t.getTime() <= now.getTime()) continue;
    if (!a.days.length || a.days.includes(day.getDay())) return t;
  }
  return null;
}
export const minuteKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${d.getMinutes()}`;
/** True once per matching minute. The caller stores `minuteKey(now)` in firedKey so a ring is never repeated. */
export function shouldRing(a: Alarm, now: Date): boolean {
  if (!a.on) return false;
  const { h, m } = parseTime(a.time);
  if (now.getHours() !== h || now.getMinutes() !== m) return false;
  if (a.days.length && !a.days.includes(now.getDay())) return false;
  return a.firedKey !== minuteKey(now);
}
export function snoozeUntil(now: Date, minutes: number): Date { if (!(minutes >= 1 && minutes <= 60)) throw new ToolError('Snooze for 1–60 minutes.'); return new Date(Math.ceil(now.getTime() / 60000) * 60000 + (minutes - 1) * 60000 + (now.getTime() % 60000 === 0 ? 60000 : 0)); }
export function untilText(to: Date | null, now: Date): string {
  if (!to) return 'off';
  const mins = Math.ceil((to.getTime() - now.getTime()) / 60000), d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  if (mins <= 1) return 'in under a minute';
  return 'in ' + [d && `${d} day${d > 1 ? 's' : ''}`, h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}
export function daysText(days: number[]): string {
  if (!days.length) return 'Once';
  const s = [...days].sort((a, b) => a - b).join();
  return s === '0,1,2,3,4,5,6' ? 'Every day' : s === '1,2,3,4,5' ? 'Weekdays' : s === '0,6' ? 'Weekends' : [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join(', ');
}
export const fmt12 = (t: string) => { const { h, m } = parseTime(t); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
