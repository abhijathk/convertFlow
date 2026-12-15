import type { Editor, JSONContent } from '@tiptap/core';
import { Step } from '@tiptap/pm/transform';
import { collab, getVersion, receiveTransaction, sendableSteps } from 'prosemirror-collab';
import { checkDocument } from './writer-package';

type Update = { type: 'steps'; version: number; steps: unknown[] } | { type: 'retry' | 'ack' };
const limit = 12 * 1024 * 1024;

// The host orders edits. A stale guest batch is rebased by ProseMirror over the
// intervening host operations before the guest submits it again.
export function synchronize(editor: Editor, host: boolean, send: (value: Update) => void, fail: () => void) {
  const id = host ? 1 : 2;
  editor.registerPlugin(collab({ clientID: id }));
  let stopped = false,
    waiting = false;
  function apply(steps: readonly Step[], origin: number) {
    const tr = receiveTransaction(
      editor.state,
      steps,
      steps.map(() => origin),
    );
    if (tr.docChanged) {
      tr.doc.check();
      checkDocument(tr.doc.toJSON());
    }
    const version = getVersion(editor.state);
    editor.view.dispatch(tr.setMeta('remoteEdit', true));
    if (getVersion(editor.state) !== version + steps.length) throw Error('Edit was rejected');
  }
  function flush() {
    if (stopped || waiting) return;
    const batch = sendableSteps(editor.state);
    if (!batch) return;
    sent = batch.steps.length;
    waiting = !host;
    send({ type: 'steps', version: batch.version, steps: batch.steps.map((step) => step.toJSON()) });
    if (host) apply(batch.steps, id);
  }
  const schedule = () =>
    queueMicrotask(() => {
      try {
        flush();
      } catch {
        fail();
      }
    });
  editor.on('transaction', schedule);
  let sent = 0;
  return {
    receive(packet: Update) {
      if (stopped) return;
      if (packet.type === 'steps') {
        flush();
        if (packet.version !== getVersion(editor.state)) {
          if (!host) throw Error('Unexpected host version');
          send({ type: 'retry' });
          return;
        }
        const steps = packet.steps.map((step) => Step.fromJSON(editor.schema, step));
        apply(steps, host ? 2 : 1);
        if (host) send({ type: 'ack' });
      } else if (!host && waiting) {
        if (packet.type === 'ack') {
          const batch = sendableSteps(editor.state);
          if (!batch || !sent) throw Error('Missing edits');
          apply(batch.steps.slice(0, sent), id);
        }
        waiting = false;
        flush();
      }
    },
    stop() {
      stopped = true;
      editor.off('transaction', schedule);
      editor.unregisterPlugin('collab');
    },
  };
}

type Session = {
  editor: Editor;
  box: HTMLElement;
  joinCopy: (doc: JSONContent) => Editor;
  status: (label: string) => void;
  connected: () => void;
};
export function openSession({ editor, box, joinCopy, status, connected }: Session) {
  if (!window.RTCPeerConnection) throw Error('Browser does not support direct connections');
  const peer = new RTCPeerConnection({ iceServers: [] });
  let closed = false,
    live = false,
    joining = false;
  let sync: ReturnType<typeof synchronize> | undefined;
  const notice = document.createElement('p');
  const controls = document.createElement('div');
  const hint = document.createElement('p');
  hint.textContent =
    'Share the current tab with one trusted editor on a reachable local network. Both browsers keep a local copy, including comments, images and revision history in the tab. Page settings stay local. Exchange codes privately. They contain connection details.';
  box.replaceChildren(hint, controls, notice);
  const input = document.createElement('textarea'),
    output = document.createElement('textarea');
  output.readOnly = true;
  input.spellcheck = output.spellcheck = false;
  function stop(reason = '') {
    if (closed) return;
    closed = true;
    sync?.stop();
    peer.close();
    status(reason);
    if (!live && reason) {
      notice.textContent = reason;
      controls.replaceChildren();
    }
  }
  function failed() {
    stop('Link ended · check local edits');
  }
  function action(name: string, run: () => unknown) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = async () => {
      b.disabled = true;
      try {
        await run();
      } catch {
        notice.textContent = 'Could not connect. Check the code or start a new session.';
      } finally {
        b.disabled = false;
      }
    };
    controls.append(b);
  }
  function attach(channel: RTCDataChannel) {
    let buffer = '';
    function send(value: unknown) {
      const data = JSON.stringify(value);
      if (data.length > limit || channel.bufferedAmount > limit * 2) throw Error('Transfer too large');
      for (let i = 0; i < data.length;) {
        let end = Math.min(data.length, i + 8000);
        if (end < data.length && /[\ud800-\udbff]/.test(data[end - 1])) end--;
        channel.send((end === data.length ? '!' : '+') + data.slice(i, end));
        i = end;
      }
    }
    function start() {
      sync = synchronize(editor, !joining, send, failed);
      live = true;
      status('Live · Disconnect');
      connected();
    }
    channel.onopen = () => {
      if (joining || closed) return;
      try {
        const doc = editor.getJSON();
        checkDocument(doc);
        send({ type: 'start', doc });
        start();
      } catch {
        failed();
      }
    };
    channel.onmessage = (e) => {
      if (closed) return;
      try {
        if (typeof e.data !== 'string' || e.data.length > 8001 || buffer.length + e.data.length > limit + 1)
          throw Error();
        buffer += e.data.slice(1);
        if (e.data[0] !== '!') return;
        const packet = JSON.parse(buffer);
        buffer = '';
        if (!sync && joining && packet.type === 'start') {
          checkDocument(packet.doc);
          editor.schema.nodeFromJSON(packet.doc).check();
          editor = joinCopy(packet.doc);
          start();
        } else if (sync && ['steps', 'ack', 'retry'].includes(packet.type)) sync.receive(packet);
        else throw Error();
      } catch {
        failed();
      }
    };
    channel.onclose = () => stop('Session ended');
    channel.onerror = failed;
  }
  peer.onconnectionstatechange = () => {
    if (peer.connectionState === 'failed') failed();
  };
  async function localCode() {
    notice.textContent = 'Preparing a private connection…';
    await peer.setLocalDescription();
    if (peer.iceGatheringState !== 'complete')
      await new Promise<void>((resolve) => {
        peer.onicegatheringstatechange = () => {
          if (peer.iceGatheringState === 'complete') resolve();
        };
        setTimeout(resolve, 4000);
      });
    if (closed) return;
    output.value = JSON.stringify(peer.localDescription);
    output.setAttribute('aria-label', joining ? 'Reply code' : 'Invitation code');
    controls.replaceChildren(output);
    action(joining ? 'Copy reply' : 'Copy invitation', async () => {
      output.select();
      try {
        await navigator.clipboard.writeText(output.value);
        notice.textContent = 'Copied. Send it privately to the other editor.';
      } catch {
        notice.textContent = 'Use your copy shortcut on the selected code.';
      }
    });
    if (!joining) {
      input.placeholder = 'Paste reply code';
      controls.append(input);
      action('Connect', async () => {
        const response = JSON.parse(input.value.trim());
        if (response.type !== 'answer') throw Error();
        await peer.setRemoteDescription(response);
        notice.textContent = 'Connecting…';
      });
    }
    notice.textContent = joining
      ? 'Send the reply to the host. Leave this window open.'
      : 'Send the invitation, then paste the reply below.';
  }
  action('Invite an editor', () => {
    attach(peer.createDataChannel('writer'));
    controls.replaceChildren();
    return localCode();
  });
  input.placeholder = 'Paste invitation code';
  controls.append(input);
  action('Join as a new copy', async () => {
    const invitation = JSON.parse(input.value.trim());
    if (invitation.type !== 'offer') throw Error();
    joining = true;
    peer.ondatachannel = (e) => {
      if (!live && e.channel.label === 'writer') attach(e.channel);
    };
    await peer.setRemoteDescription(invitation);
    await localCode();
  });
  return { stop, isLive: () => live };
}
