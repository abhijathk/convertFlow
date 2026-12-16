// Network helpers: transfer-time maths, well-known ports, MAC address formats and email DNS records (SPF, DMARC).
import { ToolError } from './define';

const RATE: Record<string, number> = { 'bit/s': 1, 'kbit/s': 1e3, 'Mbit/s': 1e6, 'Gbit/s': 1e9, 'B/s': 8, 'KB/s': 8e3, 'MB/s': 8e6, 'GB/s': 8e9 };
const SIZE: Record<string, number> = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };
export const RATE_UNITS = Object.keys(RATE), SIZE_UNITS = Object.keys(SIZE);
export function duration(sec: number): string {
  if (!Number.isFinite(sec)) throw new ToolError('The result is too large to show.');
  if (sec < 1) return `${+(sec * 1000).toPrecision(3)} ms`;
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
  if (s === 60) return duration(sec + 1 - (sec % 1));
  return [d && `${d} d`, (d || h) && `${h} h`, (d || h || m) && `${m} min`, `${s} s`].filter(Boolean).join(' ');
}
/** Time to move `size` over a link of `rate`; `efficiency` (1–100) accounts for protocol overhead. */
export function transferTime(size: number, sizeUnit: string, rate: number, rateUnit: string, efficiency: number) {
  if (!(size > 0) || !(rate > 0)) throw new ToolError('Size and speed must be greater than zero.');
  if (!(efficiency > 0 && efficiency <= 100)) throw new ToolError('Efficiency must be between 1 and 100%.');
  if (!(sizeUnit in SIZE) || !(rateUnit in RATE)) throw new ToolError('Unknown unit.');
  const bits = size * SIZE[sizeUnit] * 8, bps = rate * RATE[rateUnit] * (efficiency / 100);
  return { seconds: bits / bps, bits, effectiveMbit: bps / 1e6 };
}
/** How much can be moved in `seconds` at a given rate. */
export function dataInTime(seconds: number, rate: number, rateUnit: string, efficiency: number) {
  if (!(seconds > 0) || !(rate > 0)) throw new ToolError('Time and speed must be greater than zero.');
  const bytes = (seconds * rate * RATE[rateUnit] * (efficiency / 100)) / 8;
  return { bytes, text: bytes >= 1e12 ? `${(bytes / 1e12).toFixed(2)} TB` : bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : bytes >= 1e6 ? `${(bytes / 1e6).toFixed(2)} MB` : `${(bytes / 1e3).toFixed(2)} KB` };
}

export const PORTS: [number, string, string][] = [[20, 'TCP', 'FTP data'], [21, 'TCP', 'FTP control'], [22, 'TCP', 'SSH, SFTP'], [23, 'TCP', 'Telnet (unencrypted)'], [25, 'TCP', 'SMTP (mail relay)'], [53, 'TCP/UDP', 'DNS'], [67, 'UDP', 'DHCP server'], [68, 'UDP', 'DHCP client'], [69, 'UDP', 'TFTP'], [80, 'TCP', 'HTTP'], [88, 'TCP/UDP', 'Kerberos'], [110, 'TCP', 'POP3'], [119, 'TCP', 'NNTP'], [123, 'UDP', 'NTP (time)'], [135, 'TCP', 'Microsoft RPC'], [137, 'UDP', 'NetBIOS name'], [139, 'TCP', 'NetBIOS session'], [143, 'TCP', 'IMAP'], [161, 'UDP', 'SNMP'], [162, 'UDP', 'SNMP trap'], [389, 'TCP/UDP', 'LDAP'], [443, 'TCP/UDP', 'HTTPS (and HTTP/3 over UDP)'], [445, 'TCP', 'SMB file sharing'], [465, 'TCP', 'SMTPS (mail submission over TLS)'], [514, 'UDP', 'Syslog'], [587, 'TCP', 'SMTP submission (STARTTLS)'], [636, 'TCP', 'LDAPS'], [853, 'TCP', 'DNS over TLS'], [873, 'TCP', 'rsync'], [993, 'TCP', 'IMAPS'], [995, 'TCP', 'POP3S'], [1080, 'TCP', 'SOCKS proxy'], [1194, 'UDP', 'OpenVPN'], [1433, 'TCP', 'Microsoft SQL Server'], [1521, 'TCP', 'Oracle database'], [1723, 'TCP', 'PPTP VPN'], [1883, 'TCP', 'MQTT'], [2049, 'TCP/UDP', 'NFS'], [2181, 'TCP', 'ZooKeeper'], [2375, 'TCP', 'Docker daemon (unencrypted)'], [2376, 'TCP', 'Docker daemon (TLS)'], [3000, 'TCP', 'Common dev server (Node, Grafana)'], [3306, 'TCP', 'MySQL / MariaDB'], [3389, 'TCP', 'Remote Desktop (RDP)'], [4369, 'TCP', 'Erlang port mapper'], [5000, 'TCP', 'Common dev server (Flask, Docker registry)'], [5060, 'TCP/UDP', 'SIP'], [5222, 'TCP', 'XMPP client'], [5432, 'TCP', 'PostgreSQL'], [5601, 'TCP', 'Kibana'], [5672, 'TCP', 'RabbitMQ (AMQP)'], [5900, 'TCP', 'VNC'], [6379, 'TCP', 'Redis'], [6443, 'TCP', 'Kubernetes API server'], [8000, 'TCP', 'Common dev server (Django)'], [8080, 'TCP', 'HTTP alternate / proxy'], [8443, 'TCP', 'HTTPS alternate'], [8883, 'TCP', 'MQTT over TLS'], [9000, 'TCP', 'Common (SonarQube, PHP-FPM, MinIO)'], [9042, 'TCP', 'Cassandra'], [9090, 'TCP', 'Prometheus'], [9092, 'TCP', 'Kafka'], [9200, 'TCP', 'Elasticsearch'], [11211, 'TCP/UDP', 'Memcached'], [25565, 'TCP', 'Minecraft'], [27017, 'TCP', 'MongoDB']];
export function lookupPort(q: string): [number, string, string][] {
  const t = q.trim().toLowerCase();
  if (!t) throw new ToolError('Enter a port number (like 443) or a service name (like postgres).');
  if (/^\d+$/.test(t)) {
    const n = Number(t);
    if (n < 0 || n > 65535) throw new ToolError('Ports run from 0 to 65535.');
    return PORTS.filter((p) => p[0] === n);
  }
  return PORTS.filter((p) => p[2].toLowerCase().includes(t) || p[1].toLowerCase() === t);
}
export const portRange = (n: number) => (n < 1024 ? 'well-known (system) port, 0–1023' : n < 49152 ? 'registered port, 1024–49151' : 'dynamic / private port, 49152–65535');

export function parseMac(s: string): number[] {
  const hex = s.trim().replace(/[\s:.-]/g, '');
  if (!/^[0-9a-fA-F]{12}$/.test(hex)) throw new ToolError(`“${s.trim()}” is not a MAC address. It has 12 hex digits, like 00:1A:2B:3C:4D:5E.`);
  return Array.from({ length: 6 }, (_, i) => parseInt(hex.slice(2 * i, 2 * i + 2), 16));
}
export function macFormats(s: string) {
  const b = parseMac(s), h = b.map((x) => x.toString(16).padStart(2, '0')), up = (a: string) => a.toUpperCase();
  const flat = h.join('');
  return {
    colon: up(h.join(':')), dash: up(h.join('-')), cisco: `${flat.slice(0, 4)}.${flat.slice(4, 8)}.${flat.slice(8)}`, bare: up(flat), lower: h.join(':'),
    oui: up(h.slice(0, 3).join(':')), multicast: !!(b[0] & 1), local: !!(b[0] & 2),
    eui64: up([...h.slice(0, 3).map((x, i) => (i === 0 ? (b[0] ^ 2).toString(16).padStart(2, '0') : x)), 'ff', 'fe', ...h.slice(3)].join('').replace(/(....)(?=.)/g, '$1:')),
    linkLocal: 'fe80::' + [...h.slice(0, 3).map((x, i) => (i === 0 ? (b[0] ^ 2).toString(16).padStart(2, '0') : x)), 'ff', 'fe', ...h.slice(3)].join('').replace(/(....)(?=.)/g, '$1:').replace(/(^|:)0+(?=[0-9a-f])/g, '$1'),
  };
}

export interface SpfInput { ip4: string[]; ip6: string[]; mx: boolean; a: boolean; includes: string[]; all: '-all' | '~all' | '?all' | '+all' }
export function buildSpf(i: SpfInput): { record: string; lookups: number; warnings: string[] } {
  for (const ip of i.ip4) if (!/^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/.test(ip) || ip.split('/')[0].split('.').some((x) => +x > 255) || (ip.includes('/') && +ip.split('/')[1] > 32)) throw new ToolError(`“${ip}” is not an IPv4 address or range.`);
  for (const ip of i.ip6) if (!/^[0-9a-fA-F:]+(\/\d{1,3})?$/.test(ip) || !ip.includes(':')) throw new ToolError(`“${ip}” is not an IPv6 address or range.`);
  for (const d of i.includes) if (!/^([a-z0-9_-]+\.)+[a-z]{2,}$/i.test(d)) throw new ToolError(`“${d}” is not a domain name.`);
  const parts = ['v=spf1', ...(i.mx ? ['mx'] : []), ...(i.a ? ['a'] : []), ...i.ip4.map((x) => `ip4:${x}`), ...i.ip6.map((x) => `ip6:${x}`), ...i.includes.map((d) => `include:${d}`), i.all];
  const lookups = (i.mx ? 1 : 0) + (i.a ? 1 : 0) + i.includes.length, record = parts.join(' '), warnings: string[] = [];
  if (lookups > 10) warnings.push(`This needs ${lookups} DNS lookups; SPF allows at most 10, so receivers will reject it.`);
  if (i.all === '+all') warnings.push('“+all” lets anyone send as your domain. Use “-all” or “~all”.');
  if (record.length > 255) warnings.push('The record is longer than 255 characters; split it into several quoted strings in your DNS panel.');
  return { record, lookups, warnings };
}
export interface DmarcInput { policy: 'none' | 'quarantine' | 'reject'; sub?: 'none' | 'quarantine' | 'reject'; pct: number; rua: string; ruf: string; adkim: 'r' | 's'; aspf: 'r' | 's' }
export function buildDmarc(i: DmarcInput): { record: string; warnings: string[] } {
  if (!(Number.isInteger(i.pct) && i.pct >= 0 && i.pct <= 100)) throw new ToolError('Percentage must be a whole number from 0 to 100.');
  const mails = (s: string, what: string) => s.split(/[,\s]+/).filter(Boolean).map((m) => { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) throw new ToolError(`“${m}” is not an email address (${what}).`); return `mailto:${m}`; });
  const rua = mails(i.rua, 'aggregate reports'), ruf = mails(i.ruf, 'forensic reports');
  const parts = ['v=DMARC1', `p=${i.policy}`, ...(i.sub ? [`sp=${i.sub}`] : []), ...(i.pct !== 100 ? [`pct=${i.pct}`] : []), ...(rua.length ? [`rua=${rua.join(',')}`] : []), ...(ruf.length ? [`ruf=${ruf.join(',')}`] : []), ...(i.adkim === 's' ? ['adkim=s'] : []), ...(i.aspf === 's' ? ['aspf=s'] : [])];
  const warnings: string[] = [];
  if (!rua.length) warnings.push('No report address: add one (rua) to see who is sending as your domain.');
  if (i.policy === 'none') warnings.push('p=none only monitors. Move to quarantine and then reject once your reports look clean.');
  return { record: parts.join('; '), warnings };
}
