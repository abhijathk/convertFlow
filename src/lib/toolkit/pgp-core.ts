// OpenPGP (RFC 4880 / 9580) key generation, encryption, decryption, signing and verification, all in the browser with openpgp.js.
// Keys and messages never leave the page. Nothing is stored.
import { ToolError } from './define';

type PGP = typeof import('openpgp');
let lib: Promise<PGP> | null = null;
const pgp = () => (lib ??= import('openpgp'));
const wrapErr = (e: unknown, hint: string): never => {
  if (e instanceof ToolError) throw e;
  const m = e instanceof Error ? e.message : String(e);
  if (/passphrase|incorrect key|decrypt/i.test(m) && /passphrase|key/i.test(m)) throw new ToolError('Wrong passphrase, or this is not the key this message was made for.');
  throw new ToolError(`${hint}: ${m.replace(/^Error:\s*/, '')}`);
};

export type KeyType = 'curve25519' | 'p256' | 'rsa3072' | 'rsa4096';
export interface Generated { publicKey: string; privateKey: string; revocation: string; fingerprint: string }
export async function generate(o: { name: string; email: string; passphrase?: string; type?: KeyType; years?: number }): Promise<Generated> {
  const name = o.name.trim(), email = o.email.trim();
  if (!name && !email) throw new ToolError('Enter a name or an email address for the key.');
  if (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new ToolError('That email address does not look right.');
  const type = o.type ?? 'curve25519', years = Math.max(0, Math.min(50, Math.floor(o.years ?? 0)));
  try {
    const p = await pgp();
    const base = { userIDs: [{ ...(name ? { name } : {}), ...(email ? { email } : {}) }], passphrase: o.passphrase || undefined, keyExpirationTime: years ? years * 365 * 24 * 3600 : 0, format: 'armored' as const };
    const r = type.startsWith('rsa') ? await p.generateKey({ ...base, type: 'rsa', rsaBits: type === 'rsa4096' ? 4096 : 3072 }) : await p.generateKey({ ...base, type: 'ecc', curve: type === 'p256' ? 'nistP256' : 'curve25519Legacy' });
    const key = await p.readKey({ armoredKey: r.publicKey });
    return { publicKey: r.publicKey, privateKey: r.privateKey, revocation: r.revocationCertificate, fingerprint: key.getFingerprint().toUpperCase() };
  } catch (e) { return wrapErr(e, 'Key generation failed'); }
}

export interface KeyInfo { kind: 'public' | 'private'; fingerprint: string; keyId: string; userIds: string[]; algorithm: string; created: string; expires: string; encrypted?: boolean; subkeys: number }
export async function keyInfo(armored: string): Promise<KeyInfo> {
  if (!armored.trim()) throw new ToolError('Paste a PGP key (-----BEGIN PGP PUBLIC KEY BLOCK-----).');
  try {
    const p = await pgp(), key = await p.readKey({ armoredKey: armored.trim() });
    const a = key.getAlgorithmInfo(), exp = await key.getExpirationTime();
    return { kind: key.isPrivate() ? 'private' : 'public', fingerprint: key.getFingerprint().toUpperCase(), keyId: key.getKeyID().toHex().toUpperCase(), userIds: key.getUserIDs(), algorithm: a.algorithm + (a.bits ? ` ${a.bits}-bit` : a.curve ? ` (${a.curve})` : ''), created: key.getCreationTime().toISOString(), expires: exp === Infinity ? 'never' : (exp as Date).toISOString(), encrypted: key.isPrivate() ? !key.isDecrypted() : undefined, subkeys: key.subkeys.length };
  } catch (e) { return wrapErr(e, 'That is not a readable PGP key'); }
}

const readKeys = async (p: PGP, armored: string) => {
  const blocks = armored.match(/-----BEGIN PGP PUBLIC KEY BLOCK-----[\s\S]*?-----END PGP PUBLIC KEY BLOCK-----/g);
  if (!blocks) throw new ToolError('Paste the recipient’s PUBLIC key (a block starting with -----BEGIN PGP PUBLIC KEY BLOCK-----).');
  return Promise.all(blocks.map((b) => p.readKey({ armoredKey: b })));
};
const privateKey = async (p: PGP, armored: string, passphrase?: string) => {
  const m = armored.match(/-----BEGIN PGP PRIVATE KEY BLOCK-----[\s\S]*?-----END PGP PRIVATE KEY BLOCK-----/);
  if (!m) throw new ToolError('Paste your PRIVATE key (a block starting with -----BEGIN PGP PRIVATE KEY BLOCK-----).');
  const key = await p.readPrivateKey({ armoredKey: m[0] });
  if (key.isDecrypted()) return key;
  if (!passphrase) throw new ToolError('This private key is locked. Enter its passphrase.');
  return p.decryptKey({ privateKey: key, passphrase });
};

export async function encrypt(text: string, o: { publicKeys?: string; password?: string; signWith?: string; signPassphrase?: string }): Promise<string> {
  if (!text) throw new ToolError('Type the message to encrypt.');
  if (!o.publicKeys?.trim() && !o.password) throw new ToolError('Paste the recipient’s public key, or choose a password.');
  try {
    const p = await pgp();
    return (await p.encrypt({
      message: await p.createMessage({ text }),
      encryptionKeys: o.publicKeys?.trim() ? await readKeys(p, o.publicKeys) : undefined,
      passwords: o.password ? [o.password] : undefined,
      signingKeys: o.signWith?.trim() ? await privateKey(p, o.signWith, o.signPassphrase) : undefined,
      format: 'armored',
    })) as string;
  } catch (e) { return wrapErr(e, 'Encryption failed'); }
}
export interface Decrypted { text: string; signatures: { keyId: string; valid: boolean | null }[] }
export async function decrypt(armoredMessage: string, o: { privateKey?: string; passphrase?: string; password?: string; verifyWith?: string }): Promise<Decrypted> {
  if (!/-----BEGIN PGP MESSAGE-----/.test(armoredMessage)) throw new ToolError('Paste the encrypted message (-----BEGIN PGP MESSAGE-----).');
  if (!o.privateKey?.trim() && !o.password) throw new ToolError('Paste your private key, or enter the password the message was encrypted with.');
  try {
    const p = await pgp();
    const message = await p.readMessage({ armoredMessage: armoredMessage.trim() });
    const r = await p.decrypt({ message, decryptionKeys: o.privateKey?.trim() ? await privateKey(p, o.privateKey, o.passphrase) : undefined, passwords: o.password ? [o.password] : undefined, verificationKeys: o.verifyWith?.trim() ? await readKeys(p, o.verifyWith) : undefined, format: 'utf8' });
    const signatures: Decrypted['signatures'] = [];
    for (const s of r.signatures) { let valid: boolean | null = null; try { valid = await s.verified; } catch { valid = false; } signatures.push({ keyId: s.keyID.toHex().toUpperCase(), valid: o.verifyWith?.trim() ? valid : null }); }
    return { text: String(r.data), signatures };
  } catch (e) { return wrapErr(e, 'Decryption failed'); }
}
export async function signText(text: string, o: { privateKey: string; passphrase?: string }): Promise<string> {
  if (!text.trim()) throw new ToolError('Type the message to sign.');
  try {
    const p = await pgp();
    return (await p.sign({ message: await p.createCleartextMessage({ text }), signingKeys: await privateKey(p, o.privateKey, o.passphrase), format: 'armored' })) as string;
  } catch (e) { return wrapErr(e, 'Signing failed'); }
}
export async function verifyText(signed: string, publicKeys: string): Promise<{ text: string; valid: boolean; keyId: string }> {
  if (!/-----BEGIN PGP SIGNED MESSAGE-----/.test(signed)) throw new ToolError('Paste a signed message (-----BEGIN PGP SIGNED MESSAGE-----).');
  try {
    const p = await pgp(), message = await p.readCleartextMessage({ cleartextMessage: signed.trim() });
    const r = await p.verify({ message, verificationKeys: await readKeys(p, publicKeys) });
    const s = r.signatures[0]; if (!s) return { text: message.getText(), valid: false, keyId: '' };
    let valid = false; try { valid = await s.verified; } catch { valid = false; }
    return { text: message.getText(), valid, keyId: s.keyID.toHex().toUpperCase() };
  } catch (e) { return wrapErr(e, 'Verification failed'); }
}
export const fingerprintGroups = (f: string) => f.replace(/(.{4})/g, '$1 ').trim();
