/**
 * Core Book data model for the Universal Ebook Reader.
 * All parsers (EPUB, Markdown) produce this shared internal representation.
 */

export interface Book {
  metadata: BookMetadata;
  chapters: Chapter[];
  /** Map of fragment IDs to their inline content, for runtime footnote resolution */
  footnoteMap?: Map<string, InlineNode[]>;
}

export interface BookMetadata {
  title: string;
  author?: string;
  language?: string; // ISO 639-1
  publisher?: string;
  publicationDate?: string; // ISO 8601
  identifier?: string; // ISBN or unique ID
  pageDirection?: 'ltr' | 'rtl'; // from EPUB spine page-progression-direction
  /** Cover image, as a blob URL. EPUB only — resolved from the OPF cover metadata/manifest. */
  coverImage?: string;
}

export interface Chapter {
  id: string;
  title: string;
  order: number; // spine sequence position
  content: ContentNode[];
}

export type ContentNode =
  | ParagraphNode
  | HeadingNode
  | ImageNode
  | CodeBlockNode
  | ListNode
  | OpaqueNode // For unsupported EPUB elements
  | PdfPageNode
  | PageBreakNode
  | PoetryNode;

export interface ParagraphNode {
  type: 'paragraph';
  children: InlineNode[];
}

export interface HeadingNode {
  type: 'heading';
  level: 1 | 2 | 3 | 4 | 5 | 6;
  children: InlineNode[];
}

export interface ImageNode {
  type: 'image';
  src: string;
  alt?: string;
}

export interface CodeBlockNode {
  type: 'code-block';
  language?: string;
  content: string;
}

export interface ListNode {
  type: 'list';
  ordered: boolean;
  items: ListItem[];
}

export interface ListItem {
  children: ContentNode[];
}

export interface OpaqueNode {
  type: 'opaque';
  originalTag: string;
  rawContent: string; // Preserved verbatim for round-trip
  attributes: Record<string, string>;
}

/**
 * A single rasterized PDF page, rendered to an image (data URL) at parse
 * time. Unlike other content nodes, this has no extractable/selectable
 * text — dictionary lookup and footnote popovers don't apply to it.
 */
export interface PdfPageNode {
  type: 'pdf-page';
  src: string; // data URL of the rendered page raster; empty while pending
  pageNumber: number; // 1-based page number within the source PDF
  width: number; // raster (or, while pending, estimated) width in px
  height: number; // raster (or, while pending, estimated) height in px
  /** True until this page's raster has actually been rendered. */
  pending?: boolean;
}

/**
 * A `::pagebreak` marker (the markdown dialect produced by the likhari
 * editor — see docs/markdown-dialect.md in that repo). Per the EPUB3/ARIA
 * convention for a page break that has no visible presence and must not
 * interrupt reflow (`epub:type="pagebreak"` / `role="doc-pagebreak"`), this
 * carries only a page identity for assistive tech and page-list purposes —
 * renderers must not give it any height or force a layout break.
 * `pageNumber` is assigned sequentially across the whole book as markers are
 * parsed (parsing happens once, over the whole document, before chapters are
 * split out — see `MarkdownParserImpl.parse`), so it matches the numbering a
 * consumer like the api's EPUB export would also produce from the same
 * `::pagebreak` markers.
 */
export interface PageBreakNode {
  type: 'page-break';
  pageNumber: number;
}

/**
 * A poetry block — one or more stanzas sharing one layout, from the likhari
 * editor's `:::poetry{...}` Markdown directive (docs/markdown-dialect.md §5
 * in that repo). `children` is kept flat and generic, exactly as the
 * dialect's own import rule reads it (a `:::columns` child becomes a
 * `PoetryColumnsChild`, a plain paragraph becomes a `PoetryLineChild`) —
 * grouping that flat list into stanzas/rows for display is a rendering
 * concern, not a parsing one (see `groupPoetryStanzas` in
 * `parsers/poetry-layout.ts`).
 */
export type PoetryLayout = 'single' | 'two-column' | 'staggered' | 'musaddas' | 'mukhammas';
export type PoetryScaleName = 'compact' | 'normal' | 'relaxed' | 'loose';
export type PoetryStaggerGroup = 1 | 2;
export type PoetryStanzaVariant = 'continuous' | 'split' | 'mixed';

/** One misra (poetry line) as plain paragraph. */
export interface PoetryLineChild {
  type: 'line';
  content: InlineNode[];
}

/** One `:::columns{count="1"|"2"}` row — a two-column couplet (`count: 2`,
 * one misra per column) or a centered couplet/trailing line (`count: 1`,
 * one column holding one or two misras). */
export interface PoetryColumnsChild {
  type: 'columns';
  count: 1 | 2;
  columns: InlineNode[][][]; // columns[i] = that column's lines, each line = inline content
}

export type PoetryChild = PoetryLineChild | PoetryColumnsChild;

export interface PoetryNode {
  type: 'poetry';
  layout: PoetryLayout;
  spacing: PoetryScaleName;
  gutter: PoetryScaleName;
  stagger: PoetryScaleName;
  staggerGroup: PoetryStaggerGroup;
  centerWidth: PoetryScaleName;
  width?: number;
  autoWidth?: boolean;
  stanzaVariant: PoetryStanzaVariant;
  children: PoetryChild[];
}

export type InlineNode =
  | TextSpan
  | BoldSpan
  | ItalicSpan
  | LinkSpan
  | CodeSpan
  | InlineImageSpan
  | FootnoteRefSpan;

export interface TextSpan {
  type: 'text';
  content: string;
}

export interface BoldSpan {
  type: 'bold';
  children: InlineNode[];
}

export interface ItalicSpan {
  type: 'italic';
  children: InlineNode[];
}

export interface LinkSpan {
  type: 'link';
  href: string;
  children: InlineNode[];
}

export interface CodeSpan {
  type: 'code';
  content: string;
}

export interface InlineImageSpan {
  type: 'inline-image';
  src: string;
  alt?: string;
}

export interface FootnoteRefSpan {
  type: 'footnote-ref';
  label: string;          // Display label, e.g. "1", "2"
  content: InlineNode[];  // Resolved footnote body as inline nodes
}
