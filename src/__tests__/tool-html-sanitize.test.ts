// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import DOMPurify from 'dompurify';

// Mirrors the options ToolView.svelte uses for tool previews.
const clean = (h: string) => DOMPurify.sanitize(h, { USE_PROFILES: { html: true, svg: true, svgFilters: true }, FORCE_BODY: true });

describe('tool preview sanitising', () => {
  it('strips scripts, handlers and javascript: URLs', () => {
    const out = clean('<img src=x onerror="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">x</a><svg onload="alert(1)"><circle r="2"/></svg>');
    expect(out).not.toMatch(/onerror|onload|<script|javascript:/i);
    expect(out).toContain('<circle');
  });
  it('keeps inline styles and a leading style element', () => {
    const out = clean('<style>.a{color:red}</style><div style="padding:4px">ok</div>');
    expect(out).toContain('style="padding:4px"');
    expect(out).toContain('<style>');
  });
});
