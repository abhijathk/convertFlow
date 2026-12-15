import { validStroke } from './writer-strokes';
import type { JSONContent } from '@tiptap/core';

const utf8 = new TextEncoder();
const format = 'CFWRITER1';
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, hash: 'SHA-256', iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// The version fixes the KDF and header lengths. Authenticate the version, salt and nonce together.
export async function seal(data: unknown, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const header = new Uint8Array([...utf8.encode(format), ...salt, ...iv]);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header },
    await derive(password, salt),
    utf8.encode(JSON.stringify(data)),
  );
  return new Blob([header, encrypted], { type: 'application/octet-stream' });
}
export async function unseal(bytes: ArrayBuffer, password: string) {
  const header = new Uint8Array(bytes.slice(0, format.length + 28));
  if (header.length !== format.length + 28 || new TextDecoder().decode(header.slice(0, format.length)) !== format)
    throw Error('Unknown Writer format');
  const key = await derive(password, header.slice(format.length, format.length + 16));
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: header.slice(-12), additionalData: header },
    key,
    bytes.slice(header.length),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}

// A password verifies a file's integrity, not the trustworthiness of its creator.
export function checkDocument(doc: JSONContent, depth = 0) {
  if (depth > 80 || !doc || typeof doc.type !== 'string' || (!depth && doc.type !== 'doc'))
    throw Error('Invalid document');
  if (doc.attrs?.pageInk != null) {
    const layers = doc.attrs.pageInk;
    if (
      !Array.isArray(layers) ||
      layers.some(
        (layer) =>
          !Number.isSafeInteger(layer?.page) ||
          layer.page < 0 ||
          !Number.isInteger(layer.width) ||
          layer.width <= 0 ||
          layer.width > 4096 ||
          !Number.isInteger(layer.height) ||
          layer.height <= 0 ||
          layer.height > 8192 ||
          !Array.isArray(layer.strokes) ||
          !layer.strokes.every(validStroke),
      )
    )
      throw Error('Invalid drawing');
  }
  if (doc.type === 'image') {
    for (const src of [doc.attrs?.src, doc.attrs?.original]) {
      if (src && !/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(src)) throw Error('Invalid image');
    }
  }
  if (
    doc.type === 'formField' &&
    (!Array.isArray(doc.attrs?.options) ||
      !['Text', 'Dropdown', 'Combo box', 'Checkbox', 'Email', 'Date', 'Number'].includes(doc.attrs?.kind))
  )
    throw Error('Invalid field');
  for (const item of [doc, ...(doc.marks || [])]) {
    if (item.type === 'link' && !/^(https?:\/\/|mailto:|#|tel:)/i.test(item.attrs?.href || ''))
      throw Error('Unsupported link');
    for (const [key, value] of Object.entries(item.attrs || {})) {
      if (
        [
          'fontFamily',
          'fontSize',
          'color',
          'backgroundColor',
          'lineHeight',
          'textAlign',
          'spacing',
          'indent',
          'shade',
          'vertical',
          'style',
        ].includes(key) &&
        value != null &&
        (!/^[\w\s.,()#%'"-]+$/.test(String(value)) || /url\s*\(/i.test(String(value)))
      )
        throw Error('Invalid style');
    }
  }
  doc.content?.forEach((child) => checkDocument(child, depth + 1));
}

export function passwordDialog(box: HTMLElement, creating: boolean, run: (password: string) => Promise<void>) {
  const hint = document.createElement('p');
  hint.textContent = creating
    ? 'Only the downloaded copy is encrypted. Browser drafts and versions remain unencrypted. There is no password recovery.'
    : 'Opening creates an unencrypted local draft in this browser.';
  const input = document.createElement('input');
  input.type = 'password';
  input.autocomplete = creating ? 'new-password' : 'current-password';
  input.placeholder = 'Password';
  const confirm = input.cloneNode() as HTMLInputElement;
  confirm.placeholder = 'Repeat password';
  const error = document.createElement('p'),
    submit = document.createElement('button');
  submit.textContent = creating ? 'Download encrypted copy' : 'Open local copy';
  box.append(hint, input);
  if (creating) box.append(confirm);
  box.append(error, submit);
  input.focus();
  submit.onclick = async () => {
    if (!input.value || (creating && input.value.length < 12)) {
      error.textContent = creating ? 'Use at least 12 characters.' : 'Enter your password.';
      return;
    }
    if (creating && confirm.value !== input.value) {
      error.textContent = 'The passwords do not match.';
      return;
    }
    submit.disabled = true;
    error.textContent = creating ? 'Encrypting…' : 'Opening…';
    try {
      await run(input.value);
    } catch {
      error.textContent = creating
        ? 'Could not encrypt this document.'
        : 'Check the password and file. This copy could not be opened.';
    } finally {
      input.value = confirm.value = '';
      submit.disabled = false;
    }
  };
}
