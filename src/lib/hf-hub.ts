export const HF_TOKEN_KEY = 'dataprep:hf-token';

// The Hugging Face token is a write credential, so it is kept for this browser tab session only
// (sessionStorage), never in localStorage. Older builds saved it in localStorage: drop that copy.
function store(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try { return typeof globalThis[kind] === 'undefined' ? null : globalThis[kind]; } catch { return null; }
}
export function loadHfToken(): string {
  const local = store('localStorage'), session = store('sessionStorage');
  try {
    const legacy = local?.getItem(HF_TOKEN_KEY);
    if (legacy !== null && legacy !== undefined) {
      local!.removeItem(HF_TOKEN_KEY);
      if (legacy && !session?.getItem(HF_TOKEN_KEY)) session?.setItem(HF_TOKEN_KEY, legacy);
    }
    return session?.getItem(HF_TOKEN_KEY) ?? '';
  } catch { return ''; }
}
export function saveHfToken(token: string, remember: boolean) {
  try {
    store('localStorage')?.removeItem(HF_TOKEN_KEY);
    if (remember && token) store('sessionStorage')?.setItem(HF_TOKEN_KEY, token);
    else store('sessionStorage')?.removeItem(HF_TOKEN_KEY);
  } catch { /* storage unavailable */ }
}
export function clearHfToken() { saveHfToken('', false); }

function sanitize(msg: string): string {
  return msg
    .replace(/hf_[A-Za-z0-9]{20,}/g, 'hf_***')
    .replace(/Bearer\s+\S+/gi, 'Bearer ***')
    .replace(/Authorization:\s*\S+/gi, 'Authorization: ***');
}

export interface HfPushOptions {
  token: string;
  repo: string;
  fileName: string;
  content: string;
  private: boolean;
}

export interface HfPushResult {
  ok: boolean;
  repoUrl: string;
  error?: string;
}

export async function pushToHfHub(opts: HfPushOptions): Promise<HfPushResult> {
  const { token, repo, fileName, content, private: isPrivate } = opts;
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  // 1. Create or ensure repo exists
  const createRes = await fetch('https://huggingface.co/api/repos/create', {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'dataset', name: repo, private: isPrivate }),
  });
  if (!createRes.ok && createRes.status !== 409) {
    const msg = await createRes.text().catch(() => String(createRes.status));
    throw new Error(`Create repo failed (${createRes.status}): ${sanitize(msg)}`);
  }

  // 2. Commit the file via the commit API (base64 payload, works for text files)
  const b64 = btoa(unescape(encodeURIComponent(content)));
  const commitBody = {
    commit_message: `Upload ${fileName} via convertFlow`,
    operations: [
      {
        key: fileName,
        type: 'addOrUpdate',
        encoding: 'base64',
        content: b64,
      },
    ],
  };
  const commitRes = await fetch(
    `https://huggingface.co/api/datasets/${encodeURIComponent(repo)}/commit/main`,
    { method: 'POST', headers, body: JSON.stringify(commitBody) },
  );
  if (!commitRes.ok) {
    const msg = await commitRes.text().catch(() => String(commitRes.status));
    throw new Error(`Commit failed (${commitRes.status}): ${sanitize(msg)}`);
  }

  return { ok: true, repoUrl: `https://huggingface.co/datasets/${repo}` };
}
