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

// The short-form winners banner (Sam, 8 Dec 2026): an x closes it, and it also
// goes away once the visitor has swiped past 3 poems. Either way this device
// remembers and doesn't show it again. The winners reading view reuses the
// same spot as a "Back to Swipe" link, so leave that alone.
const PROMO_HIDDEN_KEY = 'pp_winners_promo_hidden';
const PROMO_CARDS = 3;
const promoCardsSeen = new Set();
let promo = null;
function hidePromo(remember) {
  if (!promo) return;
  promo.closest('.contest-promo-wrap')?.remove();
  promo = null;
  if (remember) try { localStorage.setItem(PROMO_HIDDEN_KEY, '1'); } catch { /* storage blocked */ }
}
function setupPromo() {
  const link = document.querySelector('.posts-swipe .site-header .contest-winners-promo');
  // Linked-poem pages (?item=) drop the banner in scroll.js, and the winners
  // reading view reuses the spot for its "Back" link: leave both alone, so no
  // lone x is left behind.
  const params = new URLSearchParams(location.search);
  if (!link || params.get('reading') === '1' || params.get('item')) return;
  let hidden = false;
  try { hidden = localStorage.getItem(PROMO_HIDDEN_KEY) === '1'; } catch { /* storage blocked */ }
  if (hidden) { link.remove(); return; }
  const wrap = document.createElement('div');
  wrap.className = 'contest-promo-wrap';
  link.replaceWith(wrap);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'contest-promo-close';
  close.setAttribute('aria-label', 'Hide the contest winners banner');
  close.textContent = '×';
  close.addEventListener('click', () => hidePromo(true));
  wrap.append(link, close);
  promo = link;
  if (!document.getElementById('contest-promo-style')) {
    const style = document.createElement('style');
    style.id = 'contest-promo-style';
    style.textContent = '.contest-promo-wrap{position:relative}.contest-promo-wrap .contest-winners-promo{padding-right:44px}'
      + '.contest-promo-close{position:absolute;top:50%;right:18px;transform:translateY(-50%);width:32px;height:32px;border:0;border-radius:50%;background:transparent;color:#234c52;font:22px/1 system-ui,sans-serif;cursor:pointer}'
      + '.contest-promo-close:focus-visible{outline:2px solid #234c52}'
      + '.contest-promo-wrap .contest-winners-promo .arrow{margin-right:4px}';
    document.head.append(style);
  }
}
if (typeof document !== 'undefined' && typeof location !== 'undefined') setupPromo();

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
// Called whenever a different card becomes the active one (scroll.js uses it to
// clear the poet-discovery prompt).
let cardChange = null;
export function onSwipeCardChange(handler) { cardChange = handler; }
function activate(card) {
  if (card === current || !card.isConnected) return;
  try { cardChange?.(card); } catch { /* never block swiping */ }
  parkResponse();
  current = card;
  loadNearbyGraphics(card);
  current.classList.add('swipe-current');
  if (promo && card.dataset.itemId) {
    promoCardsSeen.add(card.dataset.itemId);
    if (promoCardsSeen.size > PROMO_CARDS) hidePromo(true);
  }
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

// When a full poem runs past the screen, its last lines fade and a "more"
// chip sits in the bottom-right corner. Tapping it scrolls the poem; the cue
// goes away at the end. (Sam picked this over a pulsing light, Dec 3 2026.)
const POEM_CUE_CSS = `
.poem-cue{position:absolute;z-index:2;opacity:0;pointer-events:none;transition:opacity .25s;cursor:pointer;-webkit-tap-highlight-color:transparent}
.poem-has-more .poem-cue{opacity:1;pointer-events:auto}
.poem-cue{right:14px;bottom:10px;padding:7px 13px;border:1px solid #777;border-radius:999px;background:#000d;color:#fff;font:600 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.02em}
body.posts-swipe .poem-has-more .post-full-poem .post-poem{-webkit-mask-image:linear-gradient(#000 78%,transparent);mask-image:linear-gradient(#000 78%,transparent)}
`;
function attachPoemCue(card) {
  const poem = card.querySelector('.post-full-poem .post-poem');
  if (!poem) return;
  if (!document.getElementById('poem-cue-style')) {
    const style = document.createElement('style');
    style.id = 'poem-cue-style';
    style.textContent = POEM_CUE_CSS;
    document.head.append(style);
  }
  const cue = document.createElement('span');
  cue.className = 'poem-cue';
  cue.setAttribute('aria-hidden', 'true');
  cue.textContent = 'more \u2193';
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
  attachPoemCue(card);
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
