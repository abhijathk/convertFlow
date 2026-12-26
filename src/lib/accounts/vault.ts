import type { Books } from './model';
import type { CompanyEntry } from './store';

export type Entry = CompanyEntry & { rev: string; salt?: string; versions: { key: string; at: string }[] };
/** One saved change. `hash` links it to the entry before it, so removing or editing an earlier entry is detectable. */
export type Change = { at: string; action: string; details: string[]; hash?: string };
export type Payload = { books: Books; audit: Change[] };
export type Secret = { salt: string; key: CryptoKey };
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
function encode(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 16384) s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
}
const decode = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function derive(password: string, salt = encode(random(16))): Promise<Secret> {
  if (!password || decode(salt).length !== 16) throw Error('Invalid password or salt.');
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name:'PBKDF2', hash:'SHA-256', iterations:600000, salt:decode(salt) },
    material, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
  return { salt, key };
}
export async function seal(data: unknown, secret: Secret) {
  const iv = random(12);
  const cipher = await crypto.subtle.encrypt({name:'AES-GCM', iv}, secret.key, new TextEncoder().encode(JSON.stringify(data)));
  return { format:'cf-accounts-aes-gcm-v1', salt:secret.salt, iv:encode(iv), cipher:encode(new Uint8Array(cipher)) };
}
export async function unseal(data: Awaited<ReturnType<typeof seal>>, secret: Secret) {
  try {
    if (data.format !== 'cf-accounts-aes-gcm-v1' || data.salt !== secret.salt || decode(data.iv).length !== 12) throw Error();
    const bytes = await crypto.subtle.decrypt({name:'AES-GCM', iv:decode(data.iv)}, secret.key, decode(data.cipher));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw Error('Incorrect password or damaged data.'); }
}

let connection: Promise<IDBDatabase> | undefined;
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve,reject) => {
    const req = indexedDB.open('convertflow-accounts',1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('companies');
      req.result.createObjectStore('versions');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function result<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve,reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function directory(): Promise<Entry[]> {
  const list: Entry[] = await result((await database()).transaction('companies').objectStore('companies').getAll());
  return list.sort((a,b) => a.name.localeCompare(b.name));
}
export async function read(entry: Entry, secret?: Secret, index = 0): Promise<Payload> {
  const raw = await result((await database()).transaction('versions').objectStore('versions').get(entry.versions[index].key));
  if (!raw || (entry.salt && !secret)) throw Error('Version unavailable. Reopen this company.');
  const data = entry.salt ? await unseal(raw,secret!) : raw;
  if (data?.books?.company?.id !== entry.id || !Array.isArray(data.audit)) throw Error('Damaged version.');
  return data;
}

// Compare and publish in one transaction. A second tab cannot write between these operations.
async function publish(previous: Entry | undefined, next?: Entry, data?: unknown) {
  const db = await database();
  const id = (next ?? previous)!.id;
  await new Promise<void>((resolve,reject) => {
    const tx = db.transaction(['companies','versions'],'readwrite');
    const companies = tx.objectStore('companies'), versions = tx.objectStore('versions');
    let stale = false;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(stale ? Error('Another tab changed these books. Download your edits, then reopen the company.') : tx.error);
    const request = companies.get(id);
    request.onsuccess = () => {
      if (request.result?.rev !== previous?.rev) { stale = true; tx.abort(); return; }
      if (next) {
        versions.add(data,next.rev);
        companies.put(next,id);
      } else companies.delete(id);
      for (const v of previous?.versions ?? []) {
        if (!next?.versions.some(x => x.key === v.key)) versions.delete(v.key);
      }
    };
  });
}
export const erase = (entry: Entry) => publish(entry);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
/** SHA-256 of the previous entry's hash and this entry's content. */
export const chainHash = async (prev: string, c: Pick<Change, 'at' | 'action' | 'details'>) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([prev, c.at, c.action, c.details]))));
/** Checks the history from its first linked entry on. Entries saved before linking was added have no hash and are not checked.
 *  This catches edits and deletions made after the fact; it cannot stop someone who can rewrite the whole file. */
export async function verifyAudit(audit: Change[]): Promise<{ ok: boolean; firstBad?: number; unlinked: number; linked: number }> {
  let prev = '', unlinked = 0, linked = 0;
  for (const [i, c] of audit.entries()) {
    if (!c.hash) { if (linked) return { ok: false, firstBad: i, unlinked, linked }; unlinked++; continue; }
    if (c.hash !== await chainHash(prev, c)) return { ok: false, firstBad: i, unlinked, linked };
    prev = c.hash; linked++;
  }
  return { ok: true, unlinked, linked };
}
export function changes(before: Books | undefined, after: Books) {
  if (!before) return [after.company.name];
  const details: string[] = [];
  for (const key of ['invoices','payments','contacts','items','ledgers','taxRates','adjustments','recurring','vouchers','assets'] as const) {
    const old = new Map<string, any>();
    for (const row of before[key] ?? []) if (!('source' in row && row.source)) old.set(row.id,row);
    for (const row of after[key] ?? []) {
      if ('source' in row && row.source) continue;
      const prev = old.get(row.id);
      old.delete(row.id);
      if (JSON.stringify(prev) === JSON.stringify(row)) continue;
      const action = !prev ? 'Created' : 'status' in row && row.status === 'void' && prev.status !== 'void' ? 'Voided' : 'Edited';
      const label = 'number' in row ? row.number : 'name' in row ? row.name : row.id;
      details.push(action+' '+key+' · '+label+' ['+row.id+']');
    }
    for (const row of old.values()) details.push('Deleted '+key+' · '+(row.number ?? row.name ?? row.id)+' ['+row.id+']');
  }
  if (JSON.stringify(before.company) !== JSON.stringify(after.company)) details.push('Company settings changed');
  if (JSON.stringify(before.cleared) !== JSON.stringify(after.cleared)) details.push('Reconciliation changed');
  if (JSON.stringify(before.closedYears) !== JSON.stringify(after.closedYears)) details.push('Financial year closed or reopened');
  return details;
}
export async function write(previous: Entry | undefined, prior: Payload | undefined, books: Books, action: string, secret?: Secret) {
  const { id,name,country } = books.company;
  if (previous && (previous.id !== id || (previous.salt && previous.salt !== secret?.salt))) throw Error('Reopen the correct company first.');
  const at = new Date().toISOString(), rev = crypto.randomUUID();
  const entryBase = { at,action,details:changes(prior?.books,books) };
  const audit = [...(prior?.audit ?? []), { ...entryBase, hash: await chainHash(prior?.audit.at(-1)?.hash ?? '', entryBase) }];
  const payload = { books,audit };
  // Enabling encryption also removes every plaintext recovery copy.
  const keep = previous?.salt === secret?.salt ? previous?.versions.slice(0,5) ?? [] : [];
  const entry: Entry = {id,name,country,rev,salt:secret?.salt,versions:[{key:rev,at},...keep]};
  await publish(previous,entry,secret ? await seal(payload,secret) : payload);
  return {entry,payload};
}
