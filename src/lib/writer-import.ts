import { paperFromTwips } from './writer-paper';
import JSZip from 'jszip';
import type { JSONContent } from '@tiptap/core';

const namespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const attr = (e: Element | undefined, key = 'val') => e?.getAttributeNS(namespace, key);
const first = (e: Element | Document | undefined, key: string) => e?.getElementsByTagNameNS(namespace, key)[0];
const children = (e: Element, key: string) => Array.from(e.children).filter((node) => node.localName === key);
const text = (e: Element | Document | undefined) =>
  Array.from(e?.getElementsByTagNameNS(namespace, 't') || [])
    .map((t) => t.textContent)
    .join('');

// Read the WordprocessingML subset produced by Writer. Other producers use the general importer.
export async function readWriterFile(buffer: ArrayBuffer) {
  const zip = await JSZip.loadAsync(buffer);
  async function xml(path: string) {
    const part = zip.file(path);
    if (!part) return;
    const doc = new DOMParser().parseFromString(await part.async('string'), 'application/xml');
    if (doc.querySelector('parsererror')) throw Error('Invalid Word XML');
    return doc;
  }
  const core = await xml('docProps/core.xml');
  if (core?.getElementsByTagNameNS('*', 'creator')[0]?.textContent !== 'convertFlow Writer') return;
  const doc = await xml('word/document.xml'),
    body = first(doc, 'body');
  if (!body) return;
  const notes = await xml('word/comments.xml'),
    links = await xml('word/_rels/document.xml.rels');
  const relationships = new Map(
    Array.from(links?.getElementsByTagNameNS('*', 'Relationship') || []).map((l) => [
      l.getAttribute('Id'),
      l.getAttribute('Target'),
    ]),
  );
  const noteText = new Map<string, string>();
  for (const kind of ['footnote', 'endnote']) {
    const source = await xml('word/' + kind + 's.xml');
    for (const note of Array.from(source?.getElementsByTagNameNS(namespace, kind) || [])) {
      noteText.set(kind + attr(note, 'id'), text(note));
    }
  }
  const resolved = new Set(
    Array.from((await xml('word/commentsExtended.xml'))?.getElementsByTagNameNS('*', 'commentEx') || [])
      .filter((c) => ['1', 'true'].includes(c.getAttribute('w15:done') || ''))
      .map((c) => c.getAttribute('w15:paraId'))
      .filter(Boolean),
  );
  const comments = new Map(
    Array.from(notes?.getElementsByTagNameNS(namespace, 'comment') || []).map((c) => [
      attr(c, 'id'),
      {
        note: text(first(c, 'p')),
        replies: children(c, 'p').slice(1).map(text),
        resolved: resolved.has(first(c, 'p')?.getAttribute('w14:paraId') || ''),
      },
    ]),
  );
  const section = first(body, 'sectPr'),
    size = first(section, 'pgSz');
  async function furniture(kind: 'header' | 'footer', variant: 'first' | 'default' | 'even') {
    const reference = Array.from(section?.getElementsByTagNameNS(namespace, kind + 'Reference') || []).find(
      (el) => attr(el, 'type') === variant,
    );
    const target = relationships.get(reference?.getAttribute('r:id') || '');
    if (target && /^(header|footer)\d+\.xml$/.test(target)) return xml('word/' + target);
  }
  const footer = await furniture('footer', 'default');
  const edge = (side: string) =>
    Math.max(0.25, Math.min(2, Number(attr(first(section, 'pgMar'), side) || 1440) / 1440)) || 1;
  const layout = {
    bottomMargin: edge('bottom'),
    leftMargin: edge('left'),
    rightMargin: edge('right'),
    paper: paperFromTwips(Number(attr(size, 'w')), Number(attr(size, 'h'))),
    landscape: attr(size, 'orient') === 'landscape',
    margin: Math.max(0.25, Math.min(2, Number(attr(first(section, 'pgMar'), 'top') || 1440) / 1440)) || 1,
    columns: Math.min(3, Math.max(1, Number(attr(first(section, 'cols'), 'num')) || 1)),
    startNumber: Math.min(9999, Math.max(1, Number(attr(first(section, 'pgNumType'), 'start')) || 1)),
    differentEven: !!first(await xml('word/settings.xml'), 'evenAndOddHeaders'),
    evenHeader: text(await furniture('header', 'even')),
    evenFooter: text(await furniture('footer', 'even')).trimEnd(),
    differentFirst: !!first(section, 'titlePg'),
    pageBorder: !!first(section, 'pgBorders'),
    firstHeader: text(await furniture('header', 'first')),
    firstFooter: text(await furniture('footer', 'first')),
    header: text(await furniture('header', 'default')),
    footer: text(footer).trimEnd(),
    numbered: !!first(footer, 'instrText')?.textContent?.includes('PAGE'),
  };
  type Marks = NonNullable<JSONContent['marks']>;
  let comment: string | null | undefined;
  function inline(parent: Element, marks: Marks = []): JSONContent[] {
    const result: JSONContent[] = [];
    for (const child of Array.from(parent.children)) {
      const type = child.localName;
      if (type === 'commentRangeStart') comment = attr(child, 'id');
      if (type === 'commentRangeEnd') comment = null;
      if (type === 'ins' || type === 'del') {
        const attrs = {
          kind: type === 'ins' ? 'insert' : 'delete',
          key: crypto.randomUUID(),
          author: attr(child, 'author'),
          date: attr(child, 'date'),
        };
        result.push(...inline(child, [...marks, { type: 'revision', attrs }]));
      }
      if (type === 'hyperlink') {
        const href = relationships.get(child.getAttribute('r:id'));
        result.push(
          ...inline(
            child,
            href && /^(https?:\/\/|mailto:)/i.test(href) ? [...marks, { type: 'link', attrs: { href } }] : marks,
          ),
        );
      }
      if (type !== 'r') continue;
      const styles = [...marks],
        rPr = first(child, 'rPr');
      if (comment && comments.has(comment))
        styles.push({ type: 'comment', attrs: { ...comments.get(comment), key: comment } });
      for (const [tag, mark] of [
        ['b', 'bold'],
        ['i', 'italic'],
        ['strike', 'strike'],
        ['u', 'underline'],
        ['highlight', 'highlight'],
      ]) {
        const prop = first(rPr, tag);
        if (prop && !['false', '0', 'none'].includes(attr(prop) || '')) styles.push({ type: mark });
      }
      const enabled = (tag: string) => !!first(rPr, tag) && !['0', 'false'].includes(attr(first(rPr, tag)) || '');
      const underline = first(rPr, 'u'),
        line = attr(underline),
        shade = attr(first(rPr, 'shd'), 'fill');
      const extra: Record<string, unknown> = {};
      if (enabled('smallCaps')) extra.caps = 'Small caps';
      if (enabled('caps')) extra.caps = 'All caps';
      if (enabled('dstrike')) extra.decoration = 'Double strikethrough';
      if (line && ['double', 'dotted', 'wave'].includes(line)) {
        extra.decoration = (line === 'double' ? 'Double' : line === 'wave' ? 'Wavy' : 'Dotted') + ' underline';
        extra.decorationColor = '#' + (attr(underline, 'color') || '222222');
        const index = styles.findIndex((m) => m.type === 'underline');
        if (index !== -1) styles.splice(index, 1);
      }
      if (enabled('emboss') || enabled('imprint')) extra.effect = enabled('emboss') ? 'Emboss' : 'Engrave';
      if (enabled('vanish')) extra.hidden = true;
      if (first(rPr, 'bdr')) extra.border = true;
      if (first(rPr, 'spacing')) extra.tracking = Number(attr(first(rPr, 'spacing'))) / 20;
      if (shade && /^[0-9a-f]{6}$/i.test(shade)) {
        extra.shading = true;
        extra.shade = '#' + shade;
      }
      if (Object.keys(extra).length) styles.push({ type: 'typography', attrs: extra });
      const position = attr(first(rPr, 'vertAlign'));
      if (position) styles.push({ type: 'script', attrs: { position: position === 'subscript' ? 'sub' : 'sup' } });
      const pt = Number(attr(first(rPr, 'sz'))) / 2,
        font = attr(first(rPr, 'rFonts'), 'ascii'),
        color = attr(first(rPr, 'color'));
      if (pt || font || color)
        styles.push({
          type: 'textStyle',
          attrs: {
            fontSize: pt ? pt + 'pt' : null,
            fontFamily: font && /^[\w -]+$/.test(font) ? font : null,
            color: color && /^[\da-f]{6}$/i.test(color) ? '#' + color : null,
          },
        });
      for (const leaf of Array.from(child.children)) {
        if (['t', 'delText'].includes(leaf.localName) && leaf.textContent)
          result.push({ type: 'text', text: leaf.textContent, marks: styles });
        if (leaf.localName === 'footnoteReference' || leaf.localName === 'endnoteReference') {
          const kind = leaf.localName.replace('Reference', '');
          result.push({ type: 'noteReference', attrs: { kind, note: noteText.get(kind + attr(leaf, 'id')) || '' } });
        }
        if (leaf.localName === 'br') result.push({ type: 'hardBreak' });
      }
    }
    return result;
  }
  async function blocks(parent: Element) {
    const content: JSONContent[] = [];
    for (const child of Array.from(parent.children)) {
      if (child.localName === 'tbl') {
        const rows: JSONContent[] = [];
        const spans = new Map<number, JSONContent>();
        for (const row of children(child, 'tr')) {
          const cells: JSONContent[] = [];
          const header = !!first(first(row, 'trPr'), 'tblHeader');
          let col = 0;
          for (const cell of children(row, 'tc')) {
            const props = first(cell, 'tcPr');
            const colspan = Math.max(1, Math.min(1000, Number(attr(first(props, 'gridSpan'))) || 1));
            const merge = first(props, 'vMerge');
            const prior = spans.get(col);
            if (merge && attr(merge) !== 'restart' && prior?.attrs) {
              prior.attrs.rowspan++;
            } else {
              const fill = attr(first(props, 'shd'), 'fill'),
                vertical = attr(first(props, 'vAlign'));
              const node = {
                type: header ? 'tableHeader' : 'tableCell',
                attrs: {
                  colspan,
                  rowspan: 1,
                  vertical: vertical === 'center' ? 'middle' : vertical === 'bottom' ? 'bottom' : 'top',
                  shade: fill && /^[0-9a-f]{6}$/i.test(fill) ? '#' + fill : null,
                },
                content: await blocks(cell),
              };
              if (merge) spans.set(col, node);
              else spans.delete(col);
              cells.push(node);
            }
            col += colspan;
          }
          rows.push({ type: 'tableRow', content: cells });
        }
        content.push({ type: 'table', content: rows });
      }
      if (child.localName !== 'p') continue;
      if (attr(first(child, 'br'), 'type') === 'page') {
        content.push({ type: 'pageBreak' });
        continue;
      }
      const picture = child.getElementsByTagNameNS('*', 'blip')[0];
      if (picture) {
        const path = relationships.get(picture.getAttribute('r:embed'));
        if (!path || !/^media\/[\w.-]+\.(png|jpg|jpeg|gif)$/i.test(path)) throw Error('Unknown picture');
        const data = await zip.file('word/' + path)?.async('base64');
        if (!data) throw Error('Missing picture');
        const align = child
          .getElementsByTagNameNS('*', 'positionH')[0]
          ?.getElementsByTagNameNS('*', 'align')[0]?.textContent;
        content.push({
          type: 'image',
          attrs: {
            wrap: align === 'left' || align === 'right' ? align : 'inline',
            alt: child.getElementsByTagNameNS('*', 'docPr')[0]?.getAttribute('descr') || '',
            width:
              Math.round(Number(child.getElementsByTagNameNS('*', 'extent')[0]?.getAttribute('cx')) / 9525) || null,
            src: 'data:image/' + path.split('.').pop()?.replace('jpg', 'jpeg') + ';base64,' + data,
          },
        });
        continue;
      }
      const props = first(child, 'pPr');
      const level = attr(first(props, 'pStyle'))?.match(/^Heading([1-6])$/)?.[1];
      const align = attr(first(props, 'jc'));
      const line = Number(attr(first(props, 'spacing'), 'line'));
      const spacing = first(props, 'spacing'),
        ind = first(props, 'ind');
      const before = attr(spacing, 'before'),
        after = attr(spacing, 'after');
      const firstLine = (Number(attr(ind, 'firstLine') ?? 0) - Number(attr(ind, 'hanging') ?? 0)) / 20;
      const blockStyle =
        before != null || after != null || firstLine || first(props, 'bidi')
          ? {
              before: Number(before ?? 0) / 20,
              after: Number(after ?? 0) / 20,
              firstLine,
              direction: first(props, 'bidi') ? 'Right to left' : 'Auto',
              keepNext: !!first(props, 'keepNext'),
              keepLines: !!first(props, 'keepLines'),
              widows: !['0', 'false'].includes(attr(first(props, 'widowControl')) || ''),
              pageBefore: !!first(props, 'pageBreakBefore'),
            }
          : null;
      const attrs = {
        blockStyle,
        level: Number(level) || 1,
        textAlign: align === 'both' ? 'justify' : align,
        rightIndent: Number(attr(ind, 'right')) / 360 || 0,
        indent: Number(attr(first(props, 'ind'), 'left')) / 360 || 0,
        spacing: line ? line / 240 : null,
      };
      const paragraph = { type: level ? 'heading' : 'paragraph', attrs, content: inline(child) };
      const num = attr(first(props, 'numId'));
      if (num) {
        const type = num === '1' ? 'bulletList' : 'orderedList';
        if (content.at(-1)?.type !== type) content.push({ type, content: [] });
        content.at(-1)!.content!.push({ type: 'listItem', content: [paragraph] });
      } else content.push(paragraph);
    }
    return content;
  }
  return { layout, body: { type: 'doc', content: await blocks(body) } };
}
