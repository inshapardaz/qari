import { describe, it, expect } from 'vitest';
import { MarkdownParserImpl } from './markdown-parser';
import type { PoetryNode, PoetryColumnsChild, PoetryLineChild } from '../models/book';

function parsePoetry(md: string): PoetryNode {
  const book = new MarkdownParserImpl().parse(md);
  const node = book.chapters[0].content.find((n) => n.type === 'poetry');
  expect(node).toBeDefined();
  return node as PoetryNode;
}

function lineText(child: { type: string }): string {
  const line = child as PoetryLineChild;
  return line.content.map((c) => (c.type === 'text' ? c.content : '')).join('');
}

describe('poetry directive extraction', () => {
  it('parses a single-column couplet', () => {
    const md = '## Chapter\n\n:::poetry{layout="single"}\nhum ne socha tha ke milenge\n\nab kahan mumkin hai yeh milna\n:::';
    const node = parsePoetry(md);
    expect(node.layout).toBe('single');
    expect(node.spacing).toBe('normal');
    expect(node.children).toHaveLength(2);
    expect(node.children.every((c) => c.type === 'line')).toBe(true);
    expect(lineText(node.children[0])).toBe('hum ne socha tha ke milenge');
    expect(lineText(node.children[1])).toBe('ab kahan mumkin hai yeh milna');
  });

  it('does not swallow the poetry block into a surrounding paragraph', () => {
    const md = '## Chapter\n\nBefore.\n\n:::poetry{layout="single"}\nline a\n\nline b\n:::\n\nAfter.';
    const book = new MarkdownParserImpl().parse(md);
    const content = book.chapters[0].content;
    const types = content.map((n) => n.type);
    expect(types).toContain('poetry');
    const paragraphs = content.filter((n) => n.type === 'paragraph');
    expect(paragraphs).toHaveLength(2);
  });

  it('reads non-default attributes', () => {
    const md = '## Chapter\n\n:::poetry{layout="staggered" spacing="loose" stagger="relaxed"}\nline a\n\nline b\n\nline c\n\nline d\n:::';
    const node = parsePoetry(md);
    expect(node.layout).toBe('staggered');
    expect(node.spacing).toBe('loose');
    expect(node.stagger).toBe('relaxed');
    expect(node.children).toHaveLength(4);
  });

  it('parses a musaddas block as one 6-line flat stanza', () => {
    const md = [
      '## Chapter',
      '',
      ':::poetry{layout="musaddas"}',
      'line one',
      '',
      'line two',
      '',
      'line three',
      '',
      'line four',
      '',
      'line five',
      '',
      'line six',
      ':::',
    ].join('\n');
    const node = parsePoetry(md);
    expect(node.layout).toBe('musaddas');
    expect(node.children).toHaveLength(6);
    expect(lineText(node.children[5])).toBe('line six');
  });

  it('parses a two-column couplet as one `columns` child per couplet', () => {
    const md = [
      '## Chapter',
      '',
      ':::::poetry{layout="two-column" gutter="loose"}',
      '::::columns{count="2"}',
      ':::column',
      'right misra',
      ':::',
      '',
      ':::column',
      'left misra',
      ':::',
      '::::',
      ':::::',
    ].join('\n');
    const node = parsePoetry(md);
    expect(node.layout).toBe('two-column');
    expect(node.gutter).toBe('loose');
    expect(node.children).toHaveLength(1);
    const columns = node.children[0] as PoetryColumnsChild;
    expect(columns.type).toBe('columns');
    expect(columns.count).toBe(2);
    expect(columns.columns).toHaveLength(2);
    expect(columns.columns[0][0].map((c) => (c.type === 'text' ? c.content : '')).join('')).toBe('right misra');
    expect(columns.columns[1][0].map((c) => (c.type === 'text' ? c.content : '')).join('')).toBe('left misra');
  });

  it('parses a centered couplet as a single column holding two lines', () => {
    const md = [
      '## Chapter',
      '',
      ':::::poetry{layout="two-column" centerWidth="relaxed"}',
      '::::columns{count="1"}',
      ':::column',
      'misra 1',
      '',
      'misra 2',
      ':::',
      '::::',
      ':::::',
    ].join('\n');
    const node = parsePoetry(md);
    expect(node.centerWidth).toBe('relaxed');
    const columns = node.children[0] as PoetryColumnsChild;
    expect(columns.count).toBe(1);
    expect(columns.columns).toHaveLength(1);
    expect(columns.columns[0]).toHaveLength(2);
  });

  it('parses a mukhammas mixed-variant stanza as 2 column rows plus a trailing line', () => {
    const md = [
      '## Chapter',
      '',
      ':::::poetry{layout="mukhammas" stanzaVariant="mixed"}',
      '::::columns{count="2"}',
      ':::column',
      'line one',
      ':::',
      '',
      ':::column',
      'line two',
      ':::',
      '::::',
      '',
      '::::columns{count="2"}',
      ':::column',
      'line three',
      ':::',
      '',
      ':::column',
      'line four',
      ':::',
      '::::',
      '',
      'line five',
      ':::::',
    ].join('\n');
    const node = parsePoetry(md);
    expect(node.stanzaVariant).toBe('mixed');
    expect(node.children.map((c) => c.type)).toEqual(['columns', 'columns', 'line']);
    expect(lineText(node.children[2])).toBe('line five');
  });

  it('parses misras with no blank line between them (digitized/typed poetry, not likhari-exported)', () => {
    const md = [
      '## Chapter',
      '',
      ':::poetry{layout="staggered" width="358"}',
      'misra one',
      'misra two',
      'misra three',
      'misra four',
      ':::',
    ].join('\n');
    const node = parsePoetry(md);
    expect(node.layout).toBe('staggered');
    expect(node.children).toHaveLength(4);
    expect(node.children.every((c) => c.type === 'line')).toBe(true);
    expect(lineText(node.children[0])).toBe('misra one');
    expect(lineText(node.children[3])).toBe('misra four');
  });

  it('keeps inline formatting inside a misra', () => {
    const md = '## Chapter\n\n:::poetry{layout="single"}\n**bold** line\n\nplain line\n:::';
    const node = parsePoetry(md);
    const first = node.children[0] as PoetryLineChild;
    expect(first.content.some((c) => c.type === 'bold')).toBe(true);
  });
});
