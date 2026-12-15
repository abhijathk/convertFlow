// @vitest-environment node
import { expect, it } from 'vitest';
import { seal, unseal } from '../lib/writer-package';

it('recovers all tabs and rejects an invalid password or modified ciphertext', async () => {
  const document = {
    title: 'Report',
    sections: {
      current: 1,
      items: ['Introduction', 'Summary'].map((name) => ({
        name,
        body: { type: 'doc', content: [{ type: 'paragraph' }] },
      })),
    },
  };
  const password = 'test passphrase';
  const bytes = await (await seal(document, password)).arrayBuffer();
  expect(await unseal(bytes, password)).toEqual(document);
  await expect(unseal(bytes, 'wrong passphrase')).rejects.toThrow();
  new Uint8Array(bytes)[bytes.byteLength - 1] ^= 1;
  await expect(unseal(bytes, password)).rejects.toThrow();
}, 90000);
