interface Env {
  CONVERTKIT_API_KEY?: string;
  CONVERTKIT_FORM_ID?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BYTES = 4096;
const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function error(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers });
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if ((origin !== null && origin !== new URL(request.url).origin) ||
      (site !== null && site !== 'same-origin')) {
    return error(403, 'forbidden', 'Use the subscription form on this site.');
  }
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return error(415, 'unsupported_media_type', 'Expected JSON.');
  }
  const tooLarge = () => error(413, 'too_large', 'Request too large.');
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return tooLarge();
  const reader = request.body?.getReader();
  let email: string;
  try {
    const buffer = new Uint8Array(MAX_BYTES);
    let used = 0;
    while (reader) {
      const { value, done } = await reader.read();
      if (done) break;
      if (used + value.byteLength > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      buffer.set(value, used);
      used += value.byteLength;
    }
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, used)));
    email = typeof body?.email === 'string' ? body.email.trim() : '';
  } catch {
    return error(400, 'bad_request', 'Invalid JSON.');
  } finally {
    reader?.releaseLock();
  }
  if (email.length > 254 || !EMAIL_RE.test(email)) return error(422, 'invalid_email', 'Invalid email.');

  const { CONVERTKIT_API_KEY: apiKey, CONVERTKIT_FORM_ID: formId } = env;
  if (!apiKey || !formId) return error(503, 'unavailable', 'Subscriptions unavailable.');
  try {
    const response = await fetch(`https://api.convertkit.com/v3/forms/${encodeURIComponent(formId)}/subscribe`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, email }),
    });
    if (response.ok) return Response.json({ ok: true }, { headers });
  } catch {
    // Do not log subscriber addresses, provider responses or credentials.
  }
  return error(502, 'upstream_error', 'Subscription service error.');
}
