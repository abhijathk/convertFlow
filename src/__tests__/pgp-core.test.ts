// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decrypt, encrypt, fingerprintGroups, generate, keyInfo, signText, verifyText } from '../lib/toolkit/pgp-core';

describe('pgp', () => {
  it('generates, describes, encrypts and decrypts (public key)', async () => {
    const a = await generate({ name: 'Ada Lovelace', email: 'ada@example.com', passphrase: 'correct horse' });
    expect(a.publicKey).toContain('BEGIN PGP PUBLIC KEY BLOCK'); expect(a.privateKey).toContain('BEGIN PGP PRIVATE KEY BLOCK'); expect(a.fingerprint).toMatch(/^[0-9A-F]{40,64}$/);
    const info = await keyInfo(a.publicKey); expect(info).toMatchObject({ kind: 'public', userIds: ['Ada Lovelace <ada@example.com>'], fingerprint: a.fingerprint, expires: 'never' }); expect(info.subkeys).toBe(1);
    expect(await keyInfo(a.privateKey)).toMatchObject({ kind: 'private', encrypted: true });
    const msg = await encrypt('Hello, Ada — ünïcode ✓', { publicKeys: a.publicKey });
    expect(msg).toContain('BEGIN PGP MESSAGE'); expect(msg).not.toContain('Hello');
    expect((await decrypt(msg, { privateKey: a.privateKey, passphrase: 'correct horse' })).text).toBe('Hello, Ada — ünïcode ✓');
    await expect(decrypt(msg, { privateKey: a.privateKey, passphrase: 'wrong' })).rejects.toThrow(/Wrong passphrase/);
    await expect(decrypt(msg, { privateKey: a.privateKey })).rejects.toThrow(/locked/);
    const b = await generate({ name: 'Bob', email: '' });
    await expect(decrypt(msg, { privateKey: b.privateKey })).rejects.toThrow();
  }, 60000);
  it('uses passwords, and signs while encrypting', async () => {
    const m = await encrypt('secret', { password: 'pw123' }); expect((await decrypt(m, { password: 'pw123' })).text).toBe('secret');
    await expect(decrypt(m, { password: 'nope' })).rejects.toThrow();
    const s = await generate({ name: 'Signer', email: 'sign@example.com' });
    const both = await encrypt('signed and sealed', { password: 'pw', signWith: s.privateKey });
    const r = await decrypt(both, { password: 'pw', verifyWith: s.publicKey }); expect(r.text).toBe('signed and sealed'); expect(r.signatures[0].valid).toBe(true);
    const other = await generate({ name: 'Other', email: '' });
    expect((await decrypt(both, { password: 'pw', verifyWith: other.publicKey })).signatures.every((x) => x.valid !== true)).toBe(true);
  }, 60000);
  it('signs and verifies clear text, and spots tampering', async () => {
    const k = await generate({ name: 'Notary', email: 'n@example.com', type: 'p256' });
    const signed = await signText('I agree.', { privateKey: k.privateKey }); expect(signed).toContain('BEGIN PGP SIGNED MESSAGE');
    expect(await verifyText(signed, k.publicKey)).toMatchObject({ valid: true, text: 'I agree.' });
    expect((await verifyText(signed.replace('I agree.', 'I refuse.'), k.publicKey)).valid).toBe(false);
  }, 60000);
  it('validates input', async () => {
    await expect(generate({ name: '', email: '' })).rejects.toThrow(/name or an email/); await expect(generate({ name: 'x', email: 'bad' })).rejects.toThrow(/email/);
    await expect(encrypt('', { password: 'x' })).rejects.toThrow(/message/); await expect(encrypt('hi', {})).rejects.toThrow(/public key/);
    await expect(encrypt('hi', { publicKeys: 'not a key' })).rejects.toThrow(/PUBLIC key/); await expect(keyInfo('junk')).rejects.toThrow(/not a readable/);
    await expect(decrypt('nope', { password: 'x' })).rejects.toThrow(/encrypted message/); await expect(signText('x', { privateKey: 'k' })).rejects.toThrow(/PRIVATE key/);
    expect(fingerprintGroups('ABCD1234EF')).toBe('ABCD 1234 EF');
  }, 60000);
});
