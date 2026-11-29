/**
 * Inline math boundaries for chat replies (§3.3.1).
 *
 * `remark-math` reads any pair of single dollars as inline math, so a sentence
 * such as "the paper costs $5 and the notebook costs $12" would be typeset as
 * one formula. The rule below is Pandoc's: the opening `$` must sit against the
 * expression, the closing `$` must sit against it too, and the closing `$` must
 * not be followed by a digit. A span that breaks the rule goes back to the
 * reply as the text it was, dollar signs and all.
 */

import type { Root } from 'mdast';
import type { Plugin } from 'unified';

interface HastLike {
  type?: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastLike[];
}

interface MathNode {
  type?: string;
  value?: string;
  meta?: string | null;
  position?: {
    start: { offset?: number };
    end: { offset?: number };
  };
  /** How `mdast-util-math` tells `mdast-util-to-hast` to build the element. */
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    hChildren?: HastLike[];
  };
  children?: MathNode[];
}

function isInlineMath(raw: string, source: string, end: number): boolean {
  if (raw.length < 3) return false;
  const inner = raw.slice(1, -1);
  if (inner.length === 0) return false;
  // The delimiters must touch the expression: "$ x$" and "$x $" stay text.
  if (/\s/.test(inner[0]) || /\s/.test(inner[inner.length - 1])) return false;
  // A closing dollar that runs into a number is an amount, not a delimiter.
  if (/\d/.test(source[end] ?? '')) return false;
  return true;
}

function keepLiteralMath(node: MathNode, source: string): void {
  const children = node.children;
  if (!children) return;
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (child.type === 'inlineMath') {
      const start = child.position?.start.offset;
      const end = child.position?.end.offset;
      if (start === undefined || end === undefined) continue;
      const raw = source.slice(start, end);
      if (!isInlineMath(raw, source, end)) {
        children[index] = { type: 'text', value: raw };
      }
      continue;
    }
    keepLiteralMath(child, source);
  }
}

export const remarkInlineMathBoundaries: Plugin<[], Root> = () => {
  return (tree, file) => {
    keepLiteralMath(tree as unknown as MathNode, String(file.value));
  };
};

/**
 * A display formula written on one line (§3.3.1).
 *
 * `remark-math` reads `$$…$$` as inline math unless the dollars stand on their
 * own lines, so a paragraph holding only `$$E = mc^2$$` would show the formula
 * against the left edge of the thread. A paragraph whose only content is such an
 * expression is promoted to a display formula, which `rehype-katex` typesets as
 * a block centered in the thread. Prose that wraps `$$…$$` keeps it inline.
 */

function hasDisplayFence(raw: string): boolean {
  if (raw.length <= 4) return false;
  if (!raw.startsWith('$$') || !raw.endsWith('$$')) return false;
  if (raw.startsWith('$$$') || raw.endsWith('$$$')) return false;
  return true;
}

function promoteStandaloneMath(node: MathNode, source: string): void {
  const children = node.children;
  if (!children) return;
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (child.type === 'paragraph' && child.children) {
      const parts = child.children;
      const onlyMath = parts.every(
        (part) =>
          part.type === 'inlineMath' || (part.type === 'text' && !(part.value ?? '').trim())
      );
      const math = parts.filter((part) => part.type === 'inlineMath');
      if (onlyMath && math.length === 1) {
        const start = math[0].position?.start.offset;
        const end = math[0].position?.end.offset;
        if (start !== undefined && end !== undefined) {
          const raw = source.slice(start, end);
          if (hasDisplayFence(raw)) {
            const value = math[0].value ?? raw.slice(2, -2);
            children[index] = {
              type: 'math',
              meta: null,
              value,
              // The same hast shape `mdast-util-math` builds for a fenced block.
              data: {
                hName: 'pre',
                hChildren: [
                  {
                    type: 'element',
                    tagName: 'code',
                    properties: { className: ['language-math', 'math-display'] },
                    children: [{ type: 'text', value }],
                  },
                ],
              },
              position: math[0].position,
            };
            continue;
          }
        }
      }
    }
    promoteStandaloneMath(child, source);
  }
}

export const remarkStandaloneDisplayMath: Plugin<[], Root> = () => {
  return (tree, file) => {
    promoteStandaloneMath(tree as unknown as MathNode, String(file.value));
  };
};
