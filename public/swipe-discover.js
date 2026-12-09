// Poet discovery in Swipe (Sam, 9 Dec 2026: "Find your next favorite poet").
//
// - After a Love, a quiet prompt offers "More from <poet>" and "More from <book>".
// - Tapping one turns the feed into that lane, with a label at the top and an x
//   to go back to everything.
// - Poets a reader loves are remembered on this device (no account needed, no
//   database reads) and sent with feed requests, so the server can now and then
//   work in another piece by one of them (functions/poet-discovery.js).
//
// On for everyone on plain Swipe (switch POET_DISCOVERY_FOR_EVERYONE in scroll.js);
// ?discover=0 turns it off on one device, ?discover=1 back on.

const FLAG = 'pp_discover';
const LOVED = 'pp_loved_poets';
const MAX_POETS = 12;

const store = {
  get(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* storage blocked */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* storage blocked */ } },
};

export function discoveryOn(search = globalThis.location?.search || '') {
  const value = new URLSearchParams(search).get('discover');
  if (value === '1') store.set(FLAG, '1');
  if (value === '0') store.set(FLAG, '0');
  return store.get(FLAG) !== '0';
}

export function lovedPoets() {
  try { const list = JSON.parse(store.get(LOVED) || '[]'); return Array.isArray(list) ? list.filter((x) => typeof x === 'string').slice(0, MAX_POETS) : []; }
  catch { return []; }
}
export function rememberLovedPoet(name) {
  const poet = String(name || '').trim();
  if (!poet) return;
  const list = [poet, ...lovedPoets().filter((x) => x.toLowerCase() !== poet.toLowerCase())].slice(0, MAX_POETS);
  store.set(LOVED, JSON.stringify(list));
}

const CSS = `
.pp-discover-chips{position:fixed;left:12px;right:12px;bottom:calc(120px + env(safe-area-inset-bottom));display:flex;gap:8px;z-index:30;background:#000;animation:pp-discover-up .3s ease-out}
@keyframes pp-discover-up{from{transform:translateY(16px);opacity:0}to{transform:none;opacity:1}}
.pp-discover-chip{flex:1 1 auto;min-width:0;border:1px solid #6b6b6b;background:#161616;color:#fff;border-radius:999px;padding:7px 12px;font:600 13px/1.2 system-ui,-apple-system,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.pp-discover-lane{display:flex;align-items:center;gap:8px;margin:4px 12px 8px;padding:7px 8px 7px 14px;border-radius:999px;background:#1e1e1e;border:1px solid #444;color:#fff;font:600 14px/1.2 system-ui,-apple-system,sans-serif;width:max-content;max-width:calc(100% - 24px)}
.pp-discover-lane span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pp-discover-lane button{border:0;background:transparent;color:#fff;font:20px/1 system-ui;opacity:.8;width:28px;height:28px;border-radius:50%;cursor:pointer}
.pp-discover-because{margin:0 0 6px;text-align:center;font:italic 13px Georgia,serif;color:#d9c8a6}`;
function style() {
  if (document.getElementById('pp-discover-style')) return;
  const el = document.createElement('style');
  el.id = 'pp-discover-style';
  el.textContent = CSS;
  document.head.append(el);
}

let chips = null;
export function hideChips() { chips?.remove(); chips = null; }

// item: the card just loved. onPick({ kind: 'poet'|'book', value, label }).
export function showChips(item, onPick) {
  hideChips();
  const poet = String(item?.author || '').trim();
  const book = String(item?.book || '').trim();
  const relation = String(item?.bookRelation || '').toLowerCase();
  if (!poet || item?.classic) return;
  style();
  chips = document.createElement('div');
  chips.className = 'pp-discover-chips';
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Find more like this');
  const add = (kind, value, title, note) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pp-discover-chip';
    button.textContent = title + ' ›';
    button.title = note;
    button.addEventListener('click', () => { hideChips(); onPick({ kind, value, label: kind === 'poet' ? value : book }); });
    chips.append(button);
  };
  add('poet', poet, 'More from ' + poet, 'Find your next favorite poet');
  if (book && relation !== 'none' && relation !== 'related') add('book', book, 'More from this book', book);
  document.body.append(chips);
}

let laneLabel = null;
export function showLane(header, lane, onLeave) {
  hideLane();
  style();
  laneLabel = document.createElement('div');
  laneLabel.className = 'pp-discover-lane';
  const text = document.createElement('span');
  text.textContent = 'More from ' + lane.label;
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Back to all poems');
  close.textContent = '×';
  close.addEventListener('click', onLeave);
  laneLabel.append(text, close);
  const menu = header.querySelector('#account-menu');
  if (menu) menu.before(laneLabel); else header.append(laneLabel);
}
export function hideLane() { laneLabel?.remove(); laneLabel = null; }

export function markWoven(card, poet) {
  if (!card || card.querySelector('.pp-discover-because')) return;
  style();
  const note = document.createElement('p');
  note.className = 'pp-discover-because';
  note.textContent = 'Because you loved ' + poet;
  const spot = card.querySelector('.post-attribution');
  if (spot) spot.prepend(note); else card.prepend(note);
}
