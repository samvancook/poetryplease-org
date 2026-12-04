import { renderPostCard } from './post-cards.js';
import { attachGraphicZoom } from './graphic-zoom.js';

let observer;
let current;
let dock;
const visible = new Map();
const zooms = new WeakMap();
const graphicStarts = new WeakMap();

// Cards start below the fixed header. The header can be taller than its usual
// 64px (for example with the contest promo), so publish its real height.
function trackHeaderHeight() {
  const header = document.querySelector('.posts-swipe .site-header');
  if (!header) return;
  const update = () => {
    const height = Math.ceil(header.getBoundingClientRect().height);
    if (height) document.body.style.setProperty('--swipe-top', height + 'px');
  };
  update();
  if (typeof ResizeObserver === 'function') new ResizeObserver(update).observe(header);
}
if (typeof document !== 'undefined') trackHeaderHeight();

function loadNearbyGraphics(card) {
  for (const nearby of [card, card?.nextElementSibling]) {
    if (nearby && !nearby.hidden) graphicStarts.get(nearby)?.();
  }
}

function parkResponse() {
  if (current) zooms.get(current)?.reset();
  const response = dock?.firstElementChild;
  if (response) {
    response.hidden = true;
    if (current?.isConnected) current.append(response);
    else response.remove();
  }
  current?.classList.remove('swipe-current');
  current = null;
  if (dock) dock.hidden = true;
}
function activate(card) {
  if (card === current || !card.isConnected) return;
  parkResponse();
  current = card;
  loadNearbyGraphics(card);
  current.classList.add('swipe-current');
  const response = card.querySelector('.swipe-review');
  response.hidden = false;
  dock.append(response);
  dock.hidden = false;
}

export function resetSwipeReview() {
  observer?.disconnect();
  visible.clear();
  parkResponse();
}

export function observeSwipeCards(cards) {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) visible.set(entry.target, entry.intersectionRatio);
    const next = [...visible].filter(([card]) => card.isConnected && !card.hidden)
      .sort((a, b) => b[1] - a[1])[0];
    if (next?.[1] >= .55) activate(next[0]);
    else parkResponse();
  }, { threshold: [0, .55, 1] });
  for (const card of cards) if (card.isConnected && !card.hidden) observer.observe(card);
}

// Test only (?cue=fade or ?cue=pulse, remembered for the tab; ?cue=off clears):
// show when a full poem runs past the screen. Without the flag nothing changes.
const poemCue = (() => {
  try {
    const value = new URLSearchParams(location.search).get('cue');
    if (value === 'fade' || value === 'pulse') sessionStorage.setItem('pp_poem_cue', value);
    if (value === 'off') sessionStorage.removeItem('pp_poem_cue');
    const saved = sessionStorage.getItem('pp_poem_cue');
    return saved === 'fade' || saved === 'pulse' ? saved : '';
  } catch { return ''; }
})();
const POEM_CUE_CSS = `
.poem-cue{position:absolute;z-index:2;opacity:0;pointer-events:none;transition:opacity .25s;cursor:pointer;-webkit-tap-highlight-color:transparent}
.poem-has-more .poem-cue{opacity:1;pointer-events:auto}
.poem-cue-fade{right:14px;bottom:10px;padding:7px 13px;border:1px solid #777;border-radius:999px;background:#000d;color:#fff;font:600 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.02em}
body.poem-cue-mode-fade .poem-has-more .post-full-poem .post-poem{-webkit-mask-image:linear-gradient(#000 78%,transparent);mask-image:linear-gradient(#000 78%,transparent)}
.poem-cue-pulse{right:2px;bottom:0;width:44px;height:44px;display:grid;place-items:center}
.poem-cue-pulse::after{content:"";width:12px;height:12px;border-radius:50%;background:#f3d27a;opacity:.5}
.swipe-current.poem-has-more .poem-cue-pulse::after{animation:poem-cue-pulse 1.3s ease-out .5s 2 both}
@keyframes poem-cue-pulse{0%{opacity:1;box-shadow:0 0 0 0 #f3d27acc}70%{opacity:1;box-shadow:0 0 0 16px #f3d27a00}100%{opacity:.5;box-shadow:0 0 0 0 #f3d27a00}}
@media (prefers-reduced-motion:reduce){.swipe-current.poem-has-more .poem-cue-pulse::after{animation:none;opacity:.85}}
`;
// Test only (?icons=1 / ?icons=0, remembered for the tab): vote buttons show
// just their icons. Each button keeps its spoken name (aria-label).
(() => {
  let on = false;
  try {
    const value = new URLSearchParams(location.search).get('icons');
    if (value === '1') sessionStorage.setItem('pp_icon_votes', '1');
    if (value === '0') sessionStorage.removeItem('pp_icon_votes');
    on = sessionStorage.getItem('pp_icon_votes') === '1';
  } catch { /* No storage: leave the labels. */ }
  if (!on) return;
  const style = document.createElement('style');
  style.textContent = `.posts-swipe .swipe-review .vote-button > span:not(.emoji){position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.posts-swipe .swipe-review .vote-button{position:relative;display:grid;place-items:center}
.posts-swipe .swipe-review .vote-button .emoji{font-size:28px;transform:scale(1.2)}`;
  document.head.append(style);
})();

function attachPoemCue(card) {
  const poem = card.querySelector('.post-full-poem .post-poem');
  if (!poem) return;
  if (!document.getElementById('poem-cue-style')) {
    const style = document.createElement('style');
    style.id = 'poem-cue-style';
    style.textContent = POEM_CUE_CSS;
    document.head.append(style);
    document.body.classList.add('poem-cue-mode-' + poemCue);
  }
  const cue = document.createElement('span');
  cue.className = 'poem-cue poem-cue-' + poemCue;
  cue.setAttribute('aria-hidden', 'true');
  if (poemCue === 'fade') cue.textContent = 'more \u2193';
  poem.parentElement.append(cue);
  const update = () => {
    const more = poem.scrollHeight - poem.clientHeight > 4;
    const atEnd = poem.scrollTop + poem.clientHeight >= poem.scrollHeight - 8;
    card.classList.toggle('poem-has-more', more && !atEnd);
  };
  poem.addEventListener('scroll', update, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(update).observe(poem);
  cue.addEventListener('click', event => {
    // The cue sits inside the card's open button: scroll the poem instead of opening it.
    event.preventDefault();
    event.stopPropagation();
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    poem.scrollBy({ top: poem.clientHeight * 0.7, behavior: smooth ? 'smooth' : 'auto' });
  });
  requestAnimationFrame(update);
}

export function renderSwipeCard(item, options) {
  if (!dock) {
    dock = document.createElement('div');
    dock.className = 'swipe-review-dock';
    dock.hidden = true;
    document.body.append(dock);
    document.addEventListener('keydown', event => {
      const direction = ['PageDown', 'ArrowDown'].includes(event.key) ? 1 :
        ['PageUp', 'ArrowUp'].includes(event.key) ? -1 : 0;
      if (!direction || !current || document.querySelector('dialog[open]') ||
          event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
      event.preventDefault();
      if (event.repeat) return;
      const cards = [...current.parentElement.children];
      const next = cards[cards.indexOf(current) + direction] ||
        (direction > 0 ? document.getElementById('feed-footer') : null);
      next?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  const card = renderPostCard(item, {
    ...options,
    deferGraphicLoad: (card, start) => graphicStarts.set(card, start),
    createVotes: (item, card) => {
      const response = document.createElement('section');
      response.className = 'swipe-review';
      response.hidden = true;
      response.setAttribute('aria-label', 'Review ' + (item.title || 'this post'));
      response.append(...options.createVotes(item, card));
      card.append(response);
      return [];
    },
  });
  if (poemCue) attachPoemCue(card);
  const zoom = attachGraphicZoom(card);
  if (zoom) zooms.set(card, zoom);
  // Observe after the shared feed appends this card. The majority-visible post
  // owns the fixed controls; scrolling never submits a response.
  queueMicrotask(() => {
    if (!card.isConnected) return;
    // Newly appended batches can supply the active card's next graphic.
    if (current) loadNearbyGraphics(current);
    observeSwipeCards([card]);
  });
  return card;
}
