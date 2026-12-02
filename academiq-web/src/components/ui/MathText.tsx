import { memo, useMemo } from "react";
import katex from "katex";
import { classNames } from "../../lib/utils";
import { autoMath } from "../../lib/autoMath";

type Segment =
  | { kind: "text"; value: string }
  | { kind: "math"; value: string; display: boolean };

/**
 * Splits text into plain and math segments.
 * Supports $$…$$, \[…\] (display) and $…$, \(…\) (inline).
 * Inline $…$ follows the Pandoc rule so prices like "$5 and $10" stay text:
 * no space right after the opening $, no space right before the closing $,
 * and the closing $ is not followed by a digit.
 */
function parse(input: string): Segment[] {
  const out: Segment[] = [];
  let buf = "";
  let i = 0;

  const flush = () => {
    if (buf) out.push({ kind: "text", value: buf });
    buf = "";
  };

  while (i < input.length) {
    const rest = input.slice(i);

    // Escaped dollar
    if (rest.startsWith("\\$")) {
      buf += "$";
      i += 2;
      continue;
    }

    const pairs: [string, string, boolean][] = [
      ["$$", "$$", true],
      ["\\[", "\\]", true],
      ["\\(", "\\)", false],
    ];
    let matched = false;
    for (const [open, close, display] of pairs) {
      if (rest.startsWith(open)) {
        const end = input.indexOf(close, i + open.length);
        if (end !== -1) {
          flush();
          out.push({ kind: "math", value: input.slice(i + open.length, end), display });
          i = end + close.length;
          matched = true;
        }
        break;
      }
    }
    if (matched) continue;

    if (input[i] === "$" && input[i + 1] !== "$") {
      const next = input[i + 1];
      if (next && !/\s/.test(next)) {
        let j = i + 1;
        let end = -1;
        while (j < input.length) {
          j = input.indexOf("$", j);
          if (j === -1) break;
          const before = input[j - 1];
          const after = input[j + 1];
          if (before !== "\\" && !/\s/.test(before) && !(after && /\d/.test(after))) {
            end = j;
            break;
          }
          j++;
        }
        if (end !== -1 && end > i + 1) {
          flush();
          out.push({ kind: "math", value: input.slice(i + 1, end), display: false });
          i = end + 1;
          continue;
        }
      }
    }

    buf += input[i];
    i++;
  }
  flush();
  return out;
}

function renderMath(tex: string, display: boolean): string {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false });
  } catch {
    return tex;
  }
}

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Plain text with LaTeX math rendered by KaTeX. Newlines are preserved.
 * Renders as inline spans so it is valid inside buttons.
 */
function MathText({ text, className }: MathTextProps) {
  const segments = useMemo<Segment[]>(() => {
    // CSV/JSON imports often double the backslash: "\\(x\\)" → "\(x\)"
    const normalized = (text ?? "").replace(/\\\\(?=[()[\]]|[a-zA-Z]{2,})/g, "\\");
    // Delimited math first, then plain-text math (x^2, -b/a …) in what's left.
    return parse(normalized).flatMap<Segment>((s) =>
      s.kind === "text" ? autoMath(s.value) : [s]
    );
  }, [text]);
  const hasMath = segments.some((s) => s.kind === "math");

  if (!hasMath) {
    return <span className={classNames("whitespace-pre-line", className)}>{text}</span>;
  }

  return (
    <span className={classNames("math-text whitespace-pre-line", className)}>
      {segments.map((s, idx) =>
        s.kind === "text" ? (
          <span key={idx}>{s.value}</span>
        ) : (
          <span
            key={idx}
            className={s.display ? "block" : undefined}
            dangerouslySetInnerHTML={{ __html: renderMath(s.value, s.display) }}
          />
        )
      )}
    </span>
  );
}

export default memo(MathText);
