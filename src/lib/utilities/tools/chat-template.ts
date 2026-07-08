import type { UtilityToolModule, UtilityPayload, UtilityResult } from '../types';
import { approximateTokens } from '../../tokenize';

// ── Chat template previewer ──────────────────────────────────────────────────
// Renders a list of chat messages into the exact prompt string each model
// family expects, with special/control tokens marked so the UI can highlight
// them. Purely local string assembly — no network, no model download.

export interface ChatMessage {
  role: string;
  content: string;
}

export type Segment = { type: 'text' | 'special'; value: string };

export interface RenderedTemplate {
  id: string;
  name: string;
  text: string;
  approxTokens: number;
  segments: Segment[];
  note?: string;
}

export interface ChatTemplateResult {
  messageCount: number;
  templates: RenderedTemplate[];
}

// A tiny segment builder so views can style control tokens distinctly.
class SegBuilder {
  private segs: Segment[] = [];
  special(v: string) { if (v) this.segs.push({ type: 'special', value: v }); return this; }
  text(v: string) { if (v) this.segs.push({ type: 'text', value: v }); return this; }
  build(): Segment[] {
    // Merge adjacent same-type segments for cleaner output.
    const out: Segment[] = [];
    for (const s of this.segs) {
      const last = out[out.length - 1];
      if (last && last.type === s.type) last.value += s.value;
      else out.push({ ...s });
    }
    return out;
  }
}

function segsToText(segs: Segment[]): string {
  return segs.map(s => s.value).join('');
}

function normalizeMessages(input: string): ChatMessage[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Input is not valid JSON. Paste a messages array or a {"messages":[…]} object.');
  }

  let rawList: unknown;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.messages)) rawList = obj.messages;
    else if (Array.isArray(obj.conversations)) {
      // ShareGPT shape → normalize from/value to role/content.
      rawList = (obj.conversations as Array<Record<string, unknown>>).map(m => ({
        role: m.from === 'gpt' ? 'assistant' : m.from === 'human' ? 'user' : String(m.from ?? 'user'),
        content: m.value,
      }));
    } else {
      throw new Error('Object has no "messages" or "conversations" array.');
    }
  } else {
    throw new Error('Expected a JSON array of messages.');
  }

  const list = rawList as Array<Record<string, unknown>>;
  return list.map((m, i) => {
    const role = typeof m.role === 'string' ? m.role : 'user';
    const content = typeof m.content === 'string'
      ? m.content
      : m.content == null ? '' : JSON.stringify(m.content);
    if (!['system', 'user', 'assistant', 'tool'].includes(role)) {
      // Keep unknown roles verbatim; templates map them to user where needed.
      void i;
    }
    return { role, content };
  });
}

// ── Per-family renderers ─────────────────────────────────────────────────────

function renderChatML(msgs: ChatMessage[]): Segment[] {
  const b = new SegBuilder();
  for (const m of msgs) {
    b.special('<|im_start|>').text(m.role + '\n' + m.content).special('<|im_end|>').text('\n');
  }
  b.special('<|im_start|>').text('assistant\n');
  return b.build();
}

function renderLlama3(msgs: ChatMessage[]): Segment[] {
  const b = new SegBuilder();
  b.special('<|begin_of_text|>');
  for (const m of msgs) {
    b.special('<|start_header_id|>').text(m.role).special('<|end_header_id|>')
      .text('\n\n' + m.content).special('<|eot_id|>');
  }
  b.special('<|start_header_id|>').text('assistant').special('<|end_header_id|>').text('\n\n');
  return b.build();
}

function renderMistral(msgs: ChatMessage[]): Segment[] {
  // Mistral has no system role: fold any system content into the first user turn.
  const b = new SegBuilder();
  b.special('<s>');
  const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n');
  let sysPending = sys;
  for (const m of msgs) {
    if (m.role === 'system') continue;
    if (m.role === 'assistant') {
      b.text(' ' + m.content).special('</s>');
    } else {
      const userContent = sysPending ? sysPending + '\n\n' + m.content : m.content;
      sysPending = '';
      b.special('[INST]').text(' ' + userContent + ' ').special('[/INST]');
    }
  }
  return b.build();
}

function renderGemma(msgs: ChatMessage[]): Segment[] {
  // Gemma uses user/model turns and no system role.
  const b = new SegBuilder();
  b.special('<bos>');
  const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n');
  let sysPending = sys;
  for (const m of msgs) {
    if (m.role === 'system') continue;
    const turnRole = m.role === 'assistant' ? 'model' : 'user';
    const content = turnRole === 'user' && sysPending ? sysPending + '\n\n' + m.content : m.content;
    if (turnRole === 'user') sysPending = '';
    b.special('<start_of_turn>').text(turnRole + '\n' + content).special('<end_of_turn>').text('\n');
  }
  b.special('<start_of_turn>').text('model\n');
  return b.build();
}

function renderAlpaca(msgs: ChatMessage[]): Segment[] {
  const b = new SegBuilder();
  const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n');
  const user = msgs.filter(m => m.role === 'user').map(m => m.content).join('\n');
  const assistant = msgs.filter(m => m.role === 'assistant').map(m => m.content).join('\n');
  const instruction = sys || 'Below is an instruction that describes a task. Write a response that appropriately completes the request.';
  b.text(instruction + '\n\n').special('### Instruction:\n').text(user + '\n\n').special('### Response:\n').text(assistant);
  return b.build();
}

const RENDERERS: { id: string; name: string; fn: (m: ChatMessage[]) => Segment[]; note?: string }[] = [
  { id: 'chatml',  name: 'ChatML (OpenAI / Qwen)', fn: renderChatML },
  { id: 'llama3',  name: 'Llama 3',                fn: renderLlama3 },
  { id: 'mistral', name: 'Mistral / Mixtral',      fn: renderMistral, note: 'No system role — system text folded into the first user turn.' },
  { id: 'gemma',   name: 'Gemma',                  fn: renderGemma,   note: 'Uses user/model turns; system text folded into the first user turn.' },
  { id: 'alpaca',  name: 'Alpaca',                 fn: renderAlpaca,  note: 'Flattens all turns into a single instruction/response block.' },
];

const chatTemplate: UtilityToolModule = {
  id: 'chat-template',
  name: 'Chat Template Previewer',
  category: 'llm',
  run(payload: UtilityPayload): UtilityResult {
    let msgs: ChatMessage[];
    try {
      msgs = normalizeMessages(payload.input);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
    if (msgs.length === 0) return { ok: false, error: 'No messages found in input.' };

    const templates: RenderedTemplate[] = RENDERERS.map(r => {
      const segments = r.fn(msgs);
      const text = segsToText(segments);
      return { id: r.id, name: r.name, text, approxTokens: approximateTokens(text), segments, note: r.note };
    });

    const data: ChatTemplateResult = { messageCount: msgs.length, templates };
    return { ok: true, data };
  },
};

export default chatTemplate;
