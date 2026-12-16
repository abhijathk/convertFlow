import type { JSONContent } from '@tiptap/core';
import { paperTwips } from './writer-paper';
import { cleanSheet, styleId, type StyleDef } from './writer-styles';
import { NUMBER_FORMATS } from './writer-lists';
import {
  FootnoteReferenceRun,
  EndnoteReferenceRun,
  CommentRangeStart,
  CommentRangeEnd,
  CommentReference,
  Header,
  UnderlineType,
  BorderStyle,
  HeightRule,
  TableLayoutType,
  Footer,
  PageNumber,
  PageBreak,
  AlignmentType,
  InsertedTextRun,
  LineNumberRestartFormat,
  DeletedTextRun,
  type ParagraphChild,
  type ICommentOptions,
  Document,
  ExternalHyperlink,
  ImageRun,
  TextWrappingType,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

type Layout = {
  privateExport?: boolean;
  paper: string;
  landscape: boolean;
  margin: number;
  bottomMargin?: number;
  leftMargin?: number;
  rightMargin?: number;
  header?: string;
  footer?: string;
  headerTop?: number;
  footerBottom?: number;
  numbered?: boolean;
  columns?: number;
  startNumber?: number;
  pageBorder?: boolean;
  differentFirst?: boolean;
  differentEven?: boolean;
  evenHeader?: string;
  evenFooter?: string;
  firstHeader?: string;
  firstFooter?: string;
  design?: string;
  lineNumbers?: boolean;
  paperColor?: string;
  styles?: Record<string, unknown>;
  props?: Record<string, string>;
  tableStyles?: Record<string, { header: string; band: string; border: string }>;
};

function textRun(node: JSONContent, id: number, hideAuthor = false) {
  const mark = (name: string) => node.marks?.find((m) => m.type === name);
  const style = mark('textStyle')?.attrs;
  const color = style?.color;
  const rgb = color?.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
  const change = mark('revision')?.attrs;
  const effect = mark('typography')?.attrs;
  const underline =
    effect?.decoration === 'Double underline'
      ? UnderlineType.DOUBLE
      : effect?.decoration === 'Dotted underline'
        ? UnderlineType.DOTTED
        : effect?.decoration === 'Wavy underline'
          ? UnderlineType.WAVE
          : undefined;
  const opts = {
    smallCaps: effect?.caps === 'Small caps' || undefined,
    allCaps: effect?.caps === 'All caps' || undefined,
    doubleStrike: effect?.decoration === 'Double strikethrough' || undefined,
    characterSpacing: effect?.tracking ? Math.round(effect.tracking * 20) : undefined,
    emboss: effect?.effect === 'Emboss' || undefined,
    imprint: effect?.effect === 'Engrave' || undefined,
    vanish: effect?.hidden || undefined,
    shading: effect?.shading ? { fill: effect.shade.slice(1) } : undefined,
    border: effect?.border ? { style: BorderStyle.SINGLE, size: 4 } : undefined,
    superScript: mark('script')?.attrs?.position === 'sup',
    subScript: mark('script')?.attrs?.position === 'sub',
    text: node.text || '',
    break: node.type === 'hardBreak' ? 1 : 0,
    bold: !!mark('bold'),
    italics: !!mark('italic'),
    strike: !!mark('strike'),
    underline: underline
      ? { type: underline, color: effect?.decorationColor?.slice(1) }
      : mark('underline')
        ? {}
        : undefined,
    highlight: mark('highlight') ? ('yellow' as const) : undefined,
    font: style?.fontFamily,
    size: style?.fontSize?.endsWith('pt') ? Math.round(parseFloat(style.fontSize) * 2) : undefined,
    color: rgb
      ? rgb
          .slice(1)
          .map((c: string) => Number(c).toString(16).padStart(2, '0'))
          .join('')
      : color?.match(/^#[0-9a-f]{6}$/i)
        ? color.slice(1)
        : undefined,
    style: mark('link') ? 'Hyperlink' : mark('charStyle')?.attrs?.name ? styleId(mark('charStyle')!.attrs!.name) : undefined,
  };
  if (change) {
    const rev = {
      ...opts,
      id,
      author: hideAuthor ? 'Writer' : change.author || 'Writer',
      date: change.date || new Date().toISOString(),
    };
    return change.kind === 'insert' ? new InsertedTextRun(rev) : new DeletedTextRun(rev);
  }
  const run = new TextRun(opts);
  const link = mark('link')?.attrs?.href;
  return /^(https?:\/\/|mailto:)/i.test(link) ? new ExternalHyperlink({ link, children: [run] }) : run;
}

/** A picture's border for Word: a custom border, or the "Simple" frame. Other frames (shadow, rounded) have no Word equivalent here. */
function outline(attrs: Record<string, unknown> = {}) {
  const color = /^#[0-9a-f]{6}$/i.test(String(attrs.borderColor)) ? String(attrs.borderColor) : attrs.frame === 'Simple' ? '#283747' : '';
  if (!color) return undefined;
  const pt = Number(attrs.borderWidth) || 1.5;
  return { type: 'solidFill', solidFillType: 'rgb', value: color.slice(1).toUpperCase(), width: Math.round(pt * 12700) } as const;
}
export async function wordBlob(doc: JSONContent, page: Layout) {
  let changeId = 0;
  const notes: ICommentOptions[] = [];
  function runs(nodes: JSONContent[]) {
    const children: ParagraphChild[] = [];
    let active: string | undefined;
    function finish() {
      if (active) children.push(new CommentRangeEnd(notes.length - 1), new CommentReference(notes.length - 1));
      active = undefined;
    }
    for (const node of nodes) {
      const attrs = node.marks?.find((m) => m.type === 'comment')?.attrs;
      if (active !== attrs?.key) {
        finish();
        if (attrs?.key) {
          active = attrs.key;
          children.push(new CommentRangeStart(notes.length));
          notes.push({
            id: notes.length,
            author: 'Writer',
            resolved: attrs.resolved,
            children: [
              new Paragraph(attrs.note),
              ...(attrs.replies || []).map((reply: string) => new Paragraph(reply)),
            ],
          });
        }
      }
      if (node.type === 'noteReference') {
        const Run = node.attrs?.kind === 'endnote' ? EndnoteReferenceRun : FootnoteReferenceRun;
        children.push(new Run({ children: [new Paragraph(node.attrs?.note || '')] }));
      } else children.push(textRun(node, changeId++, page.privateExport));
    }
    finish();
    return children;
  }
  const [width, height] = paperTwips(page.paper);
  const margin = Math.round(page.margin * 1440),
    left = Math.round((page.leftMargin ?? page.margin) * 1440),
    right = Math.round((page.rightMargin ?? page.margin) * 1440);
  const columns = page.columns || 1;
  const available = (((page.landscape ? height : width) - left - right) / 15 - (columns - 1) * 36) / columns;
  const config: Array<{
    reference: string;
    levels: { level: number; format: 'decimal'; text: string; start: number }[];
  }> = [];
  async function blocks(nodes: JSONContent[] = [], depth = 0): Promise<(Paragraph | Table)[]> {
    const result: (Paragraph | Table)[] = [];
    for (const node of nodes) {
      const content = node.content || [];
      if (node.type === 'pageBreak') {
        result.push(new Paragraph({ children: [new PageBreak()] }));
      } else if (node.type === 'table') {
        const rows: TableRow[] = [];
        for (const row of content) {
          const cells: TableCell[] = [];
          for (const cell of row.content || []) {
            const children = await blocks(cell.content);
            if (!(children.at(-1) instanceof Paragraph)) children.push(new Paragraph(''));
            const custom = page.tableStyles?.[String(node.attrs?.look).replace(/^style:/, '')];
            const fill =
              cell.attrs?.shade?.slice(1) ||
              (custom && (rows.length === 0 ? custom.header.slice(1) : rows.length % 2 === 0 ? undefined : custom.band.slice(1))) ||
              (node.attrs?.look === 'bands' && rows.length % 2
                ? 'E2EDF7'
                : node.attrs?.look === 'ledger' && !cells.length
                  ? 'F9EACD'
                  : undefined);
            cells.push(
              new TableCell({
                children,
                columnSpan: cell.attrs?.colspan,
                rowSpan: cell.attrs?.rowspan,
                shading: fill ? { fill } : undefined,
                verticalAlign: cell.attrs?.vertical === 'middle' ? 'center' : cell.attrs?.vertical,
              }),
            );
          }
          rows.push(
            new TableRow({
              children: cells,
              tableHeader: row.content?.every((c) => c.type === 'tableHeader') || undefined,
              height: row.attrs?.height ? { value: Math.round(row.attrs.height * 20), rule: HeightRule.ATLEAST } : undefined,
            }),
          );
        }
        const t = node.attrs ?? {};
        const custom = page.tableStyles?.[String(t.look).replace(/^style:/, '')];
        const colour = (t.borderColor || custom?.border || '').slice(1) || undefined;
        const edge = t.borderColor || t.borderWidth || custom ? { style: BorderStyle.SINGLE, size: Math.round((t.borderWidth || 1) * 8), color: colour ?? 'AAAAAA' } : undefined;
        const widths = (content[0]?.content ?? []).flatMap((c: JSONContent) => (c.attrs?.colwidth as number[] | null) ?? [0]);
        const sized = widths.length > 0 && widths.every((w) => w > 0);
        const pad = Math.round((t.margins ?? 6) * 20);
        result.push(
          new Table({
            rows,
            width: sized ? { size: widths.reduce((a, b) => a + b, 0) * 15, type: WidthType.DXA } : t.fit === 'contents' ? { size: 0, type: WidthType.AUTO } : { size: 100, type: WidthType.PERCENTAGE },
            columnWidths: sized ? widths.map((w) => w * 15) : undefined,
            layout: t.fit === 'fixed' || sized ? TableLayoutType.FIXED : TableLayoutType.AUTOFIT,
            margins: { top: pad / 2, bottom: pad / 2, left: pad, right: pad },
            borders: edge ? { top: edge, bottom: edge, left: edge, right: edge, insideHorizontal: edge, insideVertical: edge } : undefined,
          }),
        );
      } else if (node.type === 'image') {
        const src = node.attrs?.src || '';
        const type = /^data:image\/svg\+xml[;,]/i.test(src) ? 'svg' : src.match(/^data:image\/(png|jpeg|gif|webp);base64,/i)?.[1].toLowerCase();
        if (!type) throw Error('Unsupported image');
        const img = new Image();
        img.src = src;
        await img.decode();
        const wrap = node.attrs?.wrap;
        const floating = wrap === 'left' || wrap === 'right';
        const w = Math.min(available * (floating ? 0.6 : 1), Number(node.attrs?.width) || img.naturalWidth),
          h = (w * img.naturalHeight) / img.naturalWidth;
        let data = src;
        if (type === 'webp' || type === 'svg') {
          const canvas = document.createElement('canvas');
          const scale = type === 'svg' ? 2 : 1; // shapes are vector: draw them at twice the size so they stay crisp
          canvas.width = img.naturalWidth * scale;
          canvas.height = img.naturalHeight * scale;
          canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
          data = canvas.toDataURL();
        }
        result.push(
          new Paragraph({
            alignment: wrap === 'center' ? AlignmentType.CENTER : undefined,
            children: [
              new ImageRun({
                type: type === 'jpeg' ? 'jpg' : type === 'webp' || type === 'svg' ? 'png' : type,
                data,
                transformation: {
                  width: w,
                  height: h,
                  rotation: node.attrs?.rotation || undefined,
                  flip: node.attrs?.flipH || node.attrs?.flipV ? { horizontal: !!node.attrs.flipH, vertical: !!node.attrs.flipV } : undefined,
                },
                outline: outline(node.attrs),
                floating: floating
                  ? {
                      horizontalPosition: { relative: 'column', align: wrap },
                      verticalPosition: { relative: 'paragraph', offset: 0 },
                      allowOverlap: false,
                      wrap: { type: TextWrappingType.SQUARE },
                      margins: {
                        top: 0,
                        bottom: 76200,
                        left: wrap === 'right' ? 114300 : 0,
                        right: wrap === 'left' ? 114300 : 0,
                      },
                    }
                  : undefined,
                altText: {
                  name: node.attrs?.alt || 'Picture',
                  title: node.attrs?.alt || '',
                  description: node.attrs?.alt || '',
                },
              }),
            ],
          }),
        );
      } else if (node.type === 'orderedList' || node.type === 'bulletList') {
        const level = Math.min(depth, 8);
        const reference = 'list' + config.length;
        const ordered = node.type === 'orderedList';
        const kind = NUMBER_FORMATS[node.attrs?.format as string] ?? NUMBER_FORMATS.decimal;
        const wordFormat = { decimal: LevelFormat.DECIMAL, decimalZero: LevelFormat.DECIMAL_ZERO, lowerLetter: LevelFormat.LOWER_LETTER, upperLetter: LevelFormat.UPPER_LETTER, lowerRoman: LevelFormat.LOWER_ROMAN, upperRoman: LevelFormat.UPPER_ROMAN }[kind.word as 'decimal'];
        if (ordered)
          config.push({
            reference,
            levels: [
              { level, format: wordFormat, text: '%' + (level + 1) + kind.suffix, start: node.attrs?.start || 1 },
            ],
          });
        for (const item of content) {
          const [first, ...rest] = item.content || [];
          result.push(
            new Paragraph({
              children: runs(first?.content || []),
              numbering: ordered ? { level, reference } : undefined,
              bullet: ordered ? undefined : { level },
            }),
          );
          result.push(...(await blocks(rest, depth + 1)));
        }
      } else if (node.type === 'contentControl') {
        // Word content controls need a full structured-document tag; the content itself is kept as ordinary blocks.
        result.push(...(await blocks(content, depth)));
      } else if (node.type === 'textBox') {
        // A text box is a single bordered cell, which every Word processor draws the same way.
        const edge = { style: BorderStyle.SINGLE, size: 6, color: '768192' };
        const inner = await blocks(content, depth);
        result.push(
          new Table({
            width: { size: 70, type: WidthType.PERCENTAGE },
            alignment: node.attrs?.float === 'right' ? AlignmentType.RIGHT : AlignmentType.LEFT,
            borders: { top: edge, bottom: edge, left: edge, right: edge, insideHorizontal: edge, insideVertical: edge },
            rows: [new TableRow({ children: [new TableCell({ children: inner.length ? (inner as Paragraph[]) : [new Paragraph('')] })] })],
          }),
        );
      } else if (node.type === 'signatureLine') {
        result.push(
          new Paragraph({ children: [new TextRun({ text: '\u00d7 ' + '_'.repeat(36) })], spacing: { before: 480 } }),
          new Paragraph({ children: [new TextRun({ text: node.attrs?.signer || 'Signer', size: 18 })] }),
          ...(node.attrs?.role ? [new Paragraph({ children: [new TextRun({ text: node.attrs.role, size: 18 })] })] : []),
        );
      } else if (node.type === 'taskList') {
        // Tick boxes as plain characters, so every Word processor shows them the same way.
        for (const item of content) {
          const [first, ...rest] = item.content || [];
          result.push(
            new Paragraph({
              children: [new TextRun((item.attrs?.checked ? '\u2611 ' : '\u2610 ')), ...runs(first?.content || [])],
              indent: { left: Math.min(depth, 8) * 360 },
            }),
          );
          result.push(...(await blocks(rest, depth + 1)));
        }
      } else if (node.type === 'blockquote' || node.type === 'referenceList') {
        result.push(...(await blocks(content, depth)));
      } else {
        const align = node.attrs?.textAlign,
          block = node.attrs?.blockStyle;
        result.push(
          new Paragraph({
            children: runs(content),
            style: node.attrs?.pstyle ? styleId(node.attrs.pstyle) : undefined,
            outlineLevel: /^Level [1-9]$/.test(String(block?.outlineLevel)) ? Number(String(block.outlineLevel).slice(-1)) - 1 : undefined,
            keepNext: block?.keepNext,
            keepLines: block?.keepLines,
            widowControl: block?.widows,
            pageBreakBefore: block?.pageBefore,
            bidirectional: block?.direction === 'Right to left' || undefined,
            shading: block?.background ? { fill: block.fill.slice(1) } : undefined,
            indent:
              node.attrs?.indent || node.attrs?.rightIndent || block?.firstLine
                ? {
                    left: Math.round((node.attrs?.indent || 0) * 360),
                    right: Math.round((node.attrs?.rightIndent || 0) * 360),
                    firstLine: block?.firstLine > 0 ? Math.round(block.firstLine * 20) : undefined,
                    hanging: block?.firstLine < 0 ? -Math.round(block.firstLine * 20) : undefined,
                  }
                : undefined,
            spacing:
              node.attrs?.spacing || block
                ? {
                    line: node.attrs?.spacing ? Math.round(node.attrs.spacing * 240) : undefined,
                    before: block ? block.before * 20 : undefined,
                    after: block ? block.after * 20 : undefined,
                  }
                : undefined,
            alignment: align === 'justify' ? 'both' : align || undefined,
            heading: node.type === 'heading' ? (('Heading' + node.attrs?.level) as 'Heading1') : undefined,
            thematicBreak: node.type === 'horizontalRule',
          }),
        );
      }
    }
    return result;
  }
  const children = await blocks(doc.content);
  const size = { width, height, orientation: page.landscape ? ('landscape' as const) : ('portrait' as const) };
  const border = { style: BorderStyle.SINGLE, size: 8, color: '768192', space: 12 };
  const headers =
    page.header || page.differentFirst || page.differentEven
      ? {
          even: page.differentEven ? new Header({ children: [new Paragraph(page.evenHeader || '')] }) : undefined,
          default: new Header({ children: [new Paragraph(page.header || '')] }),
          first: page.differentFirst ? new Header({ children: [new Paragraph(page.firstHeader || '')] }) : undefined,
        }
      : undefined;
  function footer(text: string | undefined, numbered?: boolean) {
    return new Footer({
      children: [
        new Paragraph({
          alignment: 'right',
          children: [
            new TextRun(text || ''),
            ...(numbered ? [new TextRun({ children: ['  ', PageNumber.CURRENT] })] : []),
          ],
        }),
      ],
    });
  }
  const footers =
    page.footer || page.numbered || page.differentFirst || page.differentEven
      ? {
          first: page.differentFirst ? footer(page.firstFooter) : undefined,
          default: footer(page.footer, page.numbered),
          even: page.differentEven ? footer(page.evenFooter, page.numbered) : undefined,
        }
      : undefined;
  return Packer.toBlob(
    new Document({
      creator: page.props?.author || 'convertFlow Writer',
      title: page.props?.title || undefined,
      subject: page.props?.subject || undefined,
      keywords: page.props?.keywords || undefined,
      background: /^#[0-9a-f]{6}$/i.test(page.paperColor ?? '') && page.paperColor!.toLowerCase() !== '#ffffff' ? { color: page.paperColor!.slice(1) } : undefined,
      evenAndOddHeaderAndFooters: page.differentEven,
      comments: notes.length ? { children: notes } : undefined,
      numbering: { config },
      styles: wordStyles(page.styles),
      sections: [
        {
          children,
          headers,
          footers,
          properties: {
            titlePage: page.differentFirst || undefined,
            column: { count: columns, space: 540 },
            lineNumbers: page.lineNumbers ? { countBy: 1, restart: LineNumberRestartFormat.CONTINUOUS } : undefined,
            page: {
              size,
              pageNumbers: page.startNumber ? { start: page.startNumber } : undefined,
              borders: page.pageBorder
                ? { pageBorderTop: border, pageBorderLeft: border, pageBorderBottom: border, pageBorderRight: border }
                : undefined,
              margin: { top: margin, right, bottom: Math.round((page.bottomMargin ?? page.margin) * 1440), left, header: page.headerTop ? Math.round(page.headerTop * 1440) : undefined, footer: page.footerBottom ? Math.round(page.footerBottom * 1440) : undefined },
            },
          },
        },
      ],
    }),
  );
}

const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED } as const;
function runOf(d: StyleDef) {
  return {
    font: d.font,
    size: d.size ? Math.round(d.size * 2) : undefined,
    color: d.color?.slice(1),
    bold: d.bold || undefined,
    italics: d.italic || undefined,
    underline: d.underline ? {} : undefined,
  };
}
/** The named styles of a draft as Word styles, so they survive a round trip into Word. */
function wordStyles(raw: Record<string, unknown> | undefined) {
  const sheet = Object.values(cleanSheet(raw));
  if (!sheet.length) return undefined;
  return {
    paragraphStyles: sheet
      .filter((d) => d.kind === 'paragraph')
      .map((d) => ({
        id: styleId(d.name),
        name: d.name,
        basedOn: 'Normal',
        quickFormat: true,
        run: runOf(d),
        paragraph: {
          alignment: d.align ? ALIGN[d.align] : undefined,
          spacing: {
            before: d.before !== undefined ? Math.round(d.before * 20) : undefined,
            after: d.after !== undefined ? Math.round(d.after * 20) : undefined,
            line: d.lineHeight ? Math.round(d.lineHeight * 240) : undefined,
          },
          indent: d.firstLine ? { firstLine: d.firstLine > 0 ? Math.round(d.firstLine * 20) : undefined, hanging: d.firstLine < 0 ? Math.round(-d.firstLine * 20) : undefined } : undefined,
          keepNext: d.keepNext || undefined,
        },
      })),
    characterStyles: sheet.filter((d) => d.kind === 'character').map((d) => ({ id: styleId(d.name), name: d.name, basedOn: 'DefaultParagraphFont', run: runOf(d) })),
  };
}
