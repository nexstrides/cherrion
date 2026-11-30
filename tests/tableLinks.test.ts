import { describe, expect, it } from 'vitest';
import {
  cellLink, cellLinkTarget, normalizeBlock, normalizeNote, noteToPlainText, relinkBlock, searchableText, setColumnType,
  sortTableRows, tableColumns, type TableBlock,
} from '../src/model';
import { pagesToMarkdown, prepareImport } from '../src/transfer';
import { matchTitles } from '../src/tree';

const table = (rows: string[][], header = true): TableBlock => ({ id: 't', type: 'table', header, rows });

describe('table cells that link to a page', () => {
  it('marks a link so typed text never becomes one', () => {
    expect(cellLinkTarget(cellLink('abc123'))).toBe('abc123');
    expect(cellLinkTarget('page:abc123')).toBeNull();
    expect(cellLinkTarget('Launch plan')).toBeNull();
    expect(cellLinkTarget(cellLink(''))).toBeNull();
    expect(cellLinkTarget(`${cellLink('a')} b`)).toBeNull();
  });

  it('survives storage, and search skips the link (as with link blocks)', () => {
    const t = normalizeBlock(JSON.parse(JSON.stringify(table([['Page', 'Note'], [cellLink('p1'), 'kickoff']])))) as TableBlock;
    expect(cellLinkTarget(t.rows[1]![0]!)).toBe('p1');
    const note = normalizeNote({ id: 'n', title: 'Index', blocks: [t] })!;
    expect(searchableText(note)).toContain('kickoff');
    expect(searchableText(note)).not.toContain('p1');
  });

  it("shows the page's title as plain text and in Markdown", () => {
    const note = normalizeNote({ id: 'n', title: 'Index', blocks: [table([['Page', 'Note'], [cellLink('p1'), 'kickoff']])] })!;
    const titleOf = (id: string) => (id === 'p1' ? 'Launch plan' : undefined);
    expect(noteToPlainText(note, titleOf)).toBe('| Page | Note |\n| 📄 Launch plan | kickoff |');
    expect(pagesToMarkdown([note], { includeSecrets: false, titleOf: id => titleOf(id) ?? 'Untitled' })).toContain('| 📄 [[Launch plan]] | kickoff |');
  });

  it('points links at the copies when pages are imported or moved', () => {
    const t = table([[cellLink('a'), cellLink('elsewhere'), 'text']], false);
    relinkBlock(t, id => (id === 'a' ? 'a2' : undefined));
    expect(t.rows[0]).toEqual([cellLink('a2'), cellLink('elsewhere'), 'text']);

    const parent = normalizeNote({ id: 'root', title: 'Root', blocks: [table([[cellLink('child')]], false)] })!;
    const child = normalizeNote({ id: 'child', title: 'Child', parentId: 'root' })!;
    const [root2, child2] = prepareImport({ rootId: 'root', pages: [parent, child] }, null);
    const cell = (root2!.blocks[0] as TableBlock).rows[0]![0]!;
    expect(cellLinkTarget(cell)).toBe(child2!.id);
  });

  it('keeps links when a column becomes a dropdown (they do not become options)', () => {
    const t = table([['Status'], [cellLink('p1')], ['Done']]);
    setColumnType(t, 0, 'select');
    expect(t.rows[1]![0]).toBe(cellLink('p1'));
    expect(tableColumns(t)[0]!.options.map(o => o.label)).toEqual(['Done']);
  });
});

describe('sorting a table by a column', () => {
  it('sorts text ignoring case, numbers as numbers, empty cells last, header row first', () => {
    const t = table([['Name', 'Qty'], ['banana', '10'], ['', '1'], ['Apple', '2'], ['cherry', '']]);
    sortTableRows(t, 0, 'asc');
    expect(t.rows.map(r => r[0])).toEqual(['Name', 'Apple', 'banana', 'cherry', '']);
    sortTableRows(t, 0, 'desc');
    expect(t.rows.map(r => r[0])).toEqual(['Name', 'cherry', 'banana', 'Apple', '']);
    sortTableRows(t, 1, 'asc');
    expect(t.rows.map(r => r[1])).toEqual(['Qty', '1', '2', '10', '']);
  });

  it('sorts a table without a header row in full', () => {
    const t = table([['b'], ['a']], false);
    sortTableRows(t, 0, 'asc');
    expect(t.rows).toEqual([['a'], ['b']]);
  });

  it('follows the option order of dropdown columns (Status: Not started, In progress, Done)', () => {
    const t = table([['Task', 'Status'], ['x', 'Done'], ['y', 'Not started'], ['z', ''], ['w', 'In progress']]);
    t.columns = [{ type: 'text', options: [] }, { type: 'status', options: [
      { id: '1', label: 'Not started', color: 'gray' }, { id: '2', label: 'In progress', color: 'blue' }, { id: '3', label: 'Done', color: 'green' },
    ] }];
    sortTableRows(t, 1, 'asc');
    expect(t.rows.map(r => r[0])).toEqual(['Task', 'y', 'w', 'x', 'z']);
    sortTableRows(t, 1, 'desc');
    expect(t.rows.map(r => r[0])).toEqual(['Task', 'x', 'w', 'y', 'z']);
  });

  it("sorts links by the page's title and keeps equal rows in order", () => {
    const titles: Record<string, string> = { a: 'Zebra', b: 'alpha' };
    const t = table([[cellLink('a'), '1'], ['beta', '2'], [cellLink('b'), '3'], ['beta', '4']], false);
    sortTableRows(t, 0, 'asc', id => titles[id]);
    expect(t.rows.map(r => r[1])).toEqual(['3', '2', '4', '1']);
  });
});

describe('suggesting pages while typing', () => {
  const pages = ['Launch plan', 'Plans 2027', 'Meeting notes', 'Explanation', 'plan'].map(title => ({ title }));
  const titles = (text: string) => matchTitles(pages, text).map(p => p.title);

  it('needs 3 characters', () => {
    expect(titles('pl')).toEqual([]);
    expect(titles('  pl ')).toEqual([]);
    expect(titles('pla').length).toBeGreaterThan(0);
  });

  it('puts the same title first, then titles starting with it, then words starting with it, then the rest', () => {
    expect(titles('plan')).toEqual(['plan', 'Plans 2027', 'Launch plan', 'Explanation']);
    expect(titles('NOTES')).toEqual(['Meeting notes']);
    expect(titles('nothing like it')).toEqual([]);
  });

  it('shows at most a handful', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ title: `Project ${i}` }));
    expect(matchTitles(many, 'proj')).toHaveLength(6);
  });
});
