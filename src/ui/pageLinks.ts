// Links to pages: the list of pages to link, how a link shows its page, opening it, and the
// suggestions that appear while typing 3+ characters in a paragraph or a table cell.
//   ↓ / ↑   into and through the suggestions      Enter   link the highlighted page      Esc   hide them
// Until ↓ highlights one, typing, Enter and the arrows work as usual.
import type { Note } from '../model';
import * as store from '../store';
import { CATEGORIES } from '../templates';
import { buildTree, matchTitles, SUGGEST_MIN_CHARS } from '../tree';
import { el } from './dom';
import { render, selectNote, ui } from './state';

export interface PageEntry { id: string; title: string; icon: string; path: string }

/** The note and its ancestors, top level first. */
export function breadcrumbTrail(note: Note): Note[] {
  const trail: Note[] = [];
  const seen = new Set<string>();
  let curr: Note | undefined = note;
  while (curr && !seen.has(curr.id)) {
    seen.add(curr.id);
    trail.unshift(curr);
    const parent: Note | undefined = curr.parentId ? store.getNote(curr.parentId) : undefined;
    curr = parent && !parent.deleted ? parent : undefined;
  }
  return trail;
}

/** Opens a page (from a link or a breadcrumb), opening its parents in the tree so it shows there. */
export function openNote(id: string): void {
  revealInTree(id);
  selectNote(id);
  ui.activeTab = 'tree';
  render.all();
  requestAnimationFrame(() => document.querySelector(`#tree-container [data-note-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }));
}

/** Expands the collapsed parent pages of a page, so the tree shows it. */
function revealInTree(id: string): void {
  const seen = new Set<string>();
  let parent = store.getNote(store.getNote(id)?.parentId ?? null);
  while (parent && !parent.deleted && !seen.has(parent.id)) {
    seen.add(parent.id);
    if (parent.collapsed) { parent.collapsed = false; store.touchNote(parent); }
    parent = store.getNote(parent.parentId);
  }
}

/** The active space's pages in tree order (except `exclude`), each with its parents as "A / B". */
export function pageEntries(exclude: string): PageEntry[] {
  const { children } = buildTree(store.activeNotes());
  const out: PageEntry[] = [];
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

export interface LinkInfo { alive: boolean; title: string; icon: string; where: string }

/**
 * How a link on page `from` shows the page it points to. Only pages of the same space open (a page
 * moved to another space is a new page); `where` names its parents unless it is a sub-page of `from`.
 */
export function linkInfo(from: Note, pageId: string): LinkInfo {
  const target = store.getNote(pageId);
  if (!target || target.deleted || store.spaceOf(target.id) !== store.spaceOf(from.id)) {
    return { alive: false, title: 'Deleted page', icon: '📄', where: '' };
  }
  const where = target.parentId !== from.id ? breadcrumbTrail(target).slice(0, -1).map(n => n.title || 'Untitled').join(' / ') : '';
  return { alive: true, title: target.title || 'Untitled', icon: CATEGORIES[target.category].icon, where };
}

// ---- Suggestions while typing ----

/** Longer text is writing, not a page name. */
const SUGGEST_MAX_CHARS = 80;
let open: { root: HTMLElement; hide(): void } | null = null;
let seq = 0;

/** Hides the suggestions (on re-render and when locking: they show page titles). */
export function closePageSuggest(): void { open?.hide(); }

export interface PageSuggest {
  /** Call first from the input's keydown handler; true when the key was used by the suggestions. */
  key(e: KeyboardEvent): boolean;
}

/**
 * Suggests pages to link while typing in `input`: once its text has 3+ characters and is part of some
 * page titles, those pages show below it. Picking one calls `onPick`.
 */
export function attachPageSuggest(input: HTMLTextAreaElement, o: { exclude: string; enabled(): boolean; onPick(pageId: string): void }): PageSuggest {
  const listId = `page-suggest-${++seq}`;
  let entries: PageEntry[] | null = null;
  let items: PageEntry[] = [];
  let highlight = -1;
  let dismissed = false;
  let root: HTMLElement | null = null;

  input.setAttribute('aria-autocomplete', 'list');

  const place = () => {
    if (!root) return;
    if (!input.isConnected) { hide(); return; }
    const r = input.getBoundingClientRect();
    root.style.width = `${Math.min(340, window.innerWidth - 16)}px`;
    const h = root.offsetHeight;
    root.style.top = `${window.innerHeight - r.bottom >= h + 8 ? r.bottom + 4 : Math.max(8, r.top - h - 4)}px`;
    root.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - root.offsetWidth - 8))}px`;
  };

  const paint = () => {
    if (!root) return;
    const head = el('div', { className: 'ps-head' },
      el('span', { text: 'Link to a page' }),
      el('span', { className: 'ps-keys', text: highlight < 0 ? '↓ to choose · Esc' : 'Enter to link · Esc' }));
    root.replaceChildren(head, ...items.map((e, i) => {
      const item = el('div', { className: `cp-item pp-item${i === highlight ? ' active' : ''}`, id: `${listId}-${i}` },
        el('span', { className: 'pp-icon', text: e.icon }),
        el('span', { className: 'pp-text' },
          el('span', { className: 'pp-title', text: e.title }),
          ...(e.path ? [el('span', { className: 'pp-path', text: e.path })] : [])));
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(i === highlight));
      item.onmousedown = ev => ev.preventDefault(); // keep typing in the input
      item.onclick = () => pick(e);
      return item;
    }));
    if (highlight >= 0) input.setAttribute('aria-activedescendant', `${listId}-${highlight}`);
    else input.removeAttribute('aria-activedescendant');
    root.querySelector('.cp-item.active')?.scrollIntoView({ block: 'nearest' });
  };

  const show = () => {
    if (!root) {
      open?.hide();
      root = el('div', { className: 'choice-picker page-suggest', id: listId });
      root.setAttribute('role', 'listbox');
      root.setAttribute('aria-label', 'Pages to link');
      document.body.append(root);
      open = { root, hide };
      window.addEventListener('scroll', place, true);
      window.addEventListener('resize', hide);
      input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-controls', listId);
    }
    paint();
    place();
  };

  function hide(): void {
    highlight = -1;
    if (!root) return;
    window.removeEventListener('scroll', place, true);
    window.removeEventListener('resize', hide);
    root.remove();
    if (open?.root === root) open = null;
    root = null;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-controls');
    input.removeAttribute('aria-activedescendant');
  }

  const pick = (e: PageEntry) => {
    hide();
    o.onPick(e.id);
  };

  const update = () => {
    const text = input.value.trim();
    if (text.length < SUGGEST_MIN_CHARS) dismissed = false;
    if (!o.enabled() || !input.isConnected || dismissed || input.value.includes('\n') || text.startsWith('/') || text.length > SUGGEST_MAX_CHARS) {
      hide();
      return;
    }
    entries ??= pageEntries(o.exclude);
    const next = matchTitles(entries, text);
    if (!next.length) { hide(); return; }
    // Keep the highlighted page highlighted while it still matches.
    const keep = highlight >= 0 ? items[highlight]?.id : undefined;
    items = next;
    highlight = keep ? items.findIndex(e => e.id === keep) : -1;
    show();
  };

  input.addEventListener('input', update);
  input.addEventListener('blur', () => { hide(); entries = null; });

  return {
    key(e) {
      if (!root || e.isComposing) return false;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlight = Math.min(highlight + 1, items.length - 1);
        paint();
        return true;
      }
      if (e.key === 'ArrowUp' && highlight >= 0) {
        e.preventDefault();
        highlight--; // from the first one, back to typing
        paint();
        return true;
      }
      if (e.key === 'Enter' && !e.shiftKey && highlight >= 0) {
        e.preventDefault();
        const entry = items[highlight];
        if (entry) pick(entry);
        return true;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismissed = true; // until the text is short again
        hide();
        return true;
      }
      if (e.key === 'Enter' || e.key === 'Tab') hide();
      return false;
    },
  };
}
