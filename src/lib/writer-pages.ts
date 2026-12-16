// Page furniture lives outside ProseMirror so it never enters clipboard or undo history.
export function pageView(article: HTMLElement, stats: HTMLElement, onPages: (ranges: number[][]) => void) {
  const rules = document.createElement('style'),
    layer = document.createElement('div');
  const scroller = article.closest('main')!;
  layer.id = 'paperLayer';
  layer.setAttribute('aria-hidden', 'true');
  article.append(layer);
  document.head.append(rules);
  let frame = 0,
    starts = [0];
  function position() {
    if (article.classList.contains('pageless')) {
      stats.textContent = 'Pageless';
      return;
    }
    const offset = scroller.scrollTop / (Number(article.style.zoom) || 1);
    const visible = starts.filter((y) => y <= offset + scroller.clientHeight * 0.4).length;
    stats.textContent = 'Page ' + Math.max(1, visible) + ' of ' + starts.length;
  }
  function layout() {
    frame = 0;
    const root = article.querySelector<HTMLElement>('.tiptap');
    if (!root || !article.clientWidth) return;
    // Measuring without gaps temporarily shortens the scroller. Preserve the visible page.
    const scrollTop = scroller.scrollTop;
    rules.textContent = '';
    layer.replaceChildren();
    starts = [0];
    if (article.classList.contains('pageless')) {
      onPages([[0, article.clientHeight]]);
      position();
      return;
    }
    const h = parseFloat(article.style.getPropertyValue('--paper-height'));
    const style = getComputedStyle(root),
      margin = parseFloat(style.paddingTop),
      lower = parseFloat(style.paddingBottom);
    const gap = 20;
    let top = 0,
      shift = 0;
    const css: string[] = [];
    if (Number(style.columnCount) <= 1 || style.columnCount === 'auto') {
      const nodes = Array.from(root.children) as HTMLElement[];
      const origin = root.getBoundingClientRect().top,
        zoom = Number(article.style.zoom) || 1;
      for (const [i, node] of nodes.entries()) {
        const y = (node.getBoundingClientRect().top - origin) / zoom + shift;
        const manual = node.hasAttribute('data-page-break');
        const force = node.dataset.breakBefore === 'true' && i > 0;
        const next = node.dataset.keepNext === 'true' ? nodes[i + 1]?.offsetHeight || 0 : 0;
        if (!manual && !force && y + node.offsetHeight + next <= top + h - lower + 1) continue;
        // Keep paragraphs together. A single oversize block gets a taller sheet.
        if (!manual && node.offsetHeight > h - margin - lower) continue;
        const bottom = Math.max(top + h, y + lower);
        const delta = bottom + gap + margin - y;
        if (manual) css.push('#body .tiptap>:nth-child(' + (i + 1) + '){height:' + delta + 'px;margin:0;border:0}');
        else {
          const previous = parseFloat(getComputedStyle(nodes[i - 1] || node).marginBottom) || 0;
          const own = parseFloat(getComputedStyle(node).marginTop) || 0;
          css.push('#body .tiptap>:nth-child(' + (i + 1) + '){margin-top:' + (Math.max(own, previous) + delta) + 'px}');
        }
        shift += delta - (manual ? node.offsetHeight : 0);
        top = bottom + gap;
        starts.push(top);
      }
    }
    const height = Math.max(top + h, root.scrollHeight + shift);
    css.push('#body .tiptap{min-height:' + height + 'px}');
    rules.textContent = '@media screen{' + css.join('') + '}';
    const header = document.getElementById('pageHeader')!,
      footer = document.getElementById('pageFooter')!;
    const numeral = article.dataset.numerals;
    const formatter = new Intl.NumberFormat('en', {
      useGrouping: false,
      numberingSystem:
        numeral === 'Arabic-Indic'
          ? 'arab'
          : numeral === 'Eastern Arabic-Indic'
            ? 'arabext'
            : numeral === 'Devanagari'
              ? 'deva'
              : 'latn',
    });
    const frag = document.createDocumentFragment();
    for (const [i, start] of starts.entries()) {
      const bottom = (starts[i + 1] || height + gap) - gap;
      if (i) {
        const strip = document.createElement('div');
        strip.className = 'pageGap';
        strip.style.top = start - gap + 'px';
        frag.append(strip);
      }
      if (article.dataset.border === 'true') {
        const border = document.createElement('div');
        border.className = 'sheet-border';
        border.style.top = start + 14 + 'px';
        border.style.height = bottom - start - 28 + 'px';
        frag.append(border);
      }
      const even = i % 2 === 1 && article.dataset.even === 'true';
      const first = i === 0 && article.dataset.first === 'true';
      for (const [text, pos] of [
        [first ? header.dataset.first : even ? header.dataset.even : header.textContent, start + (Number(article.dataset.headerTop) ? Number(article.dataset.headerTop) * 96 : margin * 0.35)],
        [
          first
            ? footer.dataset.first
            : (even ? footer.dataset.even || '' : footer.textContent) +
              (footer.dataset.numbered === 'true'
                ? '   ' + formatter.format(i + (Number(article.dataset.start) || 1))
                : ''),
          bottom - (Number(article.dataset.footerBottom) ? Number(article.dataset.footerBottom) * 96 + 14 : lower * 0.55),
        ],
      ] as const) {
        if (!text) continue;
        const node = document.createElement('div');
        node.className = 'pageLabel';
        node.style.top = pos + 'px';
        if (pos > start + h / 2) node.style.textAlign = 'right';
        node.textContent = text;
        frag.append(node);
      }
    }
    layer.append(frag);
    onPages(starts.map((start, i) => [start, (starts[i + 1] ?? height + gap) - gap - start]));
    scroller.scrollTop = scrollTop;
    position();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(layout);
  }
  scroller.addEventListener('scroll', position, { passive: true });
  article.addEventListener('load', schedule, true);
  let width = 0;
  const observer = new ResizeObserver(() => {
    if (width !== article.clientWidth) {
      width = article.clientWidth;
      schedule();
    }
  });
  observer.observe(article);
  document.fonts.ready.then(schedule);
  return schedule;
}
