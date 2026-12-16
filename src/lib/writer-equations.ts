// Equation tools for Writer: the structure galleries (fraction, script, radical, integral, large operator,
// bracket, function, accent, limit and log, operator, matrix), conversion between Unicode and LaTeX, plain-text
// wrapping, and the equation options. Equations are LaTeX shown with KaTeX, so every structure here is checked
// against KaTeX in the tests.

export interface Structure {
  name: string;
  latex: string;
}
const S = (name: string, latex: string): Structure => ({ name, latex });
const matrix = (kind: string, rows: number, cols: number, fill: (r: number, c: number) => string) =>
  `\\begin{${kind}}` + Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => fill(r, c)).join('&')).join('\\\\') + `\\end{${kind}}`;

export const STRUCTURES: Record<string, Structure[]> = {
  Fraction: [S('Stacked fraction', '\\frac{a}{b}'), S('Small fraction', '\\tfrac{a}{b}'), S('Skewed fraction', '{}^{a}\\!/_{b}'), S('Differential', '\\frac{dy}{dx}'), S('Partial differential', '\\frac{\\partial y}{\\partial x}'), S('Pi over 2', '\\frac{\\pi}{2}'), S('Continued fraction', 'a_0+\\cfrac{1}{a_1+\\cfrac{1}{a_2}}')],
  Script: [S('Superscript', 'x^{2}'), S('Subscript', 'x_{i}'), S('Subscript and superscript', 'x_{i}^{2}'), S('Left sub-superscript', '{}_{i}^{2}x'), S('Exponential', 'e^{-x^{2}}'), S('Index', 'x_{i,j}')],
  Radical: [S('Square root', '\\sqrt{x}'), S('Degree root', '\\sqrt[n]{x}'), S('Cube root', '\\sqrt[3]{x}'), S('Quadratic formula', 'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}')],
  Integral: [S('Integral', '\\int f(x)\\,dx'), S('Integral with limits', '\\int_{a}^{b} f(x)\\,dx'), S('Double integral', '\\iint_{D} f\\,dA'), S('Triple integral', '\\iiint_{V} f\\,dV'), S('Contour integral', '\\oint_{C} f\\,dz'), S('Improper integral', '\\int_{-\\infty}^{\\infty} e^{-x^{2}}\\,dx')],
  'Large operator': [S('Sum', '\\sum_{i=1}^{n} x_i'), S('Sum over a set', '\\sum_{k\\in K} a_k'), S('Product', '\\prod_{i=1}^{n} x_i'), S('Coproduct', '\\coprod_{i=1}^{n} X_i'), S('Union', '\\bigcup_{i=1}^{n} A_i'), S('Intersection', '\\bigcap_{i=1}^{n} A_i'), S('Logical or', '\\bigvee_{i=1}^{n} p_i'), S('Logical and', '\\bigwedge_{i=1}^{n} p_i')],
  Bracket: [S('Parentheses', '\\left(x+y\\right)'), S('Square brackets', '\\left[x+y\\right]'), S('Braces', '\\left\\{x+y\\right\\}'), S('Angle brackets', '\\left\\langle x,y\\right\\rangle'), S('Absolute value', '\\left|x\\right|'), S('Norm', '\\left\\|x\\right\\|'), S('Floor', '\\lfloor x\\rfloor'), S('Ceiling', '\\lceil x\\rceil'), S('Cases', '\\begin{cases}a&\\text{if }x>0\\\\b&\\text{otherwise}\\end{cases}'), S('Binomial', '\\binom{n}{k}')],
  Function: ['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan'].map((f) => S(f, `\\${f}(x)`)),
  Accent: [S('Hat', '\\hat{x}'), S('Bar', '\\bar{x}'), S('Tilde', '\\tilde{x}'), S('Dot', '\\dot{x}'), S('Double dot', '\\ddot{x}'), S('Vector', '\\vec{v}'), S('Overline', '\\overline{AB}'), S('Underline', '\\underline{x}'), S('Over brace', '\\overbrace{a+b}^{n}'), S('Under brace', '\\underbrace{a+b}_{n}')],
  'Limit and log': [S('Limit', '\\lim_{x\\to 0} f(x)'), S('Limit at infinity', '\\lim_{n\\to\\infty} a_n'), S('Maximum', '\\max_{x} f(x)'), S('Minimum', '\\min_{x} f(x)'), S('Natural log', '\\ln x'), S('Log', '\\log x'), S('Log with base', '\\log_{b} x'), S('Exponential function', '\\exp(x)')],
  Operator: [S('Arrow with text', '\\xrightarrow{\\text{yields}}'), S('Defined as', '\\overset{\\text{def}}{=}'), S('Colon equals', ':='), S('Implies', 'p\\implies q'), S('If and only if', 'p\\iff q'), S('Equivalent', 'a\\equiv b'), S('Approximately', 'a\\approx b'), S('Plus or minus', 'a\\pm b'), S('Therefore', '\\therefore')],
  Matrix: [
    S('Empty 2 × 2', matrix('bmatrix', 2, 2, () => '\\ ')),
    S('2 × 2 matrix', matrix('bmatrix', 2, 2, (r, c) => 'abcd'[r * 2 + c])),
    S('3 × 3 matrix', matrix('bmatrix', 3, 3, (r, c) => `a_{${r + 1}${c + 1}}`)),
    S('Parenthesised 2 × 2', matrix('pmatrix', 2, 2, (r, c) => 'abcd'[r * 2 + c])),
    S('Determinant', matrix('vmatrix', 2, 2, (r, c) => 'abcd'[r * 2 + c])),
    S('Identity 3 × 3', matrix('bmatrix', 3, 3, (r, c) => (r === c ? '1' : '0'))),
    S('Column vector', matrix('pmatrix', 3, 1, (r) => `x_{${r + 1}}`)),
    S('Row vector', matrix('bmatrix', 1, 3, (_, c) => `x_{${c + 1}}`)),
  ],
};
export const STRUCTURE_GROUPS = Object.keys(STRUCTURES);

// ── Unicode ⇄ LaTeX ──
const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', leq: '≤', geq: '≥', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝', infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', in: '∈', notin: '∉', subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇', cup: '∪', cap: '∩', emptyset: '∅',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⟹', iff: '⟺', therefore: '∴', because: '∵', degree: '°', ldots: '…', cdots: '⋯', sum: '∑', prod: '∏', int: '∫', oint: '∮', sqrt: '√', angle: '∠', perp: '⊥', parallel: '∥', neg: '¬', land: '∧', lor: '∨', hbar: 'ℏ', ell: 'ℓ',
};
const BY_CHAR = Object.fromEntries(Object.entries(SYMBOLS).map(([k, v]) => [v, k]));
// `\to` and `\rightarrow` share a symbol; the shorter name is the one we write back.
BY_CHAR['→'] = 'to';
BY_CHAR['⟹'] = 'implies';
BY_CHAR['⟺'] = 'iff';
const SUPERSCRIPT: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', n: 'ⁿ', '+': '⁺', '-': '⁻' };
const UNSUPER = Object.fromEntries(Object.entries(SUPERSCRIPT).map(([k, v]) => [v, k]));

/** Replace symbol commands (`\alpha`, `\leq`, `x^2`) with the characters themselves. KaTeX draws both the same. */
export function toUnicode(latex: string): string {
  return latex
    .replace(/\\([A-Za-z]+)(?![A-Za-z])\s?/g, (m, name: string) => (SYMBOLS[name] && !/^(sqrt|sum|prod|int|oint)$/.test(name) ? SYMBOLS[name] : m))
    .replace(/\^\{?([0-9n+-]+)\}?/g, (m, digits: string) => (digits.length <= 2 && [...digits].every((d) => SUPERSCRIPT[d]) ? [...digits].map((d) => SUPERSCRIPT[d]).join('') : m));
}
/** The reverse: characters become `\command ` forms, so the source is plain, portable LaTeX. */
export function toLatex(text: string): string {
  const chars = [...text];
  return chars
    .map((ch, i) => {
      if (UNSUPER[ch]) return '^{' + UNSUPER[ch] + '}';
      const name = BY_CHAR[ch];
      if (!name) return ch;
      // A command only needs a space after it when a letter follows, or the two would run together.
      return '\\' + name + (/[A-Za-z]/.test(chars[i + 1] ?? '') ? ' ' : '');
    })
    .join('')
    .replace(/\}\^\{/g, '');
}
/** "Convert": turn simple linear text into LaTeX structures. */
export function linearToLatex(text: string): string {
  let out = toLatex(text);
  const group = '(\\([^()]*\\)|[A-Za-z0-9.]+)';
  const strip = (s: string) => (s.startsWith('(') ? s.slice(1, -1) : s);
  out = out.replace(/sqrt\(([^()]*)\)/g, '\\sqrt{$1}');
  out = out.replace(new RegExp(group + '/' + group, 'g'), (_, a: string, b: string) => `\\frac{${strip(a)}}{${strip(b)}}`);
  out = out.replace(/\b(sin|cos|tan|log|ln|exp|lim)\b(?!\\)/g, '\\$1');
  return out;
}
/** Wrap text so it is typeset as words, not as variables; characters LaTeX treats specially are escaped. */
export const normalText = (s: string) =>
  s.trim()
    ? '\\text{' + s.replace(/[\\{}%#&$_^~]/g, (c) => (c === '\\' ? '\\textbackslash{}' : c === '^' ? '\\textasciicircum{}' : c === '~' ? '\\textasciitilde{}' : '\\' + c)) + '}'
    : '';

// ── Options ──
export const JUSTIFY = ['left', 'center', 'right'] as const;
export type Justify = (typeof JUSTIFY)[number];
export const cleanJustify = (v: unknown): Justify => ((JUSTIFY as readonly string[]).includes(String(v)) ? (v as Justify) : 'center');

/** The keyboard-style commands the equation box understands, for the "Structure commands" list. */
export const COMMANDS: [string, string][] = [
  ['\\frac{a}{b}', 'Fraction'], ['x^{2}', 'Superscript'], ['x_{i}', 'Subscript'], ['\\sqrt{x}', 'Square root'], ['\\sqrt[n]{x}', 'Nth root'],
  ['\\sum_{i=1}^{n}', 'Sum'], ['\\int_{a}^{b}', 'Integral'], ['\\lim_{x\\to 0}', 'Limit'], ['\\left( … \\right)', 'Brackets that grow'],
  ['\\begin{bmatrix}…\\end{bmatrix}', 'Matrix'], ['\\text{words}', 'Normal text'], ['\\alpha \\beta \\pi', 'Greek letters'], ['\\leq \\geq \\neq', 'Comparisons'],
  ['\\to \\Rightarrow \\iff', 'Arrows'], ['\\hat{x} \\vec{v} \\bar{x}', 'Accents'], ['\\,  \;  \\quad', 'Spaces'],
];
