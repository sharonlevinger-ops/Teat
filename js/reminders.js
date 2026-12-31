// Reminders shown when the journal is opened (or brought back to the screen).
// Everything stays on the device: no server, no push.
import { state } from './store.js';
import { icon } from './icons.js';
import { esc, openSheet, todayStr, daysUntil, fmtDateLong, pad } from './util.js';
import { openEventSheet, eventPlace } from './views/calendar.js';
import { openNavigate } from './maps.js';

/** Options offered on an event. Missing value = remind on the day itself. */
export const REMIND_OPTIONS = [
  ['off', 'ללא תזכורת'],
  ['0', 'ביום עצמו'],
  ['1', 'יום לפני + ביום עצמו'],
  ['2', 'יומיים לפני + ביום עצמו'],
  ['3', '3 ימים לפני + ביום עצמו'],
  ['7', 'שבוע לפני + ביום עצמו'],
  ['14', 'שבועיים לפני + ביום עצמו'],
];
/** Options for one event (keeps a custom value such as "5 ימים" said by voice). */
export function remindOptionsFor(e) {
  const v = remindOf(e);
  return REMIND_OPTIONS.some(([x]) => x === v) ? REMIND_OPTIONS : [...REMIND_OPTIONS, [v, `${v} ימים לפני + ביום עצמו`]];
}
export const remindOf = (e) => (e.remind == null ? '0' : String(e.remind));
export const remindLabel = (e) => (REMIND_OPTIONS.find(([v]) => v === remindOf(e)) || REMIND_OPTIONS[1])[1];

const SEEN_KEY = 'yoman2.remindSeen';
const nowHM = () => { const n = new Date(); return `${pad(n.getHours())}:${pad(n.getMinutes())}`; };
const keyOf = (e) => `${e.id}|${e.date}|${e.time || ''}`;

/** Events whose reminder is due today, soonest first. */
export function dueReminders() {
  const hm = nowHM();
  const out = [];
  for (const e of state.events) {
    const r = remindOf(e);
    if (r === 'off' || !e.date) continue;
    const days = daysUntil(e.date);
    if (days < 0 || days > +r) continue;
    if (days === 0 && e.time && e.time < hm) continue; // already happened today
    out.push({ ev: e, days });
  }
  return out.sort((a, b) => a.days - b.days || (a.ev.time || '00:00').localeCompare(b.ev.time || '00:00'));
}

function readSeen() {
  try {
    const s = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
    return s.day === todayStr() ? new Set(s.keys || []) : new Set();
  } catch { return new Set(); }
}
function markSeen(items) {
  const seen = readSeen();
  items.forEach(({ ev }) => seen.add(keyOf(ev)));
  localStorage.setItem(SEEN_KEY, JSON.stringify({ day: todayStr(), keys: [...seen] }));
}

/** An event the user just created or edited doesn't need a popup the same day. */
export function markEventSeen(ev) { if (ev?.id) markSeen([{ ev }]); }

const whenText = (days) => (days === 0 ? 'היום' : days === 1 ? 'מחר' : days === 2 ? 'מחרתיים' : `בעוד ${days} ימים`);

let openSheetRef = null;
/**
 * Show the reminders popup. Without `force`, it appears only when there is a
 * reminder that was not yet acknowledged today.
 */
export function showReminders({ force = false } = {}) {
  const items = dueReminders();
  if (!items.length) {
    if (force) openSheet({ title: 'תזכורות', body: `<div class="empty"><p>אין תזכורות להיום 🙂</p></div>` });
    return false;
  }
  const seen = readSeen();
  if (!force && items.every(({ ev }) => seen.has(keyOf(ev)))) return false;
  if (openSheetRef) return true;

  const body = document.createElement('div');
  const groups = [];
  items.forEach((it) => {
    const g = whenText(it.days);
    let grp = groups.find((x) => x.name === g);
    if (!grp) groups.push((grp = { name: g, days: it.days, list: [] }));
    grp.list.push(it);
  });
  body.innerHTML = groups.map((g) => `
    <div class="section-title">${icon('bell', 15)} ${g.name}${g.days > 0 ? ` · ${esc(fmtDateLong(g.list[0].ev.date))}` : ''}</div>
    <div class="list">${g.list.map(({ ev }) => {
      const pl = eventPlace(ev);
      return `<div class="row plain tappable rem-row" data-rem-open="${ev.id}">
        <div class="rem-time">${ev.time ? esc(ev.time) : 'כל היום'}</div>
        <div class="grow"><div class="rem-title">${esc(ev.title)}</div>
          ${pl.address ? `<div class="rem-meta">${icon('pin', 12)} ${esc(pl.name || pl.address)}</div>` : ''}
          ${ev.notes ? `<div class="rem-meta">${esc(ev.notes.split('\n')[0])}</div>` : ''}</div>
        ${pl.address ? `<button class="btn-text rem-nav" data-rem-nav="${ev.id}" aria-label="ניווט">${icon('navigation', 18)}</button>` : ''}
      </div>`;
    }).join('')}</div>`).join('') + `
    <button class="btn block" data-rem-ok style="margin-top:22px">הבנתי</button>`;

  const sh = openSheet({
    title: items.length === 1 ? 'תזכורת' : `${items.length} תזכורות`,
    body,
    className: 'rem-sheet',
    onClose: () => { markSeen(items); openSheetRef = null; },
  });
  openSheetRef = sh;
  body.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-rem-nav]');
    if (nav) {
      e.stopPropagation();
      const ev = state.events.find((x) => x.id === nav.dataset.remNav);
      if (ev) { const pl = eventPlace(ev); openNavigate(pl.address, pl.name || ev.title); }
      return;
    }
    const row = e.target.closest('[data-rem-open]');
    if (row) { sh.close(); openEventSheet({ id: row.dataset.remOpen }); return; }
    if (e.target.closest('[data-rem-ok]')) sh.close();
  });
  return true;
}
