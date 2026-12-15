import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { expect, it } from 'vitest';
import { synchronize } from '../lib/writer-live';
import { Revision, tracking } from '../lib/writer-marks';

it('rebases concurrent edits, acknowledges queued edits and disconnects without clearing either document', async () => {
  const a = new Editor({ extensions: [StarterKit, Revision, tracking(() => false)], content: '<p>base</p>' });
  const b = new Editor({ extensions: [StarterKit, Revision, tracking(() => false)], content: '<p>base</p>' });
  const queue: (() => void)[] = [];
  const fail = () => {
    throw Error('sync stopped');
  };
  const host = synchronize(a, true, (m) => queue.push(() => guest.receive(m)), fail);
  const guest = synchronize(b, false, (m) => queue.push(() => host.receive(m)), fail);
  async function drain() {
    for (let i = 0; i < 30; i++) {
      await Promise.resolve();
      const next = queue.shift();
      if (!next) return;
      next();
    }
    throw Error('did not converge');
  }
  try {
    a.commands.insertContentAt(1, 'A');
    b.commands.insertContentAt(5, 'B');
    await Promise.resolve();
    b.commands.insertContentAt(6, 'C');
    await drain();
    expect(b.getText()).toBe('AbaseBC');
    expect(a.getJSON()).toEqual(b.getJSON());
    b.commands.insertContentAt(1, 'D');
    await Promise.resolve();
    b.commands.insertContentAt(2, 'E');
    await drain();
    expect(a.getText()).toBe('DEAbaseBC');
    expect(a.getJSON()).toEqual(b.getJSON());
    host.stop();
    guest.stop();
    a.commands.insertContent('offline');
    await drain();
    expect(b.getText()).toBe('DEAbaseBC');
  } finally {
    a.destroy();
    b.destroy();
  }
});

import { lockedText, toggleLock } from '../lib/writer-lock';
it('preserves locked text across edits and permits changes after unlock', () => {
  let blocked = 0;
  const e = new Editor({ extensions: [StarterKit, lockedText(() => blocked++)], content: '<p>first last</p>' });
  try {
    e.commands.setTextSelection({ from: 1, to: 6 });
    expect(toggleLock(e, true)).toBe(true);
    e.commands.deleteRange({ from: 2, to: 5 });
    expect(e.getText()).toBe('first last');
    expect(blocked).toBe(1);
    e.commands.insertContentAt(11, '!');
    expect(e.getText()).toBe('first last!');
    e.commands.setTextSelection({ from: 1, to: 6 });
    toggleLock(e, false);
    e.commands.deleteRange({ from: 1, to: 7 });
    expect(e.getText()).toBe('last!');
  } finally {
    e.destroy();
  }
});

it('enforces a locked passage in both peers and only transmits allowed changes', async () => {
  const a = new Editor({ extensions: [StarterKit, lockedText(() => {})], content: '<p>Fixed A</p>' });
  a.commands.setTextSelection({ from: 1, to: 6 });
  toggleLock(a, true);
  const b = new Editor({ extensions: [StarterKit, lockedText(() => {})], content: a.getJSON() });
  const fail = () => {
    throw Error('sync stopped');
  };
  const queue: (() => void)[] = [];
  const host = synchronize(a, true, (m) => queue.push(() => guest.receive(m)), fail);
  const guest = synchronize(b, false, (m) => queue.push(() => host.receive(m)), fail);
  try {
    b.commands.deleteRange({ from: 1, to: 4 });
    b.commands.insertContentAt(8, 'B');
    await Promise.resolve();
    while (queue.length) queue.shift()!();
    expect(a.getText()).toBe('Fixed AB');
    expect(b.getJSON()).toEqual(a.getJSON());
  } finally {
    host.stop();
    guest.stop();
    a.destroy();
    b.destroy();
  }
});
