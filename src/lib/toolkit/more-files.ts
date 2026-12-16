// Project and web files: licences, README badges, package.json, web app manifest and schema.org JSON-LD.
import { ToolError } from './define';

export const LICENSES = ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Unlicense', 'Apache-2.0'] as const;
export type License = (typeof LICENSES)[number];
export function licenseText(id: string, holder: string, year: string): string {
  const who = holder.trim() || '<copyright holder>';
  const y = year.trim() || String(new Date().getFullYear());
  const head = `Copyright (c) ${y} ${who}`;
  switch (id) {
    case 'MIT':
      return `MIT License\n\n${head}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n`;
    case 'ISC':
      return `ISC License\n\n${head}\n\nPermission to use, copy, modify, and/or distribute this software for any\npurpose with or without fee is hereby granted, provided that the above\ncopyright notice and this permission notice appear in all copies.\n\nTHE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH\nREGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND\nFITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,\nINDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM\nLOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR\nOTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR\nPERFORMANCE OF THIS SOFTWARE.\n`;
    case 'BSD-2-Clause':
      return `BSD 2-Clause License\n\n${head}\n\nRedistribution and use in source and binary forms, with or without\nmodification, are permitted provided that the following conditions are met:\n\n1. Redistributions of source code must retain the above copyright notice, this\n   list of conditions and the following disclaimer.\n\n2. Redistributions in binary form must reproduce the above copyright notice,\n   this list of conditions and the following disclaimer in the documentation\n   and/or other materials provided with the distribution.\n\nTHIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\nAND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\nIMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE\nDISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE\nFOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL\nDAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR\nSERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER\nCAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,\nOR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE\nOF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.\n`;
    case 'BSD-3-Clause':
      return `BSD 3-Clause License\n\n${head}\n\nRedistribution and use in source and binary forms, with or without\nmodification, are permitted provided that the following conditions are met:\n\n1. Redistributions of source code must retain the above copyright notice, this\n   list of conditions and the following disclaimer.\n\n2. Redistributions in binary form must reproduce the above copyright notice,\n   this list of conditions and the following disclaimer in the documentation\n   and/or other materials provided with the distribution.\n\n3. Neither the name of the copyright holder nor the names of its\n   contributors may be used to endorse or promote products derived from\n   this software without specific prior written permission.\n\nTHIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\nAND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\nIMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE\nDISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE\nFOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL\nDAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR\nSERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER\nCAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,\nOR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE\nOF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.\n`;
    case 'Unlicense':
      return `This is free and unencumbered software released into the public domain.\n\nAnyone is free to copy, modify, publish, use, compile, sell, or\ndistribute this software, either in source code form or as a compiled\nbinary, for any purpose, commercial or non-commercial, and by any\nmeans.\n\nIn jurisdictions that recognize copyright laws, the author or authors\nof this software dedicate any and all copyright interest in the\nsoftware to the public domain. We make this dedication for the benefit\nof the public at large and to the detriment of our heirs and\nsuccessors. We intend this dedication to be an overt act of\nrelinquishment in perpetuity of all present and future rights to this\nsoftware under copyright law.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,\nEXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF\nMERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.\nIN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR\nOTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,\nARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR\nOTHER DEALINGS IN THE SOFTWARE.\n\nFor more information, please refer to <https://unlicense.org>\n`;
    case 'Apache-2.0':
      return `Apache License, Version 2.0 — notice to put at the top of each source file\n(the full licence text is at https://www.apache.org/licenses/LICENSE-2.0.txt and belongs in a LICENSE file)\n\n${head}\n\nLicensed under the Apache License, Version 2.0 (the "License");\nyou may not use this file except in compliance with the License.\nYou may obtain a copy of the License at\n\n    http://www.apache.org/licenses/LICENSE-2.0\n\nUnless required by applicable law or agreed to in writing, software\ndistributed under the License is distributed on an "AS IS" BASIS,\nWITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.\nSee the License for the specific language governing permissions and\nlimitations under the License.\n`;
  }
  throw new ToolError('Unknown licence.');
}

// ── Badges (shields.io) ──
const enc = (s: string) => encodeURIComponent(s.trim()).replace(/-/g, '--').replace(/_/g, '__').replace(/%20/g, '_');
export type BadgeKind = 'static' | 'npm' | 'license' | 'github-stars' | 'github-ci' | 'downloads';
export function badge(kind: BadgeKind, a: { label: string; message: string; color: string; repo: string; pkg: string; workflow: string; style: string; link: string }): { url: string; markdown: string; html: string } {
  const need = (v: string, what: string) => {
    if (!v.trim()) throw new ToolError(`Enter ${what}.`);
    return v.trim();
  };
  const repoOk = (r: string) => (/^[\w.-]+\/[\w.-]+$/.test(r.trim()) ? r.trim() : (() => { throw new ToolError('The repository must look like "owner/name".'); })());
  const q = `?style=${a.style || 'flat'}`;
  let path: string, alt: string;
  switch (kind) {
    case 'static':
      path = `badge/${enc(need(a.label, 'a label'))}-${enc(need(a.message, 'a message'))}-${(a.color || 'blue').replace(/^#/, '')}`;
      alt = `${a.label}: ${a.message}`;
      break;
    case 'npm':
      path = `npm/v/${need(a.pkg, 'a package name')}`;
      alt = 'npm version';
      break;
    case 'downloads':
      path = `npm/dm/${need(a.pkg, 'a package name')}`;
      alt = 'npm downloads';
      break;
    case 'license':
      path = `github/license/${repoOk(a.repo)}`;
      alt = 'License';
      break;
    case 'github-stars':
      path = `github/stars/${repoOk(a.repo)}`;
      alt = 'GitHub stars';
      break;
    case 'github-ci':
      path = `github/actions/workflow/status/${repoOk(a.repo)}/${need(a.workflow, 'a workflow file name, for example ci.yml')}`;
      alt = 'Build status';
      break;
  }
  const url = `https://img.shields.io/${path}${q}`;
  const img = `![${alt}](${url})`;
  const link = a.link.trim();
  return { url, markdown: link ? `[${img}](${link})` : img, html: link ? `<a href="${link}"><img src="${url}" alt="${alt}"></a>` : `<img src="${url}" alt="${alt}">` };
}

// ── package.json ──
export function packageJson(a: { name: string; version: string; description: string; license: string; type: string; main: string; author: string; repo: string; keywords: string; scripts: string; node: string }): string {
  if (!/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(a.name.trim())) throw new ToolError('Package names must be lowercase, with no spaces; letters, digits, dots, dashes and underscores (an @scope/ prefix is allowed).');
  if (!/^\d+\.\d+\.\d+(-[\w.]+)?(\+[\w.]+)?$/.test(a.version.trim())) throw new ToolError('The version must look like 1.0.0 (semantic versioning).');
  const scripts: Record<string, string> = {};
  for (const line of a.scripts.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const i = line.indexOf('=');
    if (i < 1) throw new ToolError(`Write each script as name=command. Problem line: "${line}"`);
    scripts[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const o: Record<string, unknown> = { name: a.name.trim(), version: a.version.trim() };
  if (a.description.trim()) o.description = a.description.trim();
  if (a.type) o.type = a.type;
  if (a.main.trim()) o.main = a.main.trim();
  if (Object.keys(scripts).length) o.scripts = scripts;
  const kw = a.keywords.split(',').map((k) => k.trim()).filter(Boolean);
  if (kw.length) o.keywords = kw;
  if (a.author.trim()) o.author = a.author.trim();
  if (a.license.trim()) o.license = a.license.trim();
  if (a.repo.trim()) o.repository = { type: 'git', url: /^(https?:|git\+|git@)/.test(a.repo.trim()) ? a.repo.trim() : `git+https://github.com/${a.repo.trim()}.git` };
  if (a.node.trim()) o.engines = { node: a.node.trim() };
  return JSON.stringify(o, null, 2) + '\n';
}

// ── Web app manifest ──
export function manifest(a: { name: string; short: string; start: string; display: string; theme: string; background: string; lang: string; description: string; icons: string }): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  if (!a.name.trim()) throw new ToolError('Enter the app name.');
  if (!hex.test(a.theme.trim()) || !hex.test(a.background.trim())) throw new ToolError('Colours must be hex values such as #1a73e8.');
  const icons = a.icons.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(\S+)\s+(\d+)x(\d+)(?:\s+(maskable))?$/.exec(l);
    if (!m) throw new ToolError(`Write each icon as "path WIDTHxHEIGHT" (add "maskable" if it is). Problem line: "${l}"`);
    const ext = m[1].split('.').pop()!.toLowerCase();
    return { src: m[1], sizes: `${m[2]}x${m[3]}`, type: ext === 'svg' ? 'image/svg+xml' : ext === 'webp' ? 'image/webp' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png', ...(m[4] ? { purpose: 'maskable' } : {}) };
  });
  const o: Record<string, unknown> = { name: a.name.trim(), short_name: (a.short.trim() || a.name.trim()).slice(0, 12), start_url: a.start.trim() || '/', display: a.display, theme_color: a.theme.trim(), background_color: a.background.trim() };
  if (a.lang.trim()) o.lang = a.lang.trim();
  if (a.description.trim()) o.description = a.description.trim();
  if (icons.length) o.icons = icons;
  return JSON.stringify(o, null, 2) + '\n';
}

// ── schema.org JSON-LD ──
export const SCHEMA_TYPES = ['Article', 'FAQPage', 'Product', 'Organization', 'LocalBusiness', 'Event', 'Recipe', 'BreadcrumbList', 'Person', 'WebSite'] as const;
const req = (v: string | undefined, what: string) => {
  if (!(v ?? '').trim()) throw new ToolError(`${what} is required for this type.`);
  return (v ?? '').trim();
};
const iso = (v: string, what: string) => {
  if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?/.test(v.trim())) throw new ToolError(`${what} must be a date such as 2026-03-01 or 2026-03-01T19:30.`);
  return v.trim().replace(' ', 'T');
};
/** Lines of "label | value" or "question | answer", for the list-like fields. */
const pairs = (s: string, what: string): [string, string][] => s.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const i = l.indexOf('|');
  if (i < 1 || !l.slice(i + 1).trim()) throw new ToolError(`Write each ${what} on one line as "first part | second part". Problem line: "${l}"`);
  return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
});
export function jsonLd(type: string, f: Record<string, string>): string {
  const ctx = { '@context': 'https://schema.org' };
  let o: Record<string, unknown>;
  switch (type) {
    case 'Article':
      o = { '@type': 'Article', headline: req(f.name, 'The headline'), ...(f.image && { image: [f.image.trim()] }), datePublished: iso(req(f.date, 'The publish date'), 'The publish date'), author: { '@type': 'Person', name: req(f.author, 'The author') }, ...(f.description && { description: f.description.trim() }), ...(f.url && { mainEntityOfPage: f.url.trim() }) };
      break;
    case 'FAQPage':
      o = { '@type': 'FAQPage', mainEntity: pairs(req(f.list, 'At least one question'), 'question').map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
      break;
    case 'Product':
      o = { '@type': 'Product', name: req(f.name, 'The product name'), ...(f.image && { image: [f.image.trim()] }), ...(f.description && { description: f.description.trim() }), ...(f.brand && { brand: { '@type': 'Brand', name: f.brand.trim() } }), ...(f.price && { offers: { '@type': 'Offer', price: (() => { if (!/^\d+(\.\d{1,2})?$/.test(f.price.trim())) throw new ToolError('The price must be a plain number such as 19.99.'); return f.price.trim(); })(), priceCurrency: (f.currency || 'USD').trim().toUpperCase(), availability: 'https://schema.org/InStock', ...(f.url && { url: f.url.trim() }) } }) };
      break;
    case 'Organization':
      o = { '@type': 'Organization', name: req(f.name, 'The organisation name'), ...(f.url && { url: f.url.trim() }), ...(f.image && { logo: f.image.trim() }), ...(f.list && { sameAs: f.list.split('\n').map((s) => s.trim()).filter(Boolean) }) };
      break;
    case 'LocalBusiness':
      o = { '@type': 'LocalBusiness', name: req(f.name, 'The business name'), ...(f.image && { image: f.image.trim() }), ...(f.url && { url: f.url.trim() }), ...(f.phone && { telephone: f.phone.trim() }), ...(f.address && { address: { '@type': 'PostalAddress', streetAddress: f.address.trim() } }), ...(f.hours && { openingHours: f.hours.split('\n').map((s) => s.trim()).filter(Boolean) }) };
      break;
    case 'Event':
      o = { '@type': 'Event', name: req(f.name, 'The event name'), startDate: iso(req(f.date, 'The start date'), 'The start date'), ...(f.end && { endDate: iso(f.end, 'The end date') }), ...(f.address && { location: { '@type': 'Place', name: (f.place || f.address).trim(), address: f.address.trim() } }), ...(f.description && { description: f.description.trim() }), ...(f.url && { url: f.url.trim() }) };
      break;
    case 'Recipe':
      o = { '@type': 'Recipe', name: req(f.name, 'The recipe name'), ...(f.image && { image: [f.image.trim()] }), ...(f.author && { author: { '@type': 'Person', name: f.author.trim() } }), ...(f.description && { description: f.description.trim() }), recipeIngredient: req(f.list, 'The ingredients (one per line)').split('\n').map((s) => s.trim()).filter(Boolean), ...(f.steps && { recipeInstructions: f.steps.split('\n').map((s) => s.trim()).filter(Boolean).map((t) => ({ '@type': 'HowToStep', text: t })) }) };
      break;
    case 'BreadcrumbList':
      o = { '@type': 'BreadcrumbList', itemListElement: pairs(req(f.list, 'At least one page'), 'breadcrumb (name | address)').map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) };
      break;
    case 'Person':
      o = { '@type': 'Person', name: req(f.name, 'The name'), ...(f.url && { url: f.url.trim() }), ...(f.image && { image: f.image.trim() }), ...(f.description && { jobTitle: f.description.trim() }), ...(f.list && { sameAs: f.list.split('\n').map((s) => s.trim()).filter(Boolean) }) };
      break;
    case 'WebSite':
      o = { '@type': 'WebSite', name: req(f.name, 'The site name'), url: req(f.url, 'The site address'), ...(f.search && { potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: f.search.trim() }, 'query-input': 'required name=search_term_string' } }) };
      break;
    default:
      throw new ToolError('Unknown schema type.');
  }
  return `<script type="application/ld+json">\n${JSON.stringify({ ...ctx, ...o }, null, 2)}\n</script>`;
}
