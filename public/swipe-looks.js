// Swipe looks (Sam, Dec 9 2026: "beta test a version of swipe that does the
// book page look", as an alternate option in the Account menu; Sam OK'd it live
// for everyone the same night).
// - Everyone sees "Look" in the Account menu (was "Look (beta)" until Dec 11 2026):
//   Book page (default since Dec 11 2026), Dark mode (the original Swipe) or Typewriter.
//   New visitors get Book page; switching is one tap and is remembered.
// - The choice is remembered on the device; switching reloads so each look starts clean.
// - Undo: set LOOKS_ON to false below; Swipe goes back to today's look for everyone.
// - Sam (Dec 9): the other four paper looks are roadmapped for testing later.
// - Book page: cream heavy-tooth book paper (texture BP-PAPER-0013, cut from the
//   Andrea Gibson Lord of the Butterflies interior photo; PIG "Paper textures"
//   catalog, batch-02), lightened to a page tone, ink-black serif type.
// - Typewriter (Sam OK'd Dec 9 2026, "do your suggestions"): the typewriter mode that
//   the typewriter intro starts (swipe-typewriter.js) is also a look anyone can pick.
//   Only one look applies at a time: typewriter wins over Book page (no mixing).
// - Excerpt size on Book page (Sam, Dec 9 2026: "could it be taller without looking too
//   goofy for the excerpts"): see EXCERPT_SIZE below. Full poems keep scrolling as today.
//   Dec 11 2026 (Sam: the new looks handle the space above and below the poem worse):
//   Typewriter excerpts fill the sheet too, and Book page graphics lose the flat
//   plate that shrank them, keeping only a shadow on the picture itself.
// Roadmap: ROADMAP.md "Swipe paper looks".

export const LOOKS_ON = true;
const LOOK_KEY = 'pp_swipe_look';
// Sam, Dec 11 2026: "switch over to book page and make 'today' formally dark mode".
// Book page is the default; the original black Swipe is offered as Dark mode (its id
// stays 'today' so devices that picked it keep it). Undo: DEFAULT_LOOK = 'today'.
export const DEFAULT_LOOK = 'book';
export const LOOKS = [
  { id: 'book', label: 'Book page' },
  { id: 'today', label: 'Dark mode' },
  { id: 'typewriter', label: 'Typewriter' },
];
const FONTS = 'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=swap';

const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
const write = (key, value) => { try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch (_) {} };

// Which look to use, from the opened URL (/posts-swipe?look=book|today; not /m,
// where unknown settings send phones to the classic view) and what the device remembers.
export function lookState(search, stored, on = LOOKS_ON) {
  if (!on) return { on: false, look: 'today', remember: undefined };
  const urlLook = new URLSearchParams(search || '').get('look');
  const known = id => LOOKS.some(l => l.id === id);
  const look = known(urlLook) ? urlLook : known(stored) ? stored : DEFAULT_LOOK;
  return { on: true, look, remember: known(urlLook) ? urlLook : undefined };
}

// How excerpts are sized on the Book page (options shown to Sam Dec 9 2026):
// 'fill'      B: each excerpt grows to fill the page (21-30px), centered top to bottom,
//                without new line breaks the poet didn't make (long ones may wrap from 21px)
// 'fill-dark' C: same as fill, in a heavier weight
// 'up'        A: every excerpt one size up, 21px
// 'today'        unchanged (about 17px on a phone)
export const EXCERPT_SIZE = 'fill';
export const FIT = { floor: 17, wrapFree: 21, max: 30, fill: 0.92 };

// Largest size in [floor, max] that passes fits(size); floor when nothing does.
export function fitFontSize(fits, { floor = FIT.floor, max = FIT.max } = {}) {
  if (!fits(floor)) return floor;
  let lo = floor, hi = max;
  if (fits(hi)) return hi;
  while (hi - lo > 0.25) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid; else hi = mid;
  }
  return Math.floor(lo * 4) / 4;
}

const EXCERPTS = '.post-text-preview:not(.post-full-poem) .poem-lines';
const LINE = 1.45;
function fitExcerpt(lines) {
  if (!fillOn()) return;
  const box = lines.closest('.post-poem');
  if (!box || !box.clientHeight) return;
  const cs = getComputedStyle(box);
  // A typewriter card mid-typing: measure its full words, then put the typing back.
  const typing = [...lines.children].filter(line => line.dataset.twText !== undefined)
    .map(line => { const kept = [...line.childNodes]; line.textContent = line.dataset.twText || '\u00a0'; return () => line.replaceChildren(...kept); });
  const restore = () => typing.forEach(put => put());
  const room = (box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) * FIT.fill;
  const wraps = () => {
    const lh = parseFloat(lines.style.fontSize) * LINE;
    let n = 0;
    for (const line of lines.children) if (line.getBoundingClientRect().height > lh * 1.4) n++;
    return n;
  };
  // Typewriter's wide letters never get breaks the poet didn't make.
  const wrapFree = document.body.classList.contains('pp-typewriter') ? FIT.floor : FIT.wrapFree;
  lines.style.fontSize = '18px';
  const poetWraps = wraps();
  const size = fitFontSize(size => {
    lines.style.fontSize = size + 'px';
    return lines.scrollHeight <= room && (size <= wrapFree || wraps() <= poetWraps);
  });
  lines.style.fontSize = size + 'px';
  lines.dataset.fit = String(size);
  restore();
}
let fitting = false;
function startExcerptFit() {
  if (fitting) return;
  fitting = true;
  const feed = document.getElementById('feed') || document.body;
  const fitAll = root => root.querySelectorAll?.(EXCERPTS).forEach(fitExcerpt);
  // Cards arrive in batches; fit each once it is in the page (fonts can change widths).
  new MutationObserver(records => records.forEach(r => r.addedNodes.forEach(node => {
    if (node.nodeType !== 1) return;
    if (node.matches(EXCERPTS)) fitExcerpt(node); else fitAll(node);
  }))).observe(feed, { childList: true, subtree: true });
  fitAll(document);
  document.fonts?.ready.then(() => fitAll(document));
  let timer;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => fitAll(document), 150); });
  // The typewriter intro can switch looks after cards are already on screen.
  let was = fillOn();
  new MutationObserver(() => { const now = fillOn(); if (now && !was) fitAll(document); was = now; }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
export const EXCERPT_STYLE = {
  up: `.pp-book ${EXCERPTS}{font-size:21px;line-height:1.55}`,
  fill: `:is(.pp-book,.pp-typewriter) .post-text-preview:not(.post-full-poem) .post-poem{align-self:stretch;height:100%;max-height:none;display:flex;flex-direction:column;justify-content:center;padding:20px 24px}
:is(.pp-book,.pp-typewriter) ${EXCERPTS}{line-height:${LINE}}`,
};
EXCERPT_STYLE['fill-dark'] = EXCERPT_STYLE.fill + `\n.pp-book ${EXCERPTS}{font-weight:500}`;
// Excerpts fill the page in the paper looks only (Book page; Typewriter since Dec 11 2026).
const FILL_LOOKS = ['pp-book', 'pp-typewriter'];
const fillOn = () => FILL_LOOKS.some(c => document.body.classList.contains(c));

const PAPER = '/swipe-looks/paper-cream.jpg';
export const BOOK_STYLE = `
body.pp-book{--bk-paper:#efe6d3;--bk-ink:#211d18;--bk-soft:#5b5246;--bk-rule:rgba(42,34,23,.16);
  --bk-serif:"EB Garamond",Georgia,"Times New Roman",serif;--paper:var(--bk-paper);--ink:var(--bk-ink);
  background:var(--bk-paper) url(${PAPER}) 0 0/512px;color:var(--bk-ink)}
html:has(body.pp-book){background:var(--bk-paper)}
body.pp-book::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:9;
  background:radial-gradient(125% 90% at 55% 40%,transparent 58%,rgba(107,85,47,.16) 100%)}
.pp-book .site-header{background:var(--bk-paper) url(${PAPER}) 0 0/512px;border-bottom:1px solid var(--bk-rule);color:var(--bk-ink)}
.pp-book .brand{font-family:var(--bk-serif);color:var(--bk-ink)}
.pp-book .site-header .variant,.pp-book #account-toggle{color:var(--bk-soft)}
.pp-book .account-menu{background:#f6efe0;color:var(--bk-ink);border:1px solid var(--bk-rule);box-shadow:0 10px 24px rgba(60,44,20,.22)}
.pp-book .account-menu a,.pp-book .account-menu button,.pp-book .account-menu p{color:var(--bk-ink)}
.pp-book .account-menu button{background:transparent;border-color:rgba(42,34,23,.35)}
.pp-book .contest-winners-promo{background:#f7f0e2;border-color:var(--bk-rule);color:var(--bk-ink)}
.pp-book .post-card,.pp-book .post-frame,.pp-book .post-art,.pp-book .post-poem,.pp-book .post-attribution,.pp-book .feed-footer{background:transparent}
.pp-book .post-poem{color:var(--bk-ink)}
.pp-book .post-poem .poem-lines{font-family:var(--bk-serif);text-shadow:0 0 .4px rgba(31,27,22,.65)}
.pp-book .post-text-preview .post-poem{mask-image:none}
.pp-book .post-credit-kind{font-family:var(--bk-serif);font-style:italic;color:var(--bk-soft)}
.pp-book .post-credit-title{font-family:var(--bk-serif);color:var(--bk-ink)}
.pp-book .post-credit-author{color:var(--bk-soft)}
.pp-book .post-open-hint,.pp-book .post-unavailable,.pp-book #feed-status{color:var(--bk-soft)}
.pp-book .post-art img,.pp-book .post-art video{filter:drop-shadow(0 1px 1.5px rgba(59,44,20,.3)) drop-shadow(0 6px 8px rgba(59,44,20,.22))}
.pp-book .swipe-review-dock{background:linear-gradient(rgba(239,230,211,0),var(--bk-paper) 22%);color:var(--bk-ink)}
.pp-book .swipe-review .vote-button{background:rgba(255,248,232,.35);border:1.4px solid #3b3226;color:#2b241b}
.pp-book .swipe-review .vote-button[aria-pressed="true"]{border:2px solid var(--bk-ink);background:rgba(120,90,40,.12)}
.pp-book .swipe-review svg[fill="#000"]{fill:#f6efe0}
.pp-book .swipe-review .card-status{color:var(--bk-soft)}
.pp-book .swipe-zoom-tools button{background:#f7f0e2;color:var(--bk-ink);border-color:rgba(42,34,23,.35)}
.pp-book .swipe-zoom-status{background:transparent;color:var(--bk-soft)}
.pp-book .post-info-sheet,.pp-book .post-info-sheet .post-dialog-toolbar{background:#f6efe0;color:var(--bk-ink);border-color:var(--bk-rule)}
.pp-book .post-info-sheet a{color:#6b3a12}
.pp-book #load-more{background:#f7f0e2;color:var(--bk-ink);border-color:rgba(42,34,23,.35)}`;

const MENU_STYLE = `
.pp-looks{border-top:1px solid rgba(128,128,128,.35);margin-top:6px;padding-top:8px}
.pp-looks p{margin:0 0 6px;font-size:12px;opacity:.75;letter-spacing:.04em;text-transform:uppercase}
.pp-looks div{display:flex;flex-wrap:wrap;gap:6px}
.account-menu .pp-looks button{min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #888;background:transparent;color:#fff;opacity:1;font:inherit;font-size:14px;cursor:pointer}
.account-menu .pp-looks button[aria-pressed="true"]{background:#fff;color:#000;border-color:#fff;font-weight:600}
.pp-book .account-menu .pp-looks button{color:#211d18;border-color:rgba(42,34,23,.45)}
.pp-book .account-menu .pp-looks button[aria-pressed="true"]{background:#211d18;color:#f6efe0;border-color:#211d18}`;

function addStyle(css, id) {
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  document.head.append(style);
}

function startBookLook() {
  if (document.body.classList.contains('pp-typewriter')) return; // the typewriter intro already took over
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = FONTS;
  document.head.append(fonts);
  addStyle(BOOK_STYLE, 'pp-book-style');
  document.body.classList.add('pp-book');
  startExcerptSize();
}
function startExcerptSize() {
  if (EXCERPT_STYLE[EXCERPT_SIZE]) addStyle(EXCERPT_STYLE[EXCERPT_SIZE], 'pp-book-excerpts');
  if (EXCERPT_SIZE.startsWith('fill')) startExcerptFit();
}

function addSwitcher(current) {
  const menu = document.getElementById('account-menu');
  if (!menu || menu.querySelector('.pp-looks')) return;
  addStyle(MENU_STYLE, 'pp-looks-style');
  const box = document.createElement('section');
  box.className = 'pp-looks';
  box.setAttribute('aria-label', 'Look');
  box.innerHTML = '<p>Look</p><div></div>';
  for (const look of LOOKS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = look.label;
    button.dataset.look = look.id;
    button.setAttribute('aria-pressed', String(look.id === current));
    button.addEventListener('click', () => {
      if (look.id === current) return;
      write(LOOK_KEY, look.id);
      window.ppTrack?.('look_switch', { look: look.id });
      location.reload();
    });
    box.lastChild.append(button);
  }
  menu.append(box);
}

export function startLooks(search) {
  const state = lookState(search, read(LOOK_KEY));
  if (!state.on) return state;
  if (state.remember) write(LOOK_KEY, state.remember);
  const look = document.body.classList.contains('pp-typewriter') ? 'typewriter' : state.look;
  addSwitcher(look);
  document.body.dataset.look = look;
  if (look === 'book') startBookLook();
  // Typewriter also comes from the typewriter intro; fitting waits for its class.
  else startExcerptSize();
  if (look === 'typewriter') {
    import(new URL('./swipe-typewriter.js', import.meta.url).href)
      .then(mode => mode.startTypewriterMode()).catch(() => {});
  }
  return state;
}
