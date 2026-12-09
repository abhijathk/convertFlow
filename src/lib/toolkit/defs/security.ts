import { consumer as c, dev, sel, num, txt, chk, fmt, ToolError, readBytes } from '../define';
import type { ToolDef, ToolOutput } from '../types';
import { randInt, randBytes, bytesToHex, digest, hmac, totp, base32Encode, pem, sshPublicKey, deriveAesKey, toB64 } from '../crypto-core';
import { combine, member } from '../combine';

const S = 'security' as const;
const NONE = { input: 'none' } as const;
const utf8 = (s: string) => new TextEncoder().encode(s);

const LOWER = 'abcdefghijklmnopqrstuvwxyz', UPPER = LOWER.toUpperCase(), DIGITS = '0123456789', SYMS = '!@#$%^&*()-_=+[]{};:,.?/', AMBIG = /[Il1O0o]/g;
const entropy = (pool: number, len: number) => Math.log2(pool) * len;
const rating = (bits: number) => (bits < 40 ? 'Weak' : bits < 60 ? 'Fair' : bits < 80 ? 'Strong' : 'Very strong');

export function makePassword(o: { len: number; lower: boolean; upper: boolean; digits: boolean; syms: boolean; ambiguous: boolean }): { pw: string; pool: number } {
  const sets = [o.lower && LOWER, o.upper && UPPER, o.digits && DIGITS, o.syms && SYMS].filter(Boolean) as string[];
  if (!sets.length) throw new ToolError('Select at least one character type.');
  const clean = (s: string) => (o.ambiguous ? s : s.replace(AMBIG, ''));
  const use = sets.map(clean), all = use.join('');
  if (o.len < use.length) throw new ToolError(`Length must be at least ${use.length} to include every type.`);
  const chars = use.map(s => s[randInt(s.length)]);
  while (chars.length < o.len) chars.push(all[randInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return { pw: chars.join(''), pool: all.length };
}

const passwordGen = c(S, {
  id: 'password-generator', name: 'Password Generator', icon: 'key', ...NONE, live: true,
  description: 'Strong random passwords from your browser’s secure random source. Never sent anywhere.',
  options: [num('len', 'Length', 20, 4, 128), chk('lower', 'a–z', true), chk('upper', 'A–Z', true), chk('digits', '0–9', true), chk('syms', 'Symbols', true), chk('ambiguous', 'Allow look-alikes (I l 1 O 0)'), num('n', 'How many', 5, 1, 50)],
  run: (_s, o) => {
    const opt = { len: Number(o.len), lower: !!o.lower, upper: !!o.upper, digits: !!o.digits, syms: !!o.syms, ambiguous: !!o.ambiguous };
    const list = Array.from({ length: Number(o.n) }, () => makePassword(opt)); const bits = entropy(list[0].pool, opt.len);
    return { text: list.map(x => x.pw).join('\n'), stats: [['Strength', rating(bits)], ['Entropy', `${Math.round(bits)} bits`], ['Length', String(opt.len)]] };
  },
});

const WORDS = ('able acid aged also area army atom aunt away baby back ball band bank base bath bean bear beat beef bell belt bend bike bill bird bite blue boat body bold bolt bone book boot born boss bowl bulk burn bush busy cafe cage cake calm camp card care cart case cash cast cave cell chef chip city clay clip club coal coat code coin cold come cook cool cope copy cord core corn cost crab crew crop crow cube cure dark data dawn dear deck deep deer desk dial dice diet dirt dish dive dock dome door dove down drag draw drop drum duck dust duty each earn ease east easy edge epic even ever evil exam face fact fair fall farm fast fate fear feed feel fern file fill film find fine fire firm fish five flag flat flow foam fold folk food foot fork form fort four free frog fuel full fund gain game gate gear gift girl give glad glow glue goal goat gold golf good gown grab gray grid grin grip grow gulf hair half hall hand hard harm hawk head heal heat help herb hero hide high hill hint hold hole home hood hope horn host hour huge hunt hurt idea inch iron isle item jade jazz join joke jump june jury just keen keep kind king kiss kite knee knot know lace lake lamp land lane lark last late lazy lead leaf lean left lens life lift like lily line link lion list live load loaf loan lock loft logo long loop lord lost loud love luck lump lung made mail main make male mall many maple mark mask mast mate maze meal mean meat melt memo menu mesh mild mile milk mill mind mine mint miss mist moat mode mood moon more moss most moth move much mule myth nail name navy near neat neck need nest news nice nine node noon norm nose note noun oath odds okay once only open oval oven over pace pack page pail pair palm park part pass past path peak pear peel pine pink pipe plan play plot plum poem pole pond pony pool port pose post pour pray prey pull pump pure push quad quiz race rack rain rank rare rate read real reed rely rent rest rice rich ride ring rise risk road roar rock role roof room root rope rose ruby rule rush safe sage sail salt sand save seal seat seed seek self sell send shed ship shoe shop show sick side sign silk sing sink site size skin slab slim slip slow snow soap sock soft soil solo song soon sort soul soup span spin spot star stay stem step stop such suit sure swan swim tail take tale talk tall tank tape task team tear tell tent term test text thin tide tile till time tiny tire toad told toll tomb tone tool tour town trap tree trim trip true tube tune turn twin type unit upon urge used vain vase vast vest view vine void vote wage wait wake walk wall want warm wash wave weak wear week well west whom wide wife wild will wind wine wing wire wise wish wolf wood wool word work worm wrap yard yarn year yoga zero zinc zone zoom').split(' ');
const passphrase = c(S, {
  id: 'passphrase-generator', name: 'Passphrase Generator', icon: 'key', ...NONE, live: true,
  description: 'Memorable word-based passphrases, easy to type and still strong.',
  options: [num('words', 'Words', 5, 3, 12), txt('sep', 'Separator', '-'), chk('cap', 'Capitalise words'), chk('num', 'Add a number'), num('n', 'How many', 5, 1, 30)],
  run: (_s, o) => {
    const k = Number(o.words);
    const one = () => { const w = Array.from({ length: k }, () => { const x = WORDS[randInt(WORDS.length)]; return o.cap ? x[0].toUpperCase() + x.slice(1) : x; }); if (o.num) w[randInt(k)] += randInt(10); return w.join(String(o.sep)); };
    const bits = k * Math.log2(WORDS.length) + (o.num ? Math.log2(10 * k) : 0);
    return { text: Array.from({ length: Number(o.n) }, one).join('\n'), stats: [['Strength', rating(bits)], ['Entropy', `${Math.round(bits)} bits`], ['Word list', `${WORDS.length} words`]] };
  },
});
const pin = c(S, { id: 'pin-generator', name: 'PIN Generator', icon: 'key', ...NONE, live: true, description: 'Random numeric PINs, optionally avoiding easy patterns.', options: [num('len', 'Digits', 6, 3, 16), num('n', 'How many', 5, 1, 50), chk('avoid', 'Avoid repeats and straight runs (1111, 1234)', true)], run: (_s, o) => { const bad = (p: string) => /^(\d)\1+$/.test(p) || '01234567890'.includes(p) || '9876543210'.includes(p); return Array.from({ length: Number(o.n) }, () => { let p: string; do p = Array.from({ length: Number(o.len) }, () => randInt(10)).join(''); while (o.avoid && bad(p)); return p; }).join('\n'); } });
const secretGen = c(S, { id: 'token-generator', name: 'Random Token Generator', icon: 'key', ...NONE, live: true, description: 'Random API keys, tokens, secrets and hex or Base64 strings from your browser’s secure random source.', options: [sel('kind', 'Format', [['hex', 'Hex'], ['base64', 'Base64'], ['base64url', 'Base64URL'], ['alnum', 'Alphanumeric'], ['b32', 'Base32']]), num('bytes', 'Strength (bytes)', 32, 8, 128), txt('prefix', 'Prefix (e.g. sk_live_)'), num('n', 'How many', 3, 1, 20)], run: (_s, o) => Array.from({ length: Number(o.n) }, () => { const b = randBytes(Number(o.bytes)); const body = o.kind === 'hex' ? bytesToHex(b) : o.kind === 'b32' ? base32Encode(b) : o.kind === 'alnum' ? Array.from(b, x => (LOWER + UPPER + DIGITS)[x % 62]).join('') : o.kind === 'base64' ? toB64(b) : toB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return String(o.prefix) + body; }).join('\n') });

// ── TOTP ─────────────────────────────────────────────────────────────────
const totpGen = c(S, {
  id: 'totp-generator', name: 'TOTP Generator', icon: 'clock', live: true, description: 'Generate two-factor codes from a Base32 secret (RFC 6238). Everything stays in your browser.',
  inputLabel: 'Secret (Base32)', placeholder: 'e.g. JBSWY3DPEHPK3PXP', example: 'JBSWY3DPEHPK3PXP',
  options: [sel('algo', 'Algorithm', ['SHA-1', 'SHA-256', 'SHA-512']), sel('digits', 'Digits', ['6', '8', '7']), num('period', 'Period (s)', 30, 15, 120), chk('refresh', 'Keep refreshing', true)],
  run: async (s, o) => { const period = Number(o.period); const code = await totp(s, { algo: String(o.algo), digits: Number(o.digits), period }); const left = period - (Math.floor(Date.now() / 1000) % period); const next = await totp(s, { algo: String(o.algo), digits: Number(o.digits), period, time: Date.now() + period * 1000 }); return { text: code, stats: [['Code', code], ['Expires in', `${left}s`], ['Next', next]] }; },
});
const newTotpSecret = c(S, { id: 'totp-secret', name: 'TOTP Secret Generator', icon: 'key', ...NONE, live: true, description: 'Create a new Base32 secret and an otpauth:// link for an authenticator app.', options: [txt('issuer', 'Issuer', 'Example'), txt('account', 'Account', 'me@example.com'), num('bytes', 'Secret bytes', 20, 10, 64)], run: (_s, o) => { const sec = base32Encode(randBytes(Number(o.bytes))); return { text: `otpauth://totp/${encodeURIComponent(String(o.issuer))}:${encodeURIComponent(String(o.account))}?secret=${sec}&issuer=${encodeURIComponent(String(o.issuer))}`, stats: [['Secret', sec]] }; } });

// ── Hashing ──────────────────────────────────────────────────────────────
const ALGOS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512', 'CRC32'];
const hashGen = dev('developer', {
  id: 'hash-generator', name: 'Hash Generator', icon: 'hash', live: true, description: 'MD5, SHA-1, SHA-256, SHA-384, SHA-512, CRC32 and HMAC of any text.',
  example: 'hello world', options: [txt('hmacKey', 'HMAC key (optional)'), chk('upper', 'Uppercase hex')],
  run: async (s, o) => { const d = utf8(s), key = String(o.hmacKey); const rows: [string, string][] = []; for (const a of ALGOS) { let h = key && a !== 'MD5' && a !== 'CRC32' ? await hmac(a, utf8(key), d) : await digest(a, d); if (o.upper) h = h.toUpperCase(); rows.push([key && a !== 'MD5' && a !== 'CRC32' ? `HMAC-${a}` : a, h]); } return { text: rows.map(([k, v]) => `${k.padEnd(13)} ${v}`).join('\n'), stats: [['Input bytes', String(d.length)]] }; },
});
const fileTool = (id: string, name: string, icon: string, description: string, runFiles: NonNullable<ToolDef['runFiles']>, extra: Partial<ToolDef> = {}, cat: ToolDef['category'] = S): ToolDef =>
  c(cat, { id, name, icon, description, input: 'files', run: () => '', runFiles, ...extra });
const fileHash = fileTool('file-hash', 'File Hash', 'hash', 'Checksums for any file — compare against a published hash to verify a download.', async (files, o) => {
  const f = files[0], buf = await readBytes(f); const rows: string[] = []; let ok = '';
  const want = String(o.expect).trim().toLowerCase().replace(/\s/g, '');
  for (const a of ALGOS) { const h = await digest(a, buf); rows.push(`${a.padEnd(8)} ${h}`); if (want && h === want) ok = a; }
  return { text: rows.join('\n'), stats: [['File', f.name], ['Size', `${fmt(buf.length, 0)} bytes`], ...(want ? [['Matches', ok ? `✓ ${ok}` : '✗ none'] as [string, string]] : [])] };
}, { options: [txt('expect', 'Expected hash (optional, to verify)')] });

// ── Encrypt / decrypt files ──────────────────────────────────────────────
const MAGIC = utf8('JKENC1');
const encryptFile = fileTool('encrypt-file', 'Encrypt File', 'lock', 'Protect any file with a password (AES-256-GCM). The key never leaves your device.', async (files, o) => {
  if (String(o.password).length < 1) throw new ToolError('Enter a password.');
  const f = files[0], salt = randBytes(16), iv = randBytes(12);
  const nameBytes = utf8(f.name), head = new Uint8Array([nameBytes.length >> 8, nameBytes.length & 255, ...nameBytes]);
  const plain = new Uint8Array(head.length + f.size); plain.set(head); plain.set(await readBytes(f), head.length);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveAesKey(String(o.password), salt, ['encrypt']), plain));
  const out = new Uint8Array(MAGIC.length + 28 + ct.length); out.set(MAGIC); out.set(salt, MAGIC.length); out.set(iv, MAGIC.length + 16); out.set(ct, MAGIC.length + 28);
  return { text: 'Encrypted. Keep the password safe — there is no way to recover the file without it.', files: [{ name: f.name + '.jkenc', blob: new Blob([out]) }], stats: [['Original', `${f.size} bytes`], ['Encrypted', `${out.length} bytes`]] };
}, { options: [txt('password', 'Password')] });
const decryptFile = fileTool('decrypt-file', 'Decrypt File', 'lock', 'Decrypt a .jkenc file made by Encrypt File.', async (files, o) => {
  const b = await readBytes(files[0]), m = MAGIC.length;
  if (b.length < m + 29 || [...MAGIC].some((x, i) => b[i] !== x)) throw new ToolError('This is not a file made by Encrypt File.');
  try {
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(m + 16, m + 28) }, await deriveAesKey(String(o.password), b.slice(m, m + 16), ['decrypt']), b.slice(m + 28)));
    const n = (pt[0] << 8) | pt[1], name = new TextDecoder().decode(pt.slice(2, 2 + n)) || 'decrypted';
    return { text: 'Decrypted.', files: [{ name, blob: new Blob([pt.slice(2 + n)]) }] };
  } catch { throw new ToolError('Wrong password, or the file is damaged.'); }
}, { accept: '.jkenc', options: [txt('password', 'Password')] });

// ── Key pairs ────────────────────────────────────────────────────────────
type Algo = 'rsa-2048' | 'rsa-3072' | 'rsa-4096' | 'ec-p256' | 'ec-p384' | 'ed25519';
async function genKeys(algo: Algo, comment: string): Promise<ToolOutput> {
  let kp: CryptoKeyPair;
  try {
    kp = algo.startsWith('rsa') ? await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: Number(algo.slice(4)), publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
      : algo === 'ed25519' ? ((await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair)
      : await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: algo === 'ec-p256' ? 'P-256' : 'P-384' }, true, ['sign', 'verify']);
  } catch { throw new ToolError(`${algo} is not supported by this browser.`); }
  const priv = pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', kp.privateKey)), pub = pem('PUBLIC KEY', await crypto.subtle.exportKey('spki', kp.publicKey));
  let ssh = ''; try { ssh = await sshPublicKey(kp.publicKey, comment); } catch { /* EC keys have no ssh export here */ }
  return { text: `${priv}\n${pub}${ssh ? `\n${ssh}\n` : ''}`, stats: [['Type', algo], ['Private key', 'PKCS#8 PEM'], ['Public key', 'SPKI PEM' + (ssh ? ' + OpenSSH' : '')]] };
}
const keyOpt = (choices: [string, string][]) => [sel('algo', 'Key type', choices), txt('comment', 'Comment (OpenSSH)', 'me@example')];
const keyPair = c(S, { id: 'key-pair-generator', name: 'Key Pair / SSH Key Generator', icon: 'key', ...NONE, keywords: ['rsa', 'ssh', 'ed25519', 'ecdsa', 'pem', 'keygen'], description: 'Generate RSA, ECDSA or Ed25519 key pairs as PEM — with an OpenSSH public line for RSA and Ed25519. Created locally; never uploaded.', options: keyOpt([['ed25519', 'Ed25519 (SSH, recommended)'], ['rsa-3072', 'RSA 3072'], ['rsa-2048', 'RSA 2048'], ['rsa-4096', 'RSA 4096'], ['ec-p256', 'ECDSA P-256'], ['ec-p384', 'ECDSA P-384']]), run: (_s, o) => genKeys(String(o.algo) as Algo, String(o.comment)) });
// ── Password strength checker ────────────────────────────────────────────
const strength = c(S, { id: 'password-strength', name: 'Password Strength Checker', icon: 'shield', live: true, description: 'Estimate password strength locally. Nothing is sent or stored.', placeholder: 'Type a password to test', example: '', run: s => {
  if (!s) return { text: 'Type something to test.' };
  let pool = 0; if (/[a-z]/.test(s)) pool += 26; if (/[A-Z]/.test(s)) pool += 26; if (/\d/.test(s)) pool += 10; if (/[^\w\s]/.test(s)) pool += 32; if (/\s/.test(s)) pool += 1;
  let bits = entropy(pool || 1, s.length); const issues: string[] = [];
  if (/(.)\1{2,}/.test(s)) { bits -= 8; issues.push('repeated characters'); } if (/(?:0123|1234|2345|abcd|qwer|asdf)/i.test(s)) { bits -= 12; issues.push('keyboard / sequence pattern'); } if (/^(?:password|letmein|welcome|admin|iloveyou)/i.test(s)) { bits = Math.min(bits, 10); issues.push('very common password'); } if (s.length < 10) issues.push('shorter than 10 characters');
  bits = Math.max(0, bits); const guesses = 2 ** bits / 1e10, t = guesses < 1 ? 'instantly' : guesses < 60 ? `${Math.round(guesses)} seconds` : guesses < 3600 ? `${Math.round(guesses / 60)} minutes` : guesses < 86400 * 365 ? `${Math.round(guesses / 3600)} hours` : guesses < 86400 * 365 * 1e6 ? `${fmt(guesses / 86400 / 365, 0)} years` : 'millions of years+';
  return { text: issues.length ? 'Weaknesses: ' + issues.join(', ') : 'No obvious weaknesses.', stats: [['Strength', rating(bits)], ['Entropy', `${Math.round(bits)} bits`], ['Offline crack time (10B guesses/s)', t]] };
} });

const S0 = { category: S, audience: 'consumer' } as const;
const passwords = combine({ id: 'password-generator', name: 'Password Generator', description: 'Strong random passwords, memorable passphrases or numeric PINs — made in your browser, never sent anywhere.', icon: 'key', keywords: ['passphrase', 'pin', 'random password'], modeLabel: 'Type', ...S0 }, [member('password', 'Password', passwordGen), member('passphrase', 'Passphrase (words)', passphrase), member('pin', 'PIN (digits)', pin)]);
const totpTool = combine({ id: 'totp-generator', name: 'TOTP / 2FA Codes', description: 'Generate two-factor codes from a Base32 secret (RFC 6238), or create a new secret and otpauth:// link.', icon: 'clock', keywords: ['totp', '2fa', 'authenticator', 'otp'], ...S0 }, [member('code', 'Get a code from a secret', totpGen), member('new', 'Create a new secret', newTotpSecret)]);
const fileCrypt = combine({ id: 'file-encryption', name: 'Encrypt / Decrypt File', description: 'Protect any file with a password (AES-256-GCM) or decrypt a .jkenc file. The key never leaves your device.', icon: 'lock', keywords: ['encrypt file', 'decrypt file', 'password'], ...S0 }, [member('encrypt', 'Encrypt', encryptFile), member('decrypt', 'Decrypt', decryptFile)]);

export const securityTools: ToolDef[] = [passwords, strength, secretGen, totpTool, hashGen, fileHash, fileCrypt, keyPair];
export { fileTool };
