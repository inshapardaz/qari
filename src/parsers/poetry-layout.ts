/**
 * Rendering-side layout helpers for `PoetryNode` (models/book.ts), shared by
 * both of Reader.tsx's render paths (the measurement HTML and the real
 * React tree). The scale constants mirror likhari's own
 * (packages/converters/src/shared/poetry.ts in that repo) so a poetry block
 * reads the same width/spacing here as it did in the editor it was written
 * in.
 */
import type { PoetryChild, PoetryLayout, PoetryNode, PoetryScaleName } from '../models/book';

export const POETRY_STANZA_SIZE: Record<PoetryLayout, number> = {
  single: 2,
  'two-column': 1, // each `columns` child is already one full couplet
  staggered: 2,
  musaddas: 6,
  mukhammas: 5,
};

export const POETRY_COUPLET_GAP: Record<PoetryScaleName, string> = {
  compact: '0.4em',
  normal: '1em',
  relaxed: '1.8em',
  loose: '2.8em',
};

export const POETRY_GUTTER_PX: Record<PoetryScaleName, number> = {
  compact: 8,
  normal: 20,
  relaxed: 32,
  loose: 48,
};

export const POETRY_STAGGER_WIDTH: Record<PoetryScaleName, string> = {
  compact: '50%',
  normal: '65%',
  relaxed: '75%',
  loose: '85%',
};

export const POETRY_CENTER_WIDTH: Record<PoetryScaleName, string> = {
  compact: '45%',
  normal: '60%',
  relaxed: '72%',
  loose: '85%',
};

export const POETRY_RULE = '1px dashed #8a8880';

/** The layouts that render as a flat single-column stack — the only ones
 * `autoWidth` applies to (a percentage width inside a fit-content parent is
 * circular, so `two-column`/`staggered` are excluded, mirroring likhari's
 * own `SINGLE_COLUMN_SHAPED_LAYOUTS`). */
export const SINGLE_COLUMN_SHAPED_LAYOUTS = new Set<PoetryLayout>(['single', 'musaddas', 'mukhammas']);

/**
 * Groups a poetry node's flat `children` list into stanzas for rendering —
 * mirrors likhari's own stanza grouping (docs/markdown-dialect.md §5 in the
 * likhari repo) so a stanza boundary gets its divider/spacing in the same
 * place the editor would show one.
 *
 * - `two-column`: each `columns` child is already one full couplet, so each
 *   becomes its own one-child "stanza" (spacing applies between couplets).
 * - `musaddas`/`mukhammas` with `stanzaVariant: 'mixed'`: a stanza is the 2
 *   `columns` children (the 2-column rows) followed by the layout's
 *   trailing flat-line count (musaddas: 2, mukhammas: 1 — §5.1.1).
 * - every other case (`single`/`staggered`/`musaddas`/`mukhammas` with
 *   `continuous`/`split`): a stanza is `POETRY_STANZA_SIZE[layout]`
 *   consecutive flat lines.
 */
export function groupPoetryStanzas(node: PoetryNode): PoetryChild[][] {
  const { layout, stanzaVariant, children } = node;

  if (layout === 'two-column') {
    return children.map((child) => [child]);
  }

  if ((layout === 'musaddas' || layout === 'mukhammas') && stanzaVariant === 'mixed') {
    const trailingCount = layout === 'musaddas' ? 2 : 1;
    const groupSize = 2 + trailingCount;
    const stanzas: PoetryChild[][] = [];
    for (let i = 0; i < children.length; i += groupSize) {
      stanzas.push(children.slice(i, i + groupSize));
    }
    return stanzas;
  }

  const size = POETRY_STANZA_SIZE[layout];
  const stanzas: PoetryChild[][] = [];
  for (let i = 0; i < children.length; i += size) {
    stanzas.push(children.slice(i, i + size));
  }
  return stanzas;
}
