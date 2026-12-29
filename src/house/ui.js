// DOM side of the house page: the level list, the sheet and the dock.
import { fmtArea } from '../interior.js';

const ARROW_R = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
const ARROW_L = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4"/></svg>';

export function createUI(levels, on) {
  const $ = (id) => document.getElementById(id);
  const [stackEl, sheetEl, backEl, backLabel, crumbsEl, hintEl, turnEl] = ['stack', 'sheet', 'back', 'back-label', 'crumbs', 'hint', 'turn'].map($);
  const byN = new Map(levels.map((l) => [l.n, l]));
  const listed = (l) => l.rooms.filter((r) => !r.quiet);

  stackEl.innerHTML = levels
    .map((l) => `<li><button type="button" class="stack__row" data-level="${l.n}"><span class="stack__name">${l.name}</span><span class="stack__count">${listed(l).length} rooms</span></button></li>`)
    .join('');
  const rows = new Map([...stackEl.querySelectorAll('.stack__row')].map((b) => [+b.dataset.level, b]));
  const row = (e) => e.target.closest('.stack__row');
  stackEl.addEventListener('pointerover', (e) => row(e) && on.hoverLevel(+row(e).dataset.level));
  stackEl.addEventListener('pointerleave', () => on.hoverLevel(null));
  stackEl.addEventListener('focusin', (e) => row(e) && on.hoverLevel(+row(e).dataset.level));
  stackEl.addEventListener('click', (e) => row(e) && on.openLevel(+row(e).dataset.level));

  const preview = (l) => `<h2>${l.name}</h2><p class="sheet__text">${l.text}</p>
    <button type="button" class="btn btn--brass btn--block" data-action="open-level" data-level="${l.n}">Open the ${l.name.toLowerCase()} ${ARROW_R}</button>`;

  const level = (l) => `<h2>${l.name}</h2><p class="sheet__text">${l.text}</p>
    <ul class="rooms" aria-label="Rooms">${listed(l).map((r) => `<li><button type="button" data-room="${r.id}"><span>${r.name}</span><span>${r.sizeText}</span></button></li>`).join('')}</ul>`;

  function room(l, r) {
    const list = listed(l);
    const i = list.indexOf(r);
    const prev = list[(i - 1 + list.length) % list.length];
    const next = list[(i + 1) % list.length];
    return `<h2>${r.name}</h2><p class="sheet__sub">${l.name}</p>
      <dl class="facts"><div><dt>Size</dt><dd>${r.sizeText}</dd></div><div><dt>Area</dt><dd>${fmtArea(r.area)}</dd></div></dl>
      <ul class="features">${r.notes.map((f) => `<li>${f}</li>`).join('')}</ul>
      <div class="pager">
        <button type="button" class="btn" data-room="${prev.id}" aria-label="Previous room: ${prev.name}">${ARROW_L}<span>${prev.name}</span></button>
        <button type="button" class="btn" data-room="${next.id}" aria-label="Next room: ${next.name}"><span>${next.name}</span>${ARROW_R}</button>
      </div>
      <p class="note">${r.size ? 'Size as printed on the plan.' : 'Size measured from the plan; none is printed for this room.'}</p>`;
  }

  let last = '';
  function setSheet(key, html) {
    if (key === last) return;
    last = key;
    sheetEl.innerHTML = `<div class="sheet__body">${html}</div>`;
    sheetEl.scrollTop = 0;
  }
  sheetEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.action === 'open-level') on.openLevel(+b.dataset.level);
    else if (b.dataset.room) on.openRoom(b.dataset.room);
  });
  sheetEl.addEventListener('pointerover', (e) => on.hoverRoom(e.target.closest('.rooms button')?.dataset.room ?? null));
  sheetEl.addEventListener('pointerleave', () => on.hoverRoom(null));
  backEl.addEventListener('click', on.back);
  turnEl.addEventListener('click', on.turn);

  return {
    render(state) {
      const l = byN.get(state.level);
      const h = byN.get(state.hoverLevel);
      for (const [n, b] of rows) {
        b.classList.toggle('is-hover', n === state.hoverLevel);
        b.classList.toggle('is-current', n === state.level);
        if (n === state.level) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      }
      const r = l && state.room ? l.rooms.find((x) => x.id === state.room) : null;
      sheetEl.classList.toggle('is-idle', state.mode === 'house' && !h);
      if (r) setSheet(`r${l.n}${r.id}`, room(l, r));
      else if (l) setSheet(`l${l.n}`, level(l));
      else if (h) setSheet(`p${h.n}`, preview(h));
      for (const b of sheetEl.querySelectorAll('.rooms button')) b.classList.toggle('is-hover', b.dataset.room === state.hoverRoom);

      crumbsEl.innerHTML = ['House', l?.name, r?.name].filter(Boolean).map((c) => `<li>${c}</li>`).join('');
      backEl.hidden = state.mode === 'house';
      backLabel.textContent = r ? 'Floor plan' : 'Whole house';
      turnEl.hidden = state.mode !== 'house';
      turnEl.textContent = state.rear ? 'See the front' : 'See the rear';
      hintEl.textContent = state.mode === 'house'
        ? (state.touch ? 'Tap a level, then tap again' : 'Drag to turn · click a level to open it')
        : r ? '' : state.touch ? 'Tap a room' : 'Click a room';
    },
  };
}
