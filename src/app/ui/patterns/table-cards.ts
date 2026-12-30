/**
 * On a phone a table is read downwards: each row becomes a card, its first
 * cell the title, the others facts under their column's name. This only says
 * what each cell is; `theme/app/cards.css` draws it.
 */

/** What still fits side by side on a phone stays a table. */
const FITS = 2;
/** A value longer than this takes the whole width of its card. */
const HALF = 20;
const NOTHING = new Set(['', '-', '–', '—']);
const CONTROL = 'button, a, input, select, textarea';
/** A field to write in needs the width a column beside it would take. */
const WRITTEN = ':is(tbody, tfoot) :is(input:not([type=checkbox], [type=radio]), select, textarea)';
/** Anything here says more than the dash or the blank it stands beside. */
const SPEAKS = `${CONTROL}, svg, img, [role], [aria-label]`;

type Part = 'lead' | 'title' | 'status' | 'fact' | 'long' | 'none' | 'actions' | 'whole';

interface Column {
  readonly name: string;
  /** Its name is only read aloud: a column of controls, or of one symbol. */
  readonly quiet: boolean;
}

interface Card {
  titled: boolean;
  stated: boolean;
}

const spoken = (el: Element): string => el.textContent?.replace(/\s+/g, ' ').trim() ?? '';

function columnOf(th: Element): Column {
  const hidden = [...th.querySelectorAll('.fl-sr, .sr-only')].map(spoken).join(' ');
  return { name: spoken(th), quiet: hidden === spoken(th) };
}

function partOf(cell: Element, column: Column, card: Card): Part {
  if (cell.classList.contains('is-fit') && column.quiet && cell.querySelector(CONTROL)) {
    return card.titled ? 'actions' : 'lead';
  }
  const text = spoken(cell);
  if (NOTHING.has(text) && !cell.querySelector(SPEAKS) && (card.titled || column.quiet)) {
    return 'none';
  }
  if (!card.titled) return 'title';
  const status = cell.querySelector('fl-status');
  if (!card.stated && status && spoken(status) === text) return 'status';
  return text.length > HALF || cell.querySelector('input, select, textarea') ? 'long' : 'fact';
}

function set(el: HTMLElement, key: string, value: string): void {
  if (el.dataset[key] !== value) el.dataset[key] = value;
}

/** A row drawn as a card is no longer a row to a screen reader unless it says so. */
function say(el: Element, role: string): void {
  if (el.hasAttribute('role')) return;
  el.setAttribute('role', role);
  el.setAttribute('data-said', '');
}

function layRow(row: HTMLTableRowElement, columns: readonly Column[], spans: number[]): void {
  const card: Card = { titled: false, stated: false };
  let at = 0;
  say(row, 'row');
  for (const cell of row.cells) {
    for (; spans[at] > 0; at++) spans[at]--;
    const column = columns[at] ?? { name: '', quiet: true };
    const part = cell.colSpan > 1 ? 'whole' : partOf(cell, column, card);
    card.titled ||= part === 'title';
    card.stated ||= part === 'status';
    for (let i = 0; i < cell.colSpan; i++) spans[at++] = cell.rowSpan - 1;
    set(cell, 'part', part);
    set(cell, 'name', part === 'whole' ? '' : column.name);
    say(cell, cell.tagName === 'TH' ? 'rowheader' : 'cell');
  }
  for (; at < spans.length; at++) if (spans[at] > 0) spans[at]--;
}

export function layAsCards(table: HTMLTableElement): void {
  const head = table.tHead?.rows[0];
  const columns: Column[] = [];
  for (const th of head?.cells ?? []) {
    columns.push(columnOf(th));
    for (let more = th.colSpan; more > 1; more--) columns.push({ name: '', quiet: true });
  }
  const few = columns.filter((c) => !c.quiet).length <= FITS;
  if (few && !table.querySelector(WRITTEN)) return layAsTable(table);
  set(table, 'cards', '');
  say(table, 'table');
  for (const el of [table.tHead!, ...table.tBodies]) say(el, 'rowgroup');
  say(head!, 'row');
  for (const th of head!.cells) say(th, 'columnheader');
  for (const body of [...table.tBodies, ...(table.tFoot ? [table.tFoot] : [])]) {
    const spans: number[] = columns.map(() => 0);
    for (const row of body.rows) layRow(row, columns, spans);
  }
}

export function layAsTable(table: HTMLTableElement): void {
  if (!('cards' in table.dataset)) return;
  delete table.dataset['cards'];
  for (const el of [table, ...table.querySelectorAll('[data-said]')]) {
    if (!el.hasAttribute('data-said')) continue;
    el.removeAttribute('role');
    el.removeAttribute('data-said');
  }
}
