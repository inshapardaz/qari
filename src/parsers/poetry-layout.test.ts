import { describe, it, expect } from 'vitest';
import { groupPoetryStanzas } from './poetry-layout';
import type { PoetryChild, PoetryNode } from '../models/book';

function line(text: string): Extract<PoetryChild, { type: 'line' }> {
  return { type: 'line', content: [{ type: 'text', content: text }] };
}

function columns(count: 1 | 2, cols: string[][]): Extract<PoetryChild, { type: 'columns' }> {
  return {
    type: 'columns',
    count,
    columns: cols.map((lines) => lines.map((text) => [{ type: 'text' as const, content: text }])),
  };
}

function poetry(overrides: Partial<PoetryNode>): PoetryNode {
  return {
    type: 'poetry',
    layout: 'single',
    spacing: 'normal',
    gutter: 'normal',
    stagger: 'normal',
    staggerGroup: 1,
    centerWidth: 'normal',
    stanzaVariant: 'continuous',
    children: [],
    ...overrides,
  };
}

describe('groupPoetryStanzas', () => {
  it('groups single-layout lines into couplets of 2', () => {
    const node = poetry({ layout: 'single', children: [line('a'), line('b'), line('c'), line('d')] });
    expect(groupPoetryStanzas(node)).toHaveLength(2);
    expect(groupPoetryStanzas(node)[0]).toHaveLength(2);
  });

  it('groups musaddas lines into stanzas of 6', () => {
    const node = poetry({
      layout: 'musaddas',
      children: Array.from({ length: 12 }, (_, i) => line(String(i))),
    });
    const stanzas = groupPoetryStanzas(node);
    expect(stanzas).toHaveLength(2);
    expect(stanzas[0]).toHaveLength(6);
  });

  it('groups mukhammas lines into stanzas of 5', () => {
    const node = poetry({
      layout: 'mukhammas',
      children: Array.from({ length: 5 }, (_, i) => line(String(i))),
    });
    expect(groupPoetryStanzas(node)).toHaveLength(1);
  });

  it('treats each two-column `columns` child as its own stanza', () => {
    const node = poetry({
      layout: 'two-column',
      children: [columns(2, [['r1'], ['l1']]), columns(2, [['r2'], ['l2']])],
    });
    const stanzas = groupPoetryStanzas(node);
    expect(stanzas).toHaveLength(2);
    expect(stanzas[0]).toHaveLength(1);
  });

  it('groups a musaddas mixed stanza as 2 columns rows + 2 trailing lines', () => {
    const node = poetry({
      layout: 'musaddas',
      stanzaVariant: 'mixed',
      children: [columns(2, [['a'], ['b']]), columns(2, [['c'], ['d']]), line('e'), line('f')],
    });
    const stanzas = groupPoetryStanzas(node);
    expect(stanzas).toHaveLength(1);
    expect(stanzas[0].map((c) => c.type)).toEqual(['columns', 'columns', 'line', 'line']);
  });

  it('groups a mukhammas mixed stanza as 2 columns rows + 1 trailing line', () => {
    const node = poetry({
      layout: 'mukhammas',
      stanzaVariant: 'mixed',
      children: [columns(2, [['a'], ['b']]), columns(2, [['c'], ['d']]), line('e')],
    });
    const stanzas = groupPoetryStanzas(node);
    expect(stanzas).toHaveLength(1);
    expect(stanzas[0].map((c) => c.type)).toEqual(['columns', 'columns', 'line']);
  });
});
