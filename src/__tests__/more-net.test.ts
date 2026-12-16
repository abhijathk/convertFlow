import { describe, expect, it } from 'vitest';
import { buildDmarc, buildSpf, dataInTime, duration, lookupPort, macFormats, parseMac, portRange, transferTime } from '../lib/toolkit/more-net';

describe('transfer time', () => {
  it('matches hand calculations', () => {
    expect(transferTime(1, 'GB', 100, 'Mbit/s', 100).seconds).toBeCloseTo(80, 10);
    expect(transferTime(1, 'GiB', 1, 'Gbit/s', 100).seconds).toBeCloseTo(8.589934592, 9);
    expect(transferTime(700, 'MB', 8, 'MB/s', 100).seconds).toBeCloseTo(87.5, 10);
    expect(transferTime(1, 'GB', 100, 'Mbit/s', 80).seconds).toBeCloseTo(100, 10);
    expect(() => transferTime(0, 'GB', 1, 'Mbit/s', 100)).toThrow(/greater than zero/);
    expect(() => transferTime(1, 'GB', 1, 'Mbit/s', 0)).toThrow(/1 and 100/);
  });
  it('formats durations and inverts', () => {
    expect(duration(0.25)).toBe('250 ms');
    expect(duration(59.6)).toBe('1 min 0 s');
    expect(duration(3725)).toBe('1 h 2 min 5 s');
    expect(duration(90061)).toBe('1 d 1 h 1 min 1 s');
    expect(dataInTime(80, 100, 'Mbit/s', 100).text).toBe('1.00 GB');
  });
});
describe('ports', () => {
  it('looks up by number and name', () => {
    expect(lookupPort('443')[0][2]).toContain('HTTPS');
    expect(lookupPort('postgres')[0][0]).toBe(5432);
    expect(lookupPort('9999')).toEqual([]);
    expect(portRange(80)).toContain('well-known');
    expect(portRange(5432)).toContain('registered');
    expect(portRange(50000)).toContain('dynamic');
    expect(() => lookupPort('70000')).toThrow(/0 to 65535/);
    expect(() => lookupPort(' ')).toThrow(/Enter a port/);
  });
});
describe('MAC addresses', () => {
  it('converts formats and flags bits', () => {
    const m = macFormats('00-1a-2b-3c-4d-5e');
    expect(m).toMatchObject({ colon: '00:1A:2B:3C:4D:5E', cisco: '001a.2b3c.4d5e', bare: '001A2B3C4D5E', oui: '00:1A:2B', multicast: false, local: false });
    expect(m.eui64).toBe('021A:2BFF:FE3C:4D5E');
    expect(m.linkLocal).toBe('fe80::21a:2bff:fe3c:4d5e');
    expect(macFormats('01:00:5e:00:00:fb').multicast).toBe(true);
    expect(macFormats('02:00:00:00:00:01').local).toBe(true);
    expect(parseMac('001a.2b3c.4d5e')).toEqual([0, 26, 43, 60, 77, 94]);
    expect(() => parseMac('00:1A:2B')).toThrow(/not a MAC/);
  });
});
describe('email DNS records', () => {
  it('builds SPF', () => {
    const r = buildSpf({ ip4: ['203.0.113.0/24'], ip6: [], mx: true, a: false, includes: ['_spf.google.com'], all: '~all' });
    expect(r.record).toBe('v=spf1 mx ip4:203.0.113.0/24 include:_spf.google.com ~all');
    expect(r.lookups).toBe(2);
    expect(buildSpf({ ip4: [], ip6: [], mx: false, a: false, includes: [], all: '+all' }).warnings[0]).toContain('anyone');
    expect(buildSpf({ ip4: [], ip6: [], mx: true, a: true, includes: Array.from({ length: 9 }, (_, i) => `s${i}.example.com`), all: '-all' }).warnings[0]).toContain('11 DNS lookups');
    expect(() => buildSpf({ ip4: ['300.1.1.1'], ip6: [], mx: false, a: false, includes: [], all: '-all' })).toThrow(/not an IPv4/);
    expect(() => buildSpf({ ip4: [], ip6: ['1.2.3.4'], mx: false, a: false, includes: [], all: '-all' })).toThrow(/not an IPv6/);
    expect(() => buildSpf({ ip4: [], ip6: [], mx: false, a: false, includes: ['nope'], all: '-all' })).toThrow(/not a domain/);
  });
  it('builds DMARC', () => {
    const r = buildDmarc({ policy: 'quarantine', pct: 50, rua: 'dmarc@example.com', ruf: '', adkim: 's', aspf: 'r' });
    expect(r.record).toBe('v=DMARC1; p=quarantine; pct=50; rua=mailto:dmarc@example.com; adkim=s');
    expect(buildDmarc({ policy: 'none', pct: 100, rua: '', ruf: '', adkim: 'r', aspf: 'r' }).warnings).toHaveLength(2);
    expect(() => buildDmarc({ policy: 'none', pct: 101, rua: '', ruf: '', adkim: 'r', aspf: 'r' })).toThrow(/0 to 100/);
    expect(() => buildDmarc({ policy: 'none', pct: 1, rua: 'bad', ruf: '', adkim: 'r', aspf: 'r' })).toThrow(/not an email/);
  });
});
