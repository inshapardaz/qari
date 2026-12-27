/**
 * Extracts `:::poetry{...}` directive blocks (the likhari editor's Markdown
 * dialect for poetry — docs/markdown-dialect.md §5 in that repo) out of raw
 * Markdown text before it reaches markdown-it, since markdown-it has no
 * concept of these colon-fenced directive containers (they come from
 * `remark-directive`, a different Markdown toolchain entirely — see that
 * doc's own notes on how it's built).
 *
 * Each block's own shape — nested `:::columns`/`:::column` fences whose
 * colon count grows with nesting depth, which isn't something markdown-it's
 * block rules can express — is parsed directly from its raw lines by a
 * small generic fence scanner. Only the *text* inside each resulting
 * paragraph/column line is handed to markdown-it, via `parseInline`, so
 * misra text still gets bold/italic/code/link formatting; footnote
 * references inside poetry are not supported (out of scope — the dialect
 * doesn't show them inside a poetry block either).
 */
import type {
  InlineNode,
  PoetryChild,
  PoetryLayout,
  PoetryNode,
  PoetryScaleName,
  PoetryStaggerGroup,
  PoetryStanzaVariant,
} from '../models/book';
import { md, parseInlineNodes } from './markdown-parser';

const FENCE_OPEN = /^(:{3,})([a-zA-Z][\w-]*)(\{([^}]*)\})?\s*$/;
const FENCE_CLOSE = /^:{3,}\s*$/;

const POETRY_LAYOUTS: readonly string[] = ['single', 'two-column', 'staggered', 'musaddas', 'mukhammas'];
const POETRY_SCALES: readonly string[] = ['compact', 'normal', 'relaxed', 'loose'];
const POETRY_STANZA_VARIANTS: readonly string[] = ['continuous', 'split', 'mixed'];

// Placeholder swapped in for each extracted poetry block, recognized by the
// `poetry_block` markdown-it rule registered in markdown-parser.ts. Uses
// U+2063 (invisible separator) rather than a visible/ASCII marker so it
// can't collide with real book text, and isn't NUL (which markdown-it
// normalizes away per the CommonMark "insecure characters" rule before any
// block rule sees it).
const PLACEHOLDER_PREFIX = '\u2063QARI_POETRY_BLOCK:';
const PLACEHOLDER_SUFFIX = '\u2063';
export const POETRY_PLACEHOLDER_RE = new RegExp(`^${PLACEHOLDER_PREFIX}(\\d+)${PLACEHOLDER_SUFFIX}$`);

const EMPTY_FOOTNOTES = new Map<string, string>();

type RawBlock =
  | { kind: 'para'; text: string }
  | { kind: 'fence'; name: string; attrs: Record<string, string>; body: string[] };

function parseAttrs(raw: string | undefined): Record<string, string> {
  const attrs: Record<string, string> = {};
  if (!raw) return attrs;
  const re = /([a-zA-Z][\w-]*)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

/** Splits a block's raw body lines into top-level paragraphs and fenced
 * children, balancing nested fences generically (any opening fence, at
 * any colon count, is closed by the next bare colon-fence once depth
 * returns to 0) — used both for a poetry block's own body and, recursively,
 * for a `:::columns`/`:::column` body inside it.
 *
 * Each non-blank line is its own paragraph/misra - the likhari editor's own
 * Markdown export always separates misras with a blank line too (each is a
 * separate paragraph node, and remark-stringify blank-line-separates
 * sibling paragraphs), but poetry digitized/typed directly as plain text
 * (one misra per line, see the digitise-scanned-book workflow) has no
 * blank lines between misras at all - treating every physical line as a
 * complete misra, blank line or not, renders both correctly. No real
 * misra is expected to wrap across two physical lines without a blank
 * line in between. */
function parseBlocksFromLines(lines: string[]): RawBlock[] {
  const blocks: RawBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      i++;
      continue;
    }
    const open = FENCE_OPEN.exec(line);
    if (open) {
      const name = open[2];
      const attrs = parseAttrs(open[4]);
      const body: string[] = [];
      let depth = 1;
      i++;
      while (i < lines.length && depth > 0) {
        const l = lines[i];
        if (FENCE_OPEN.test(l)) {
          depth++;
          body.push(l);
          i++;
          continue;
        }
        if (FENCE_CLOSE.test(l)) {
          depth--;
          i++;
          if (depth === 0) break;
          body.push(l);
          continue;
        }
        body.push(l);
        i++;
      }
      blocks.push({ kind: 'fence', name, attrs, body });
      continue;
    }
    blocks.push({ kind: 'para', text: line.trim() });
    i++;
  }
  return blocks;
}

function inlineFromText(text: string): InlineNode[] {
  const tokens = md.parseInline(text, {});
  return tokens.length > 0 && tokens[0].children
    ? parseInlineNodes(tokens[0].children, EMPTY_FOOTNOTES)
    : [{ type: 'text', content: text }];
}

function buildPoetryNode(attrs: Record<string, string>, bodyLines: string[]): PoetryNode {
  const layout: PoetryLayout = (POETRY_LAYOUTS.includes(attrs.layout) ? attrs.layout : 'single') as PoetryLayout;
  const scale = (value: string | undefined): PoetryScaleName =>
    (POETRY_SCALES.includes(value ?? '') ? value : 'normal') as PoetryScaleName;
  const stanzaVariant: PoetryStanzaVariant = (POETRY_STANZA_VARIANTS.includes(attrs.stanzaVariant ?? '')
    ? attrs.stanzaVariant
    : 'continuous') as PoetryStanzaVariant;
  const staggerGroup: PoetryStaggerGroup = Number(attrs.staggerGroup) === 2 ? 2 : 1;
  const width = attrs.width ? Number(attrs.width) : undefined;
  const autoWidth = attrs.autoWidth === 'true' ? true : undefined;

  const blocks = parseBlocksFromLines(bodyLines);
  const children: PoetryChild[] = [];
  for (const block of blocks) {
    if (block.kind === 'para') {
      children.push({ type: 'line', content: inlineFromText(block.text) });
      continue;
    }
    if (block.name !== 'columns') {
      // Unknown fence names don't occur in a well-formed poetry block (the
      // dialect only ever writes `columns`/`column`/plain paragraphs here —
      // see markdown-dialect.md §5) — skip defensively rather than guess.
      continue;
    }
    const count: 1 | 2 = Number(block.attrs.count) === 1 ? 1 : 2;
    const columnFences = parseBlocksFromLines(block.body).filter(
      (b): b is Extract<RawBlock, { kind: 'fence' }> => b.kind === 'fence' && b.name === 'column'
    );
    const columns: InlineNode[][][] = columnFences.map((colFence) =>
      parseBlocksFromLines(colFence.body)
        .filter((b): b is Extract<RawBlock, { kind: 'para' }> => b.kind === 'para')
        .map((p) => inlineFromText(p.text))
    );
    children.push({ type: 'columns', count, columns });
  }

  return {
    type: 'poetry',
    layout,
    spacing: scale(attrs.spacing),
    gutter: scale(attrs.gutter),
    stagger: scale(attrs.stagger),
    staggerGroup,
    centerWidth: scale(attrs.centerWidth),
    width,
    autoWidth,
    stanzaVariant,
    children,
  };
}

/** Scans the whole document for top-level `:::poetry{...}` blocks, replacing
 * each with a placeholder line and returning the parsed `PoetryNode`s in
 * document order (the placeholder's index into that array). Lines outside a
 * poetry block are passed through completely unchanged, since this must not
 * touch any other Markdown in the document. */
export function extractPoetryBlocks(content: string): { content: string; nodes: PoetryNode[] } {
  const lines = content.split('\n');
  const nodes: PoetryNode[] = [];
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const open = FENCE_OPEN.exec(lines[i]);
    if (open && open[2] === 'poetry') {
      const attrs = parseAttrs(open[4]);
      const body: string[] = [];
      let depth = 1;
      i++;
      while (i < lines.length && depth > 0) {
        const l = lines[i];
        if (FENCE_OPEN.test(l)) {
          depth++;
          body.push(l);
          i++;
          continue;
        }
        if (FENCE_CLOSE.test(l)) {
          depth--;
          i++;
          if (depth === 0) break;
          body.push(l);
          continue;
        }
        body.push(l);
        i++;
      }
      nodes.push(buildPoetryNode(attrs, body));
      out.push(`${PLACEHOLDER_PREFIX}${nodes.length - 1}${PLACEHOLDER_SUFFIX}`);
      continue;
    }
    out.push(lines[i]);
    i++;
  }

  return { content: out.join('\n'), nodes };
}
