// Spelling & grammar, emoji search and PGP. Each pulls a real library or dataset on first use (nspell + the en_US Hunspell
// dictionary, emojibase-data, openpgp.js), so nothing is downloaded until the tool is run.
import { consumer, sel, num, txt, chk, ToolError } from '../define';
import type { ToolDef, ToolOutput } from '../types';
import { combine, member } from '../combine';
import * as P from '../proof-core';
import * as E from '../emoji-core';
import * as G from '../pgp-core';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mk = (cat: ToolDef['category'], d: Omit<ToolDef, 'audience' | 'category' | 'id' | 'name' | 'description'>): ToolDef => consumer(cat, { id: 'x', name: 'x', description: '', icon: 'file', ...d } as Omit<ToolDef, 'audience' | 'category'>);

// ── Spelling & grammar ──
const SAMPLE = 'Thier is a lot of work to do tomorow. I recieve a email every day , and we could of finished sooner.  The the report is definately ready.';
const spellOpts = [chk('british', 'Accept British spellings (colour, organise)', false), chk('ignoreCaps', 'Ignore ALL-CAPS words', true), txt('ignore', 'Words to ignore (names, jargon), separated by commas')];
const so = (o: Record<string, string | number | boolean>): P.SpellOpts => ({ british: !!o.british, ignoreCaps: o.ignoreCaps !== false, ignoreWords: P.parseWordList(String(o.ignore ?? '')) });
function highlight(text: string, spell: P.Misspelling[], grammar: P.GrammarIssue[]) {
  const marks = [...spell.map((m) => ({ i: m.index, n: m.word.length, c: 'spell' })), ...grammar.map((g) => ({ i: g.index, n: Math.max(1, g.text.length), c: 'grammar' }))].sort((a, b) => a.i - b.i);
  let out = '', at = 0;
  for (const m of marks) { if (m.i < at) continue; out += esc(text.slice(at, m.i)) + `<mark style="background:${m.c === 'spell' ? '#fecaca' : '#fde68a'};color:#111;border-radius:3px;padding:0 2px">${esc(text.slice(m.i, m.i + m.n))}</mark>`; at = m.i + m.n; }
  return `<div style="white-space:pre-wrap;line-height:1.7">${out + esc(text.slice(at))}</div><p style="font-size:12px;opacity:.7">Red: possible misspelling. Yellow: grammar or style.</p>`;
}
const spell = combine({ id: 'spell-grammar-checker', name: 'Spelling & Grammar Checker', icon: 'count', category: 'text', audience: 'consumer', modeLabel: 'Action',
  description: 'Find misspelled words with suggestions and catch common grammar mistakes such as repeated words, a/an, “could of” and spacing, then fix them in one click. Uses the standard US English dictionary and runs on your device.',
  keywords: ['spell check', 'spellchecker', 'grammar check', 'proofread', 'typo finder', 'misspelled words', 'autocorrect', 'proofreading', 'british spelling'] }, [
  member('check', 'Check text', mk('text', { live: false, inputLabel: 'Text to check', example: SAMPLE, options: [...spellOpts, chk('grammar', 'Also check grammar and spacing', true)],
    run: async (s, o): Promise<ToolOutput> => {
      if (!s.trim()) throw new ToolError('Paste or type the text to check.');
      const sp = await P.loadSpeller(), list = P.findMisspellings(s, sp, so(o)), grouped = P.groupMisspellings(list), gram = o.grammar === false ? [] : P.checkGrammar(s);
      const lines = [...grouped.map((m) => `Spelling  line ${m.line}: ${m.word}${m.count && m.count > 1 ? ` (×${m.count})` : ''} → ${m.suggestions.slice(0, 4).join(', ') || 'no suggestion'}`), ...gram.map((g) => `Grammar   line ${g.line}: ${g.message}${g.fix !== undefined ? ` → “${g.fix}”` : ''}`)];
      return { text: lines.length ? lines.join('\n') : 'No problems found.', html: highlight(s, list, gram), stats: [['Words', String((s.match(/\S+/g) ?? []).length)], ['Misspellings', String(list.length)], ['Grammar notes', String(gram.length)]] };
    } }), 'Review'),
  member('fix', 'Fix automatically', mk('text', { live: false, inputLabel: 'Text to fix', example: SAMPLE, options: [...spellOpts, chk('grammar', 'Also fix grammar and spacing', true)],
    run: async (s, o): Promise<ToolOutput> => {
      if (!s.trim()) throw new ToolError('Paste or type the text to fix.');
      const sp = await P.loadSpeller(), a = P.autocorrect(s, P.findMisspellings(s, sp, so(o))), g = o.grammar === false ? { text: a.text, count: 0 } : P.fixGrammar(a.text);
      return { text: g.text, stats: [['Spellings fixed', String(a.fixes.length)], ['Grammar fixes', String(g.count)], ...a.fixes.slice(0, 12).map(([x, y]) => [x, y] as [string, string])] };
    } }), 'Review'),
  member('words', 'Test a word list', mk('text', { live: false, inputLabel: 'Words, one per line', example: 'receive\nrecieve\nseperate\nseparate\nbeautiful', options: [chk('british', 'Accept British spellings', false)],
    run: async (s, o): Promise<ToolOutput> => {
      const sp = await P.loadSpeller(), words = P.parseWordList(s); if (!words.length) throw new ToolError('Enter some words, one per line.');
      const rows = words.map((w) => { const bad = P.findMisspellings(w, sp, { british: !!o.british, ignoreCaps: false })[0]; return bad ? `✗ ${w} → ${bad.suggestions.slice(0, 3).join(', ') || 'no suggestion'}` : `✓ ${w}`; });
      return { text: rows.join('\n'), stats: [['Correct', String(rows.filter((r) => r[0] === '✓').length)], ['Wrong', String(rows.filter((r) => r[0] === '✗').length)]] };
    } }), 'Review'),
]);

// ── Emoji ──
const groupChoices: [string, string][] = [['-1', 'All groups'], ...E.GROUPS.map((g, i) => [String(i), g] as [string, string])];
const emojiTool = combine({ id: 'emoji-search', name: 'Emoji Search & Picker', icon: 'spark', category: 'text', audience: 'consumer', modeLabel: 'Action',
  description: 'Search every Unicode emoji by name or keyword, pick a skin tone, and copy the result. Or paste an emoji to see its name, code points, HTML, CSS and JavaScript escapes.',
  keywords: ['emoji picker', 'emoji search', 'find emoji', 'emoji keyboard', 'emoji codes', 'emoji unicode', 'copy emoji', 'emoji list', 'skin tone'] }, [
  member('search', 'Search', mk('text', { live: true, inputLabel: 'Search (a name or keyword, e.g. heart, cat, party)', example: 'happy cat', placeholder: 'Type a word…',
    options: [sel('group', 'Group', groupChoices, '-1'), sel('tone', 'Skin tone', E.TONES.map((t, i) => [String(i), t] as [string, string]), '0'), num('limit', 'Most results', 60, 1, 300)],
    run: async (s, o): Promise<ToolOutput> => {
      const all = await E.loadEmoji(), found = E.search(all, s, { group: Number(o.group ?? -1), limit: Math.min(300, Math.max(1, Number(o.limit) || 60)) }), tone = Number(o.tone) || 0;
      if (!found.length) return { text: 'No emoji match. Try a simpler word.', stats: [['Matches', '0']] };
      const chars = found.map((e) => E.withTone(e, tone));
      return { text: chars.join(' ') + '\n\n' + found.map((e, i) => `${chars[i]}  ${e.name}`).join('\n'), html: `<div style="font-size:34px;line-height:1.5;word-break:break-all">${chars.map((c) => esc(c)).join(' ')}</div>`, stats: [['Matches', String(found.length)], ['Emoji in the set', String(all.length)]] };
    } }), 'Emoji'),
  member('info', 'Look up codes', mk('text', { live: true, inputLabel: 'Paste emoji', example: '👋🏽 🍕 ❤️',
    run: async (s): Promise<ToolOutput> => {
      const rows = E.describe(await E.loadEmoji(), s);
      return { text: rows.map((r) => `${r.char}  ${r.name}\n  Group: ${r.group}\n  Code points: ${r.codepoints.join(' ')}\n  HTML: ${r.html}\n  CSS: ${r.css}\n  JavaScript: ${r.js}\n  UTF-8: ${r.utf8}, UTF-16 length ${r.length}`).join('\n\n'), stats: [['Emoji found', String(rows.length)]] };
    } }), 'Emoji'),
]);

// ── PGP ──
const privacy = 'Everything runs in this page. Keys and messages are never uploaded or saved.';
const pgp = combine({ id: 'pgp-tools', name: 'PGP Tools: Keys, Encrypt, Decrypt & Sign', icon: 'key', category: 'security', audience: 'consumer', modeLabel: 'Action',
  description: `Generate OpenPGP key pairs, encrypt and decrypt messages, sign and verify text, and inspect any key’s fingerprint and expiry. ${privacy}`,
  keywords: ['pgp', 'gpg', 'openpgp', 'encrypt message', 'decrypt message', 'public key', 'private key', 'sign message', 'verify signature', 'fingerprint', 'key generator', 'armored'] }, [
  member('generate', 'Generate a key pair', mk('security', { input: 'none', live: false,
    options: [txt('name', 'Name', 'Ada Lovelace'), txt('email', 'Email', 'ada@example.com'), txt('passphrase', 'Passphrase to lock the private key (recommended)'), sel('type', 'Key type', [['curve25519', 'Curve25519 (modern, fast)'], ['p256', 'NIST P-256'], ['rsa3072', 'RSA 3072'], ['rsa4096', 'RSA 4096 (slow)']], 'curve25519'), num('years', 'Valid for (years, 0 = never expires)', 2, 0, 50)],
    run: async (_s, o): Promise<ToolOutput> => {
      const k = await G.generate({ name: String(o.name), email: String(o.email), passphrase: String(o.passphrase ?? ''), type: String(o.type) as G.KeyType, years: Number(o.years) });
      const f = (n: string, t: string) => ({ name: n, blob: new Blob([t], { type: 'text/plain' }) });
      return { text: `Fingerprint: ${G.fingerprintGroups(k.fingerprint)}\n\n${k.publicKey}\n${k.privateKey}\n${k.revocation}`, files: [f('public-key.asc', k.publicKey), f('private-key.asc', k.privateKey), f('revocation-certificate.asc', k.revocation)],
        stats: [['Fingerprint', G.fingerprintGroups(k.fingerprint)], ['Share', 'the PUBLIC key'], ['Keep secret', 'the PRIVATE key and revocation certificate']] };
    } }), 'Keys'),
  member('encrypt', 'Encrypt a message', mk('security', { input: 'two', inputLabel: 'Message', input2Label: 'Recipient’s public key (leave empty to use a password)', example: 'Meet at noon.', options: [txt('password', 'Or encrypt with a password instead'), txt('sign', 'Sign with your private key (optional)')],
    run: async (s, o, k): Promise<ToolOutput> => ({ text: await G.encrypt(s, { publicKeys: k, password: String(o.password || ''), signWith: String(o.sign || '') || undefined }), stats: [['Result', 'Send the whole block, including the BEGIN and END lines']] }) }), 'Message'),
  member('decrypt', 'Decrypt a message', mk('security', { input: 'two', inputLabel: 'Encrypted message', input2Label: 'Your private key (leave empty if it was a password)', options: [txt('passphrase', 'Passphrase for your private key'), txt('password', 'Or the message password'), txt('verify', 'Sender’s public key, to check a signature (optional)')],
    run: async (s, o, k): Promise<ToolOutput> => {
      const r = await G.decrypt(s, { privateKey: k, passphrase: String(o.passphrase || ''), password: String(o.password || ''), verifyWith: String(o.verify || '') || undefined });
      return { text: r.text, stats: [['Signature', r.signatures.length ? r.signatures.map((x) => (x.valid === null ? `present (key ${x.keyId}), not checked` : x.valid ? `valid (key ${x.keyId})` : `INVALID (key ${x.keyId})`)).join('; ') : 'none']] };
    } }), 'Message'),
  member('sign', 'Sign a message', mk('security', { input: 'two', inputLabel: 'Message to sign', input2Label: 'Your private key', options: [txt('passphrase', 'Passphrase for your private key')],
    run: async (s, o, k): Promise<ToolOutput> => ({ text: await G.signText(s, { privateKey: k ?? '', passphrase: String(o.passphrase || '') }) }) }), 'Signatures'),
  member('verify', 'Verify a signed message', mk('security', { input: 'two', inputLabel: 'Signed message', input2Label: 'Signer’s public key',
    run: async (s, _o, k): Promise<ToolOutput> => { const r = await G.verifyText(s, k ?? ''); return { text: r.text, stats: [['Signature', r.valid ? `VALID (key ${r.keyId})` : 'NOT VALID: the text was changed or the key does not match']] }; } }), 'Signatures'),
  member('info', 'Inspect a key', mk('security', { live: false, inputLabel: 'PGP key (public or private)',
    run: async (s): Promise<ToolOutput> => { const i = await G.keyInfo(s); return { text: [`Type: ${i.kind} key${i.encrypted === undefined ? '' : i.encrypted ? ' (locked with a passphrase)' : ' (NOT locked)'}`, `Fingerprint: ${G.fingerprintGroups(i.fingerprint)}`, `Key ID: ${i.keyId}`, `User IDs: ${i.userIds.join('; ') || 'none'}`, `Algorithm: ${i.algorithm}`, `Created: ${i.created}`, `Expires: ${i.expires}`, `Subkeys: ${i.subkeys}`].join('\n') }; } }), 'Keys'),
]);

export const proofingTools: ToolDef[] = [spell, emojiTool, pgp];
