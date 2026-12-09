// Swipe looks (Sam, Dec 9 2026: "beta test a version of swipe that does the
// book page look", as an alternate option in the Account menu; Sam OK'd it live
// for everyone the same night).
// - Everyone sees "Look (beta)" in the Account menu: Today (default) or Book page.
//   Today's Swipe is unchanged unless a visitor picks Book page.
// - The choice is remembered on the device; switching reloads so each look starts clean.
// - Undo: set LOOKS_ON to false below; Swipe goes back to today's look for everyone.
// - Sam (Dec 9): the other four paper looks are roadmapped for testing later.
// - Book page: cream heavy-tooth book paper (texture BP-PAPER-0013, cut from the
//   Andrea Gibson Lord of the Butterflies interior photo; PIG "Paper textures"
//   catalog, batch-02), lightened to a page tone, ink-black serif type.
// - Typewriter (Sam OK'd Dec 9 2026, "do your suggestions"): the typewriter mode that
//   the typewriter intro starts (swipe-typewriter.js) is also a look anyone can pick.
//   Only one look applies at a time: typewriter wins over Book page (no mixing).
// Roadmap: ROADMAP.md "Swipe paper looks".

export const LOOKS_ON = true;
const LOOK_KEY = 'pp_swipe_look';
export const LOOKS = [
  { id: 'today', label: 'Today' },
  { id: 'book', label: 'Book page' },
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
  const look = known(urlLook) ? urlLook : known(stored) ? stored : 'today';
  return { on: true, look, remember: known(urlLook) ? urlLook : undefined };
}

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
.pp-book .post-art img,.pp-book .post-art video{background:#fbf6ea;padding:8px;box-shadow:0 1px 2px rgba(59,44,20,.25),0 8px 18px -8px rgba(59,44,20,.4)}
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
}

function addSwitcher(current) {
  const menu = document.getElementById('account-menu');
  if (!menu || menu.querySelector('.pp-looks')) return;
  addStyle(MENU_STYLE, 'pp-looks-style');
  const box = document.createElement('section');
  box.className = 'pp-looks';
  box.setAttribute('aria-label', 'Look (beta)');
  box.innerHTML = '<p>Look (beta)</p><div></div>';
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
  if (look === 'typewriter') {
    import(new URL('./swipe-typewriter.js', import.meta.url).href)
      .then(mode => mode.startTypewriterMode()).catch(() => {});
  }
  return state;
}
