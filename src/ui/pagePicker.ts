// "Link to page" (/link): a searchable list of the pages in the current space, in tree order with
// each page's parent pages as a path, to insert a link block to one of them.
//   ↑ / ↓   move      Enter   link the page      Esc   cancel
import * as store from '../store';
import { CATEGORIES } from '../templates';
import { buildTree } from '../tree';
import { el } from './dom';

interface Entry { id: string; title: string; icon: string; path: string }

/** The active space's pages in tree order (except `exclude`), each with its parents as "A / B". */
function pageEntries(exclude: string): Entry[] {
  const { children } = buildTree(store.activeNotes());
  const out: Entry[] = [];
  const seen = new Set<string>();
  const walk = (parentId: string | null, trail: string[]) => {
    for (const n of children.get(parentId) ?? []) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      const title = n.title.trim() || 'Untitled';
      if (n.id !== exclude) out.push({ id: n.id, title, icon: CATEGORIES[n.category].icon, path: trail.join(' / ') });
      walk(n.id, [...trail, title]);
    }
  };
  walk(null, []);
  return out;
}

let current: { root: HTMLElement; close(picked: boolean): void } | null = null;

/** Closes an open page list (also used when locking). */
export function closePagePicker(): void { current?.close(false); }

export function openPagePicker(o: { anchor: HTMLElement; exclude: string; onPick(pageId: string): void; onCancel(): void }): void {
  closePagePicker();
  const entries = pageEntries(o.exclude);
  let highlight = 0;

  const root = el('div', { className: 'choice-picker page-picker', tabIndex: -1 });
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Link to a page');
  const search = el('input', { className: 'cp-search', type: 'text', placeholder: 'Search pages to link…', autocomplete: 'off', spellcheck: false });
  search.setAttribute('aria-label', 'Search pages');
  const list = el('div', { className: 'cp-list' });
  list.setAttribute('role', 'listbox');

  const matches = (): Entry[] => {
    const q = search.value.trim().toLowerCase();
    return (q ? entries.filter(e => e.title.toLowerCase().includes(q) || e.path.toLowerCase().includes(q)) : entries).slice(0, 100);
  };
  const paint = () => {
    const all = matches();
    highlight = Math.max(0, Math.min(highlight, all.length - 1));
    list.replaceChildren(...all.map((e, i) => {
      const item = el('div', { className: `cp-item pp-item${i === highlight ? ' active' : ''}` },
        el('span', { className: 'pp-icon', text: e.icon }),
        el('span', { className: 'pp-text' },
          el('span', { className: 'pp-title', text: e.title }),
          ...(e.path ? [el('span', { className: 'pp-path', text: e.path })] : [])));
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(i === highlight));
      item.onmousedown = ev => ev.preventDefault(); // keep focus in the search box
      item.onclick = () => close(true, e.id);
      return item;
    }));
    if (!all.length) {
      list.append(el('div', { className: 'cp-empty', text: entries.length ? 'No page matches.' : 'There are no other pages here yet. Make one with /page.' }));
    }
  };

  search.addEventListener('input', () => { highlight = 0; paint(); });
  root.addEventListener('keydown', e => {
    const all = matches();
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      highlight = (highlight + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % Math.max(1, all.length);
      paint();
      list.querySelector('.cp-item.active')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const entry = all[highlight];
      if (entry) close(true, entry.id);
    } else if (e.key === 'Tab') { e.preventDefault(); close(false); }
  });

  const outside = (e: PointerEvent) => { if (!root.contains(e.target as Node)) close(false); };
  function close(picked: boolean, pageId?: string): void {
    if (current?.root !== root) return;
    current = null;
    document.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('resize', cancel);
    root.remove();
    if (picked && pageId) o.onPick(pageId);
    else o.onCancel();
  }
  const cancel = () => close(false);

  current = { root, close };
  root.append(search, list);
  paint();
  document.body.append(root);
  // Below the block (above it if there is no room), inside the window.
  const r = o.anchor.getBoundingClientRect();
  root.style.width = `${Math.min(420, window.innerWidth - 16)}px`;
  const h = root.offsetHeight;
  root.style.top = `${window.innerHeight - r.bottom >= h + 8 ? r.bottom + 4 : Math.max(8, r.top - h - 4)}px`;
  root.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - root.offsetWidth - 8))}px`;
  document.addEventListener('pointerdown', outside, true);
  window.addEventListener('resize', cancel);
  search.focus();
}
