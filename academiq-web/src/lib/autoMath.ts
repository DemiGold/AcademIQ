/**
 * Finds math written as plain text (no $…$ or \(…\) delimiters) and
 * converts it to LaTeX, e.g.
 *   "ax^2 + bx + c = 0"  →  ax^{2} + bx + c = 0
 *   "-b/a"               →  -\frac{b}{a}
 *   "sqrt(b^2 - 4ac)"    →  \sqrt{b^{2} - 4ac}
 *   "x_1 + x_2"          →  x_{1} + x_{2}
 *
 * It is deliberately conservative: a run of text only becomes math when it
 * contains an unambiguous math marker (a power, subscript, simple fraction,
 * square root, or a LaTeX command). Neighbouring terms joined by operators
 * (+ - = < > …) are pulled into the same expression.
 */

export type AutoSegment =
  | { kind: "text"; value: string }
  | { kind: "math"; value: string; display: false };

// A term that can sit on either side of a fraction bar: (…), 2, 2.5, 2a, a, with an optional power.
const POWER = String.raw`(?:\^(?:\{[^}]*\}|\([^()]*\)|-?[\w.]+))?`;
const TERM = String.raw`(?:\((?:[^()]|\([^()]*\))+\)|\d+(?:\.\d+)?[a-zA-Z]?|[a-zA-Z]\d?)${POWER}`;
const FRACTION_RE = new RegExp(String.raw`^(-?)(${TERM})\/(${TERM})$`);

const OPERATORS = new Set(["+", "-", "−", "=", "<", ">", "<=", ">=", "≤", "≥", "≠", "!=", "×", "÷", "*", "±", "+-", "→"]);

// Short terms that can join an expression when next to an operator: bx, c, 0, 2a, (x+1), x^2
const SIMPLE_TERM_RE = /^\(?-?(?:\d+(?:\.\d+)?[a-zA-Z]{0,2}|[a-zA-Z]{1,2}\d?)\)?$/;

const TRAILING_PUNCT_RE = /[.,;:?!]+$/;

function isMathAtom(tok: string): boolean {
  if (!tok) return false;
  if (/\\[a-zA-Z]+/.test(tok)) return true; // raw LaTeX command: \frac, \sqrt, \pi …
  if (/[\w)\]}]\^/.test(tok)) return true; // power: x^2, (x+1)^2
  if (/[a-zA-Z]_(?:\d|\{|[a-zA-Z](?![a-zA-Z]))/.test(tok)) return true; // subscript: x_1, a_n (not "____")
  if (/sqrt\(|√/.test(tok)) return true;
  if (FRACTION_RE.test(tok.replace(/^\(|\)$/g, "")) && tok.split("/").length === 2) {
    // Skip things that are clearly not fractions (dates are caught by the 2-part check).
    return true;
  }
  return false;
}

function isJoinable(tok: string): boolean {
  return (
    isMathAtom(tok) ||
    SIMPLE_TERM_RE.test(tok) ||
    /^(alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|phi|omega)$/.test(tok)
  );
}

/** Removes one pair of wrapping parentheses: "(a+b)" → "a+b". */
function stripParens(s: string): string {
  if (!s.startsWith("(") || !s.endsWith(")")) return s;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    if (depth === 0 && i < s.length - 1) return s; // first "(" closes early: not a wrapper
  }
  return s.slice(1, -1);
}

function convertTerm(s: string): string {
  let t = s;
  // Escape characters that mean something else to TeX
  t = t.replace(/(?<!\\)%/g, "\\%").replace(/(?<!\\)&/g, "\\&").replace(/(?<!\\)#/g, "\\#");
  // Square roots
  t = t.replace(/sqrt\(((?:[^()]|\([^()]*\))*)\)/g, (_m, inner) => `\\sqrt{${convertTerm(inner)}}`);
  t = t.replace(/√\(((?:[^()]|\([^()]*\))*)\)/g, (_m, inner) => `\\sqrt{${convertTerm(inner)}}`);
  t = t.replace(/√([\w.]+)/g, (_m, inner) => `\\sqrt{${inner}}`);
  // Powers and subscripts: x^2 → x^{2}, e^(x+1) → e^{x+1}, x_1 → x_{1}
  t = t.replace(/\^(\([^()]*\)|-?[\w.]+)/g, (_m, e) => `^{${convertTerm(stripParens(e))}}`);
  t = t.replace(/([a-zA-Z])_(\([^()]*\)|[\w.]+)/g, (_m, b, e) => `${b}_{${stripParens(e)}}`);
  // Operators
  t = t
    .replace(/<=/g, "\\le ")
    .replace(/>=/g, "\\ge ")
    .replace(/!=/g, "\\ne ")
    .replace(/\+-|±/g, "\\pm ")
    .replace(/(?<!\\)\*/g, "\\cdot ")
    .replace(/×/g, "\\times ")
    .replace(/÷/g, "\\div ")
    .replace(/−/g, "-")
    .replace(/→/g, "\\to ");
  // Greek letters and common functions written as words
  t = t.replace(
    /(?<![a-zA-Z\\])(alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|phi|omega)(?![a-zA-Z])/g,
    "\\$1 "
  );
  t = t.replace(/(?<![a-zA-Z\\])(sin|cos|tan|log|ln|exp)(?![a-zA-Z])/g, "\\$1 ");
  return t;
}

function convertToken(tok: string): string {
  // Already LaTeX: leave alone
  if (/\\[a-zA-Z]+/.test(tok)) return tok;

  const bare = tok.replace(/^\((.*)\)$/, "$1");
  const wrapped = bare !== tok && stripParens(tok) === bare;
  const m = FRACTION_RE.exec(wrapped ? bare : tok);
  if (m && tok.split("/").length === 2) {
    const [, sign, num, den] = m;
    const frac = `${sign}\\frac{${convertTerm(stripParens(num))}}{${convertTerm(stripParens(den))}}`;
    return wrapped ? `\\left(${frac}\\right)` : frac;
  }
  return convertTerm(tok);
}

const KNOWN_WORDS = /^(sqrt|sin|cos|tan|log|ln|exp|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|phi|omega)$/;
const GREEK_RE = /^(alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|phi|omega)$/;
const FUNC_RE = /^(sin|cos|tan|log|ln)([\^_]\S+)?$/;
const SINGLE_VAR_RE = /^[a-zA-Z]\d?$|^\d+(?:\.\d+)?$|^\([^()]+\)$/;

/**
 * Splits on whitespace but keeps bracketed groups together, so
 * "(-b +- sqrt(b^2 - 4ac))/(2a)" stays one token. Prose in brackets
 * ("(see the next page)") is left split.
 */
function tokenize(text: string): string[] {
  const raw = text.split(/(\s+)/);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const depthOf = (s: string) => (s.match(/\(/g)?.length ?? 0) - (s.match(/\)/g)?.length ?? 0);
    let depth = depthOf(raw[i]);
    if (depth > 0) {
      let j = i;
      let group = raw[i];
      while (depth > 0 && j + 1 < raw.length && j - i < 24) {
        j++;
        group += raw[j];
        depth += depthOf(raw[j]);
      }
      const words = group.match(/[a-zA-Z]{3,}/g) ?? [];
      if (depth === 0 && words.every((w) => KNOWN_WORDS.test(w))) {
        out.push(group);
        i = j;
        continue;
      }
    }
    out.push(raw[i]);
  }
  return out;
}

export function autoMath(text: string): AutoSegment[] {
  // Keep whitespace as its own tokens so the original spacing/newlines survive.
  const parts = tokenize(text);
  const words = parts.map((p, i) => ({ p, i, ws: /^\s*$/.test(p) }));
  const wordIdx = words.filter((w) => !w.ws && w.p !== "").map((w) => w.i);

  if (
    !wordIdx.some((i) => isMathAtom(parts[i].replace(TRAILING_PUNCT_RE, ""))) &&
    !wordIdx.some((i) => GREEK_RE.test(parts[i].replace(TRAILING_PUNCT_RE, "")))
  ) {
    return [{ kind: "text", value: text }];
  }

  const clean = (i: number) => parts[i].replace(TRAILING_PUNCT_RE, "");
  const inMath = new Array(parts.length).fill(false);

  // A Greek letter name counts as math when an operator is right next to it ("alpha + beta").
  const isOp = (k: number) => k >= 0 && k < wordIdx.length && OPERATORS.has(parts[wordIdx[k]]);
  const isGreekInExpr = (k: number) => GREEK_RE.test(clean(wordIdx[k])) && (isOp(k - 1) || isOp(k + 1));

  for (let k = 0; k < wordIdx.length; k++) {
    if (!isMathAtom(clean(wordIdx[k])) && !isGreekInExpr(k)) continue;
    let lo = k;
    let hi = k;
    let grew = true;
    while (grew) {
      grew = false;
      const endsClean = !TRAILING_PUNCT_RE.test(parts[wordIdx[hi]]);
      // Right: operator + term
      if (
        endsClean &&
        hi + 2 < wordIdx.length &&
        OPERATORS.has(parts[wordIdx[hi + 1]]) &&
        isJoinable(clean(wordIdx[hi + 2]))
      ) {
        hi += 2;
        grew = true;
        continue;
      }
      // Right: argument of a function (sin^2 x) or a Greek letter (r^2 pi)
      if (endsClean && hi + 1 < wordIdx.length) {
        const cur = parts[wordIdx[hi]];
        const next = clean(wordIdx[hi + 1]);
        if ((FUNC_RE.test(cur) && SINGLE_VAR_RE.test(next)) || GREEK_RE.test(next)) {
          hi += 1;
          grew = true;
          continue;
        }
      }
      // Left: term + operator
      if (
        lo - 2 >= 0 &&
        OPERATORS.has(parts[wordIdx[lo - 1]]) &&
        isJoinable(parts[wordIdx[lo - 2]]) &&
        !TRAILING_PUNCT_RE.test(parts[wordIdx[lo - 2]])
      ) {
        lo -= 2;
        grew = true;
        continue;
      }
      // Left: Greek letter or function name directly before (pi r^2, sin x^2)
      if (lo - 1 >= 0 && (GREEK_RE.test(parts[wordIdx[lo - 1]]) || FUNC_RE.test(parts[wordIdx[lo - 1]]))) {
        lo -= 1;
        grew = true;
      }
    }
    for (let j = lo; j <= hi; j++) inMath[wordIdx[j]] = true;
  }

  // Build segments: contiguous math words (with the spaces between them) become one expression.
  const out: AutoSegment[] = [];
  let textBuf = "";
  let i = 0;
  while (i < parts.length) {
    if (!inMath[i]) {
      textBuf += parts[i];
      i++;
      continue;
    }
    const tokens: string[] = [];
    let j = i;
    let trailing = "";
    while (j < parts.length) {
      if (inMath[j]) {
        tokens.push(parts[j]);
        j++;
      } else if (words[j].ws && j + 1 < parts.length && inMath[j + 1]) {
        j++; // whitespace inside the expression
      } else break;
    }
    // Punctuation after the last token belongs to the sentence, not the math
    const last = tokens[tokens.length - 1];
    const punct = last.match(TRAILING_PUNCT_RE);
    if (punct) {
      trailing = punct[0];
      tokens[tokens.length - 1] = last.slice(0, -trailing.length);
    }
    if (textBuf) out.push({ kind: "text", value: textBuf });
    textBuf = trailing;
    out.push({ kind: "math", value: tokens.map(convertToken).join(" "), display: false });
    i = j;
  }
  if (textBuf) out.push({ kind: "text", value: textBuf });
  return out;
}
