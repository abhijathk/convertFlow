// Create the worker inside an opaque origin, not the site's storage origin.
// The private channel queues messages until the sandbox finishes loading.
export function pythonSandbox(source: string) {
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = 'Isolated Python runtime';
  frame.sandbox.add('allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  const channel = new MessageChannel();
  const port = channel.port1;
  let closed = false;
  const timer = setTimeout(() => {
    if (!closed) port.dispatchEvent(new MessageEvent('message', {
      data: { type: 'fatal', text: 'Python sandbox failed to start.' }
    }));
  }, 30000);
  port.addEventListener('message', () => clearTimeout(timer), { once: true });
  frame.srcdoc = `<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; worker-src blob:; script-src 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net/pyodide/; connect-src https://cdn.jsdelivr.net/pyodide/">
    <script>
    addEventListener('message', function start(event) {
      if (event.source !== parent || !event.ports[0]) return;
      removeEventListener('message', start);
      const port = event.ports[0];
      const fail = e => port.postMessage({ type: 'fatal', text: e?.message || 'Isolated runtime unavailable.' });
      try {
        const url = URL.createObjectURL(new Blob([event.data], {type:'text/javascript'}));
        const worker = new Worker(url);
        worker.addEventListener('message', () => URL.revokeObjectURL(url), {once:true});
        worker.onerror = fail;
        worker.onmessage = e => port.postMessage(e.data);
        port.onmessage = e => worker.postMessage(e.data);
        port.postMessage({ type:'ready' });
      } catch (error) { fail(error); }
    });
    <\/script>`;
  frame.onload = () => {
    frame.onload = null;
    if (!closed) frame.contentWindow?.postMessage(source, '*', [channel.port2]);
  };
  document.body.append(frame);
  return {
    port,
    postMessage: (message: unknown, transfer: Transferable[] = []) => port.postMessage(message, transfer),
    terminate() {
      closed = true;
      clearTimeout(timer);
      port.close();
      frame.remove();
    }
  };
}
