// DOM side: the stacking plan, the sheet, the dock and the enquiry drawer.
import { fmtArea } from './interior.js';

const STATUS = { available: 'Available', reserved: 'Reserved', sold: 'Sold', amenity: 'Shared' };
const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ARROW_R = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
const ARROW_L = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4"/></svg>';

export function createUI(building, layouts, handlers) {
  const $ = (id) => document.getElementById(id);
  const stackEl = $('stack');
  const sheetEl = $('sheet');
  const backEl = $('back');
  const backLabel = $('back-label');
  const crumbsEl = $('crumbs');
  const hintEl = $('hint');
  const drawer = $('drawer');
  const form = $('enquiry-form');
  const done = $('enquiry-done');
  const levelSelect = $('enquiry-level');
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: building.currency, maximumFractionDigits: 0 });

  const levels = building.levels; // top to bottom
  const byN = new Map(levels.map((l) => [l.n, l]));
  const typeOf = (l) => building.types[l.type];
  const layoutOf = (l) => (typeOf(l) ? layouts[typeOf(l).layout] : null);
  const levelName = (l) => (l.type === 'LOBBY' ? 'Lobby' : typeOf(l).name);
  const price = (l) => (l.price ? money.format(l.price) : 'On request');

  // ---- stacking plan ----
  stackEl.innerHTML = levels
    .map(
      (l) => `<li><button type="button" class="stack__row" data-level="${l.n}">
        <span class="stack__n">${pad(l.n)}</span>
        <span class="stack__type">${esc(levelName(l))}</span>
        <span class="stack__status" data-status="${l.status}">${STATUS[l.status]}</span>
      </button></li>`,
    )
    .join('');
  const rows = new Map([...stackEl.querySelectorAll('.stack__row')].map((b) => [+b.dataset.level, b]));
  const homes = levels.filter((l) => l.type !== 'LOBBY');
  const count = (st) => homes.filter((l) => l.status === st).length;
  const key = Object.values(building.types)
    .map((t) => {
      const lay = layouts[t.layout];
      return `<li><span>${esc(t.name)}</span><span>${t.beds} bed · ${fmtArea(lay.interior)}${lay.outdoor ? ' + terrace' : ''}</span></li>`;
    })
    .join('');
  stackEl.insertAdjacentHTML(
    'afterend',
    `<div class="stack__foot">
      <p class="stack__tally">${count('available')} available · ${count('reserved')} reserved · ${count('sold')} sold</p>
      <ul class="stack__key">${key}</ul>
    </div>`,
  );
  stackEl.addEventListener('pointerover', (e) => {
    const b = e.target.closest('.stack__row');
    if (b) handlers.hoverLevel(+b.dataset.level, 'list');
  });
  stackEl.addEventListener('pointerleave', () => handlers.hoverLevel(null, 'list'));
  stackEl.addEventListener('focusin', (e) => {
    const b = e.target.closest('.stack__row');
    if (b) handlers.hoverLevel(+b.dataset.level, 'list');
  });
  stackEl.addEventListener('click', (e) => {
    const b = e.target.closest('.stack__row');
    if (b) handlers.openLevel(+b.dataset.level);
  });

  // ---- enquiry select ----
  levelSelect.innerHTML =
    '<option value="">Any residence</option>' +
    levels
      .filter((l) => l.type !== 'LOBBY')
      .map((l) => `<option value="${l.n}">Level ${pad(l.n)} · ${esc(levelName(l))} · ${STATUS[l.status]}</option>`)
      .join('');

  // ---- sheet templates ----
  function levelFacts(l) {
    const t = typeOf(l);
    const lay = layoutOf(l);
    return `<dl class="facts">
      <div><dt>Bedrooms</dt><dd>${t.beds}</dd></div>
      <div><dt>Bathrooms</dt><dd>${t.baths}</dd></div>
      <div><dt>Interior</dt><dd>${fmtArea(lay.interior)}</dd></div>
      <div><dt>${lay.outdoor ? 'Terrace' : 'Outlook'}</dt><dd>${lay.outdoor ? fmtArea(lay.outdoor) : esc(l.view)}</dd></div>
    </dl>
    <div class="price"><span class="price__value">${price(l)}${l.price ? '<small>sample</small>' : ''}</span>
      <span class="status-tag" data-status="${l.status}">${STATUS[l.status]}</span></div>`;
  }

  function levelPreview(l) {
    if (l.type === 'LOBBY') {
      return `<h2>Level <span class="num">${pad(l.n)}</span></h2>
        <p class="sheet__sub">Lobby</p>
        <p class="sheet__text">Arrival hall, concierge and the residents' lounge. The shared spaces aren't part of this demo; choose a residence above it.</p>`;
    }
    const t = typeOf(l);
    return `<h2>Level <span class="num">${pad(l.n)}</span></h2>
      <p class="sheet__sub">${esc(t.name)}</p>
      <p class="sheet__text">${esc(t.summary)}</p>
      ${levelFacts(l)}
      <button type="button" class="btn btn--brass btn--block" data-action="open-level" data-level="${l.n}">Open level ${pad(l.n)} ${ARROW_R}</button>`;
  }

  function levelOpen(l) {
    const t = typeOf(l);
    const lay = layoutOf(l);
    const rooms = lay.selectable
      .map((r) => `<li><button type="button" data-room="${r.id}"><span>${esc(r.name)}</span><span>${fmtArea(r.area)}</span></button></li>`)
      .join('');
    return `<h2>Level <span class="num">${pad(l.n)}</span></h2>
      <p class="sheet__sub">${esc(t.name)}</p>
      ${levelFacts(l)}
      <div class="sheet__actions">
        <button type="button" class="btn btn--brass" data-action="enquire" data-level="${l.n}">Enquire about level ${pad(l.n)}</button>
      </div>
      <ul class="rooms" aria-label="Rooms">${rooms}</ul>`;
  }

  function roomView(l, room) {
    const lay = layoutOf(l);
    const list = lay.selectable;
    const i = list.findIndex((r) => r.id === room.id);
    const prev = list[(i - 1 + list.length) % list.length];
    const next = list[(i + 1) % list.length];
    const feats = (room.features || []).map((f) => `<li>${esc(f)}</li>`).join('');
    return `<h2>${esc(room.name)}</h2>
      <p class="sheet__sub">Level ${pad(l.n)} · ${esc(typeOf(l).name)}</p>
      <dl class="facts">
        <div><dt>Size</dt><dd>${room.dims[0].toFixed(1)} × ${room.dims[1].toFixed(1)} m</dd></div>
        <div><dt>Area</dt><dd>${fmtArea(room.area)}</dd></div>
      </dl>
      <ul class="features">${feats}</ul>
      <div class="pager">
        <button type="button" class="btn" data-room="${prev.id}" aria-label="Previous room: ${esc(prev.name)}">${ARROW_L}<span>${esc(prev.name)}</span></button>
        <button type="button" class="btn" data-room="${next.id}" aria-label="Next room: ${esc(next.name)}"><span>${esc(next.name)}</span>${ARROW_R}</button>
      </div>
      <p class="note">Room sizes are measured from the sample plan.</p>`;
  }

  let lastSheetKey = '';
  function setSheet(key, html) {
    if (key === lastSheetKey) return;
    lastSheetKey = key;
    sheetEl.innerHTML = `<div class="sheet__body">${html}</div>`;
    sheetEl.scrollTop = 0;
  }

  sheetEl.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.action === 'open-level') handlers.openLevel(+t.dataset.level);
    else if (t.dataset.action === 'enquire') openDrawer(+t.dataset.level || null);
    else if (t.dataset.room) handlers.openRoom(t.dataset.room);
  });
  sheetEl.addEventListener('pointerover', (e) => {
    const t = e.target.closest('.rooms button');
    handlers.hoverRoom(t ? t.dataset.room : null, 'list');
  });
  sheetEl.addEventListener('pointerleave', () => handlers.hoverRoom(null, 'list'));

  // ---- drawer ----
  function openDrawer(n) {
    drawer.hidden = false;
    form.hidden = false;
    done.hidden = true;
    if (n) levelSelect.value = String(n);
    form.querySelector('input[name="name"]').focus();
  }
  function closeDrawer() {
    drawer.hidden = true;
    document.querySelector('.enquire-btn').focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'close-drawer') closeDrawer();
    if (a.dataset.action === 'enquire' && !a.closest('.sheet')) openDrawer(handlers.currentLevel());
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const email = form.elements.email;
    const name = form.elements.name;
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.get('email')));
    email.setAttribute('aria-invalid', String(!emailOk));
    $('email-error').hidden = emailOk;
    name.setAttribute('aria-invalid', String(!data.get('name')));
    if (!emailOk || !data.get('name')) return (emailOk ? name : email).focus();
    const lvl = data.get('level');
    done.innerHTML = `<h3 class="drawer__title">Thank you, ${esc(String(data.get('name')).split(' ')[0])}.</h3>
      <p>In the live site this would go to the sales team${lvl ? ` with Level ${pad(lvl)} attached` : ''}. In this demo, nothing was sent or stored.</p>
      <button type="button" class="btn" data-action="close-drawer">Back to the model</button>`;
    form.hidden = true;
    done.hidden = false;
    done.querySelector('button').focus();
  });

  return {
    drawerOpen: () => !drawer.hidden,
    closeDrawer,
    render(state) {
      const l = state.level ? byN.get(state.level) : null;
      const hoverL = state.hoverLevel ? byN.get(state.hoverLevel) : null;

      for (const [n, b] of rows) {
        b.classList.toggle('is-hover', n === state.hoverLevel);
        b.classList.toggle('is-current', n === state.level);
        if (n === state.level) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      }

      // the right side stays empty until a level is pointed at
      sheetEl.classList.toggle('is-idle', state.mode === 'tower' && !hoverL);
      if (state.mode === 'tower') {
        if (hoverL) setSheet(`p${hoverL.n}`, levelPreview(hoverL));
      } else if (state.mode === 'level') {
        setSheet(`l${l.n}`, levelOpen(l));
      } else if (state.mode === 'room') {
        const room = layoutOf(l).rooms.find((r) => r.id === state.room);
        setSheet(`r${l.n}${room.id}`, roomView(l, room));
      }
      for (const b of sheetEl.querySelectorAll('.rooms button')) b.classList.toggle('is-hover', b.dataset.room === state.hoverRoom);

      // dock
      const crumbs = [building.name];
      if (l) crumbs.push(`Level ${pad(l.n)}`);
      if (state.mode === 'room') crumbs.push(layoutOf(l).rooms.find((r) => r.id === state.room).name);
      crumbsEl.innerHTML = crumbs.map((c) => `<li>${esc(c)}</li>`).join('');
      backEl.hidden = state.mode === 'tower';
      backLabel.textContent = state.mode === 'room' ? 'Floor plan' : 'All levels';
      hintEl.textContent =
        state.mode === 'tower'
          ? state.touch ? 'Tap a level, then tap again to open it' : 'Drag to turn the model · click a level to open it'
          : state.mode === 'level' ? (state.touch ? 'Tap a room' : 'Click a room') : '';
    },
  };
}
