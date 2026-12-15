// Writing aids for Writer: readability statistics, a word goal, the emoji list, and QR codes.
// Pure functions where possible, so they are unit-tested; the editor wires them to its ribbon.

export interface Readability {
  words: number;
  sentences: number;
  readingMinutes: number;
  speakingMinutes: number;
  /** Flesch reading ease, 0 (very hard) to 100 (very easy). */
  ease: number;
  /** Flesch–Kincaid US school grade. */
  grade: number;
  averageSentence: number;
  longSentences: number;
  passive: number;
  band: string;
}

/** A vowel-group estimate of an English word's syllables. */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  let count = 0;
  let prev = false;
  for (const c of w) {
    const v = 'aeiouy'.includes(c);
    if (v && !prev) count++;
    prev = v;
  }
  if (w.endsWith('e') && !w.endsWith('le') && count > 1) count--;
  return Math.max(1, count);
}

const BE = /^(is|are|was|were|be|been|being|am)$/i;
const IRREGULAR = /^(done|made|given|taken|written|seen|known|shown|built|sent|held|found|told|paid|chosen|broken|spoken)$/i;
const isParticiple = (w: string) => {
  const t = w.replace(/[^a-z]/gi, '');
  return t.length > 3 && (/ed$/i.test(t) || IRREGULAR.test(t));
};

export function readability(text: string): Readability {
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const sentenceList = text.split(/[.!?\n]+/).filter((s) => /[\p{L}\p{N}]/u.test(s));
  const n = words.length;
  const sentences = Math.max(sentenceList.length, n ? 1 : 0);
  const syl = words.reduce((s, w) => s + syllables(w), 0);
  const wps = sentences ? n / sentences : 0;
  const spw = n ? syl / n : 0;
  const ease = n ? Math.min(100, Math.max(0, 206.835 - 1.015 * wps - 84.6 * spw)) : 0;
  const grade = n ? Math.max(0, 0.39 * wps + 11.8 * spw - 15.59) : 0;
  const round = (v: number) => Math.round(v * 10) / 10;
  let passive = 0;
  for (let i = 0; i + 1 < words.length; i++) if (BE.test(words[i].replace(/[^a-z]/gi, '')) && isParticiple(words[i + 1])) passive++;
  const band = !n
    ? ''
    : ease >= 80
      ? 'very easy'
      : ease >= 60
        ? 'plain English'
        : ease >= 50
          ? 'fairly difficult'
          : ease >= 30
            ? 'difficult'
            : 'very difficult';
  return {
    words: n,
    sentences,
    readingMinutes: round(n / 238),
    speakingMinutes: round(n / 140),
    ease: Math.round(ease),
    grade: round(grade),
    averageSentence: round(wps),
    longSentences: sentenceList.filter((s) => s.trim().split(/\s+/).length > 25).length,
    passive,
    band,
  };
}

export function minutesLabel(m: number): string {
  return m < 1 ? Math.round(m * 60) + ' sec' : m.toFixed(1) + ' min';
}

/** "412 of 500 words (82%) ✓" for a goal, or the plain count when none is set. */
export function goalLabel(words: number, goal: number): string {
  if (!goal) return words + (words === 1 ? ' word' : ' words');
  const pct = Math.min(100, Math.floor((words * 100) / goal));
  return `${words} of ${goal} words (${pct}%)${words >= goal ? ' ✓' : ''}`;
}

export const EMOJI: [string, string[]][] = [
  ['Smileys', '😀 😃 😄 😁 😆 😅 😂 🙂 😉 😊 😇 😍 🤩 😘 😋 😜 🤔 🤨 😐 😶 🙄 😏 😴 😎 🤓 😕 😟 😮 😢 😭 😱 😡 🥳 🤗 🤝 👍 👎 👏 🙌 🙏 💪 👋 ✌️ 👌 👀'.split(' ')],
  ['Symbols', '✅ ❌ ⚠️ ❗ ❓ 💡 ⭐ 🌟 ✨ 🔥 💯 ❤️ 💔 💙 💚 💛 💜 🖤 ✔️ ☑️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ ➡️ ⬅️ ⬆️ ⬇️ 🔁 🔄 ➕ ➖ ✖️ ➗ ♻️ 🆕 🆗 🔒 🔓 🔑'.split(' ')],
  ['Work', '📌 📍 📎 📏 📐 ✏️ 📝 📄 📃 📑 📊 📈 📉 🗂️ 📁 📅 📆 🗓️ ⏰ ⏳ ⌛ 📧 ✉️ 📨 📞 💬 🗨️ 💼 🏢 🎯 🚀 🏆 🎉 🎁 🧠 🔍 🔗 🖥️ 💻 📱 ⚙️ 🛠️ 🧪 📚'.split(' ')],
  ['Nature & food', '☀️ 🌤️ ⛅ 🌧️ ⛈️ ❄️ 🌈 🌙 🌍 🌱 🌳 🌸 🌻 🍀 🍁 🐶 🐱 🐻 🐼 🦊 🐝 🦋 🐟 🍎 🍌 🍇 🍓 🥑 🥕 🍞 🧀 🍕 🍔 🍰 ☕ 🍵 🥤'.split(' ')],
  ['Travel', '🚗 🚌 🚆 ✈️ 🚲 🛵 🚢 🏠 🏡 🏫 🏥 🏖️ ⛰️ 🗺️ 🧭 🎒 🧳 🏁 🚩'.split(' ')],
];

/** A QR code as an SVG string (square modules, four-module quiet zone). */
export async function qrSvg(text: string): Promise<string> {
  const QR = await import('qrcode');
  const code = QR.create(text, { errorCorrectionLevel: 'M' });
  const n = code.modules.size;
  const quiet = 4;
  const cells: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.modules.get(x, y)) cells.push(`M${x + quiet} ${y + quiet}h1v1h-1z`);
  const side = n + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="#fff"/><path d="${cells.join('')}" fill="#000"/></svg>`;
}

/** PNG data URL of a QR code, `px` pixels wide. */
export async function qrDataUrl(text: string, px = 360): Promise<string> {
  const svg = await qrSvg(text);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, px, px);
  return canvas.toDataURL('image/png');
}
