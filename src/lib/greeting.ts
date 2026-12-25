/**
 * The Home greeting, from the phone's own clock and time zone.
 * Date#getHours reads the device's local time; tz is only for tests.
 * Morning 5:00–11:59, afternoon 12:00–16:59, evening 17:00–4:59.
 */
export function greetingFor(now: Date = new Date(), tz?: string): string {
  const h = tz
    ? Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(now))
    : now.getHours();
  return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening';
}
