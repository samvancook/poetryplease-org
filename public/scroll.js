import { ScrollFeedPager, originalViewerUrl, safeMediaUrl, bookLine, campaignBookUrl, classicsTestOn, provenTestValue } from './scroll-feed-core.js';
import { renderPostCard, closePostDetails, sharePost } from './post-cards.js';
import { renderSwipeCard, resetSwipeReview, observeSwipeCards, onSwipeCardChange } from './posts-swipe.js';
import { linkedItemPage, chapbookLaneFilters, workshopLaneFilters, bookLinkLane } from './mobile-entry.js?v=20261030-chapbook-embed';
import { createReadingReturn } from './swipe-reading.js';
import { createFeedLoader } from './feed-startup.js?v=20261107';

const $ = (id) => document.getElementById(id);
const auth = firebase.auth();
const initial = new URLSearchParams(location.search);
$('original-view').href = '/m-classic';
const postVariant = document.body.dataset.feedVariant === 'posts';
const swipeVariant = document.body.dataset.feedMode === 'swipe';
const linkedItemId = swipeVariant ? String(initial.get('item') || '').trim() : '';
const contestEvent = swipeVariant && initial.get('catalog') === 'Contest' && initial.get('type')?.toUpperCase() === 'QI'
  && initial.get('locked') === '1' && initial.get('reading') === '1'
  ? String(initial.get('event') || '').trim() : '';
const contestReading = !!contestEvent && !linkedItemId;
const outlineReviewIcon = document.body.dataset.reviewIcons === 'outline'
  ? (await import('./review-icons.js')).createReviewIcon : null;
const votes = [['moved me', '❤️', 'Love'], ['meh', '😐', 'Meh'], ['like', '👍', 'Like'], ['dislike', '👎', 'Dislike']];
let account = null;
let ownAuthor = '';
let automaticPages = true;
let sessionVotes = 0;
// Test link only (?classics=1): ask the server to mix public-domain classics in.
const classicsTest = swipeVariant && classicsTestOn();
// Test link only (?proven=1 or ?proven=broad): plain Swipe shows proven pieces first.
const provenTest = swipeVariant ? provenTestValue() : null;
// Poet discovery (swipe-discover.js). On for everyone on plain Swipe since 9 Dec 2026
// (Sam: "Just push it live"). OFF SWITCH: set POET_DISCOVERY_FOR_EVERYONE = false; then only
// devices that opened /posts-swipe?discover=1 get it. ?discover=0 turns it off on one device.
// Loaded in the background after startup, so Swipe never waits for it.
const POET_DISCOVERY_FOR_EVERYONE = true;
const discoverFlag = swipeVariant && !contestReading && (() => {
  const value = initial.get('discover');
  try {
    if (value === '1') localStorage.setItem('pp_discover', '1');
    if (value === '0') localStorage.setItem('pp_discover', '0');
    const stored = localStorage.getItem('pp_discover');
    return stored === '1' || (POET_DISCOVERY_FOR_EVERYONE && stored !== '0');
  } catch { return value === '1' || (POET_DISCOVERY_FOR_EVERYONE && value !== '0'); }
})();
let discover = null;
if (discoverFlag) {
  import(new URL('./swipe-discover.js', import.meta.url).href).then(module => {
    discover = module;
    onSwipeCardChange(() => discover.hideChips());
    showLinkLaneLabel();
  }).catch(() => {});
}
// Author Toolkit (swipe-author-tools.js): Download image / Flag issue in Info for an
// author's own posts, the author lane guide, and email sign-in in the Account menu.
// Loaded like poet discovery, outside the startup imports.
const authorKit = swipeVariant
  ? import(new URL('./swipe-author-tools.js', import.meta.url).href).catch(() => null) : Promise.resolve(null);
let wovenAt = 0;
// A book link (/m?book=BOOK, e.g. from a Mailchimp email) opens that book's lane,
// the same lane as "More from this book". Its x leaves for the plain feed.
let linkLane = swipeVariant && !contestReading ? bookLinkLane(location.search) : null;
let linkLaneLabel = linkLane?.book || '';
if (linkLane) {
  const promo = document.querySelector('.contest-winners-promo');
  (promo?.closest('.contest-promo-wrap') || promo)?.remove();
}
function showLinkLaneLabel() {
  if (linkLane && filters.lane === 'book' && filters.book === linkLane.book) {
    discover?.showLane(document.querySelector('.site-header'), { label: linkLaneLabel }, leaveLane);
  }
}
let linkedConsumed = false; // a lane or its x replaces the linked-poem start
let welcomeCalibrated = (() => { try { return localStorage.getItem('pp_welcome_calibrated') === '1'; } catch { return false; } })();
// Starter cards (functions/starter-feed.js): a new visitor's first 10 Swipe cards come
// from a small proven pool. Once card 10 has been on screen, later visits say so and
// get the regular feed. swipe_depth counts how far visitors swipe (analytics only).
const starterSeen = (() => { try { return localStorage.getItem('pp_starter_seen') === '1'; } catch { return false; } })();
const DEPTH_MARKS = new Set([3, 5, 10, 15, 20, 30, 50, 100]);
const cardsSeen = new Set();
const depthObserver = swipeVariant && 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const id = entry.target.dataset?.itemId || entry.target.dataset?.id;
    if (!entry.isIntersecting || !id || cardsSeen.has(id)) continue;
    cardsSeen.add(id);
    depthObserver.unobserve(entry.target);
    const cards = cardsSeen.size;
    if (DEPTH_MARKS.has(cards)) window.ppTrack?.('swipe_depth', { cards, first_visit: starterSeen ? 0 : 1 });
    if (cards === 10 && !starterSeen) { try { localStorage.setItem('pp_starter_seen', '1'); } catch { /* Next visit gets the starter cards again. */ } }
  }
}, { threshold: 0.6 }) : null;
// The scroll view has one mixed feed. URL lane/book filters are intentionally ignored.
let filters = { type: 'PROMO', author: '' };
if (contestReading) {
  document.querySelector('.site-header .variant').textContent = 'Short-form winners';
  const promo = document.querySelector('.contest-winners-promo');
  if (promo) { promo.href = '/m'; promo.textContent = '← Back to Poetry Please Swipe'; }
}
// A linked poem (for example from a text or email) opens first. The
// contest promo hangs below the fixed header and would cover its first lines.
if (linkedItemId) document.querySelector('.contest-winners-promo')?.remove();
const anonymousId = (() => {
  try {
    const saved = localStorage.getItem('pp_anon');
    if (saved) return saved;
    const id = 'local-' + crypto.randomUUID();
    localStorage.setItem('pp_anon', id);
    return id;
  } catch { return 'local-' + crypto.randomUUID(); }
})();

async function api(path, body, signal) {
  const request = async (refresh = false) => {
    const token = await auth.currentUser?.getIdToken(refresh);
    return fetch('/api/' + path, { method: body ? 'POST' : 'GET', signal,
      credentials: 'include', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
  };
  let response = await request();
  if (response.status === 401 && auth.currentUser) response = await request(true);
  if (!response.ok) throw new Error(response.status === 403 ? 'Your account cannot access this action.' : 'Could not connect. Please retry.');
  return response.status === 204 ? null : response.json();
}
function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
// Typewriter mode (swipe-typewriter.js) asks the server to lead with typewriter quote images.
// A link that opens the typewriter intro asks for it from the first page.
// A device that picked Typewriter under Look (beta) (swipe-looks.js) asks for it from the first page too.
function savedLook() { try { return localStorage.getItem('pp_swipe_look'); } catch (_) { return null; } }
function feedLook() {
  return window.ppFeedLook || (initial.get('intro') === 'typewriter' || savedLook() === 'typewriter' ? 'typewriter' : undefined);
}
function isStaff() { return account?.roles?.some((role) => role === 'team' || role === 'admin'); }
function isAuthorOnly() { return account?.roles?.includes('author') && !isStaff(); }
function routeFilters() {
  if (filters.lane) return linkLane ? { book: linkLane.book } : {};
  if (contestReading) return { catalog: 'Contest', event: contestEvent, type: 'QI', locked: '1', reading: '1' };
  if (filters.bookGroup) return { bookGroup: filters.bookGroup, contestYear: filters.contestYear, type: filters.type, book: filters.book };
  if (filters.event) return { event: filters.event };
  return { author: filters.author, ...(initial.get('authorPreview') === '1' && isStaff() ? { authorPreview: '1', locked: '1' } : {}) };
}
function updateRoute() {
  const params = new URLSearchParams();
  if (linkedItemId && !linkedConsumed) params.set('item', linkedItemId);
  for (const [key, value] of Object.entries(routeFilters())) if (value) params.set(key, value);
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params.toString() : ''));
  $('original-view').href = '/m-classic' + (params.size ? '?' + params.toString() : '');
}
let imageZoom = 1;
let imageReturnFocus = null;
let previousOverflow = '';
function setImageZoom(value) {
  imageZoom = Math.max(1, Math.min(4, value));
  $('enlarged-image').style.width = (imageZoom * 100) + '%';
  $('image-zoom-out').disabled = imageZoom === 1;
  $('image-zoom-in').disabled = imageZoom === 4;
  $('image-zoom-status').textContent = Math.round(imageZoom * 100) + '% · Use + to enlarge. Swipe to move around the image.';
}
function openImage(item, trigger) {
  imageReturnFocus = trigger;
  $('image-viewer-title').textContent = item.title || 'Image';
  $('enlarged-image').src = item.mediaUrl;
  $('enlarged-image').alt = [item.title, item.author].filter(Boolean).join(' · ');
  setImageZoom(1);
  previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  $('image-viewer').showModal();
  $('image-viewport').scrollTop = 0;
  $('image-viewport').scrollLeft = 0;
  $('image-close').focus();
}
$('image-close').addEventListener('click', () => $('image-viewer').close());
$('image-zoom-in').addEventListener('click', () => setImageZoom(imageZoom + .5));
$('image-zoom-out').addEventListener('click', () => setImageZoom(imageZoom - .5));
$('image-viewer').addEventListener('close', () => {
  // A feed reset can close both nested dialogs before this close event runs.
  document.body.style.overflow = postVariant
    ? (document.querySelector('.post-dialog[open]') ? 'hidden' : '')
    : previousOverflow;
  $('enlarged-image').removeAttribute('src');
  imageReturnFocus?.focus({ preventScroll: true });
});
const loader = createFeedLoader({
  feed: $('feed'),
  status: $('feed-status'),
  loadMore: $('load-more'),
  onRetry: () => { automaticPages = true; pager.loadMore(); },
  endMessage: (state) => filters.lane && state.seen.size ? 'That’s everything here for now. Tap × at the top for all poems.' : contestReading && state.seen.size ? 'You’ve reached the end of the winners collection.' : state.seen.size ? 'You’ve reached the end of this queue.' : 'No unreviewed items are available right now.',
});
const pager = new ScrollFeedPager({
  // A linked poem (from a text or email) comes first, then the normal Swipe
  // feed follows it so readers can keep swiping. The marker cursor tells the
  // next request to start the feed from its beginning.
  fetchPage: async (context, signal) => {
    const AFTER_LINKED_ITEM = 'after-linked-item';
    const { linkedItemId: linkedId, ...feedContext } = context;
    if (linkedId && !feedContext.cursor) {
      const page = await linkedItemPage(linkedId, id => api('contentById?' + new URLSearchParams({id}), null, signal));
      return { ...page, hasMore: true, nextCursor: AFTER_LINKED_ITEM };
    }
    if (feedContext.cursor === AFTER_LINKED_ITEM) feedContext.cursor = null;
    return api('fetchFiltered', { ...feedContext, anonId: anonymousId, scroll: !contestReading, limit: swipeVariant && !contestReading ? 3 : 12,
    ...(swipeVariant && !contestReading ? { feedPolicy: 'mobile', servedIds: [...pager.seen], sessionVotes, ...(starterSeen ? { starterSeen: true } : {}), welcome: !auth.currentUser?.email && !welcomeCalibrated, look: feedLook(), ...(classicsTest ? { classics: true } : {}), ...(provenTest ? { proven: provenTest === '0' ? false : provenTest === 'broad' ? 'broad' : true } : {}), ...(discover && discoveryFeed() ? { lovedPoets: discover.lovedPoets(), wovenAt } : {}) } : {}),
    }, signal);
  },
  // On Swipe the footer fills the screen. A reader who reaches it before the next
  // page arrives would stay on it while the new poems load above, out of sight,
  // so move them to the first new poem.
  append: (items, page) => {
    const before = $('feed').children.length;
    const onFooter = swipeVariant && automaticPages && !$('feed-footer').hidden
      && $('feed-footer').getBoundingClientRect().top < innerHeight / 2;
    items.forEach(renderCard);
    if (depthObserver) for (const card of [...$('feed').children].slice(before)) depthObserver.observe(card);
    if (linkLane && linkLaneLabel === linkLane.book) {
      const named = items.find(item => item.book && item.book.toLowerCase() === linkLane.book.toLowerCase());
      if (named) { linkLaneLabel = named.book; showLinkLaneLabel(); }
    }
    if (discover && Array.isArray(page?.woven)) {
      for (const { id, poet } of page.woven) {
        const card = [...$('feed').children].find((el) => el.dataset?.itemId === id);
        if (card && poet) { discover.markWoven(card, poet); wovenAt = pager.seen.size; }
      }
    }
    if (onFooter) $('feed').children[before]?.scrollIntoView({ block: 'start', behavior: 'instant' });
  },
  changed: loader.update,
  clear: () => { discardReading(); if (swipeVariant) resetSwipeReview(); if (postVariant) closePostDetails(); $('feed').replaceChildren(); },
});
// The feed for a reader without an account is the same whether or not the
// sign-in check has answered: the server keys it on pp_anon. So when this
// browser holds no saved account sign-in, the feed starts at once instead of
// waiting for that check. Any doubt (a saved account, a sign-in on its way
// back from Google, storage that cannot be read) waits for the check as before.
async function noSavedAccount() {
  try {
    const firebaseKeys = (store) => Object.keys(store).some((key) => key.startsWith('firebase:'));
    if (firebaseKeys(localStorage) || firebaseKeys(sessionStorage)) return false;
    return await new Promise((resolve) => {
      const open = indexedDB.open('firebaseLocalStorageDb');
      // The sign-in store does not exist yet: leave creating it to the SDK.
      open.onupgradeneeded = () => { open.transaction.abort(); resolve(true); };
      open.onerror = (event) => { event.preventDefault(); resolve(false); };
      open.onblocked = () => resolve(false);
      open.onsuccess = () => {
        const db = open.result;
        const done = (answer) => { db.close(); resolve(answer); };
        try {
          if (!db.objectStoreNames.contains('firebaseLocalStorage')) return done(true);
          const read = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
          read.onerror = () => done(false);
          read.onsuccess = () => done(read.result
            .filter((record) => String(record?.fbase_key).startsWith('firebase:authUser:'))
            .every((record) => record.value?.isAnonymous === true && !record.value.email));
        } catch { done(false); }
      };
    });
  } catch { return false; }
}
// 'waiting': the sign-in check has not answered. 'early': the feed started before it did.
let signInCheck = 'waiting';
const readerIdentity = () => loader.identity ?? (signInCheck === 'early' ? anonymousId : null);
function chooseFilters() {
  // Author ownership and explicit staff preview are access scopes, not browsing filters.
  filters = contestReading
    ? { type: 'QI', catalog: 'Contest', event: contestEvent, eventReading: true, author: '' }
    : { type: 'PROMO', author: ownAuthor };
  // An author's own lane (and staff previewing one) is their book, not the
  // public feed: the contest winners banner doesn't belong at its top.
  if (!contestReading && (isAuthorOnly() || (isStaff() && initial.get('authorPreview') === '1'))) {
    const promo = document.querySelector('.contest-winners-promo');
    (promo?.closest('.contest-promo-wrap') || promo)?.remove();
  }
  const chapbookLane = chapbookLaneFilters(location.search, { staff: isStaff(), authorOnly: isAuthorOnly() });
  if (!contestReading && chapbookLane) {
    filters = chapbookLane;
    document.querySelector('.site-header .variant').textContent = 'Chapbook winners';
  }
  const workshopLane = workshopLaneFilters(location.search);
  if (!contestReading && !chapbookLane && workshopLane && !isAuthorOnly()) {
    filters = workshopLane;
    document.querySelector('.site-header .variant').textContent = 'Workshop clips';
  }
  if (!contestReading && isStaff() && initial.get('authorPreview') === '1') {
    const previewAuthor = String(initial.get('author') || '').trim();
    if (!previewAuthor) throw new Error('An author is required for author preview. Please use the single-item view.');
    filters.author = previewAuthor;
  }
  if (linkLane && !chapbookLane && !workshopLane && !isAuthorOnly()) {
    filters = { ...linkLane };
    showLinkLaneLabel();
  }
}
// The plain Swipe feed (or a poet/book lane opened from it): not a contest,
// chapbook, workshop, author-review or staff-preview view.
function discoveryFeed(includeLane = false) {
  if (contestReading || isAuthorOnly() || filters.bookGroup || filters.event || filters.eventReading) return false;
  if (filters.lane) return includeLane;
  return !filters.author && !filters.book;
}
function enterLane({ kind, value, label }) {
  linkedConsumed = true;
  linkLane = null;
  filters = kind === 'poet' ? { type: 'PROMO', author: value, lane: 'poet' } : { type: 'PROMO', author: '', book: value, lane: 'book' };
  discover?.showLane(document.querySelector('.site-header'), { label }, leaveLane);
  window.ppTrack?.('discover_lane', { kind, value });
  restartFeed().then(() => scrollTo({ top: 0, behavior: 'instant' }));
}
function leaveLane() {
  linkLane = null;
  discover?.hideLane();
  chooseFilters();
  restartFeed().then(() => scrollTo({ top: 0, behavior: 'instant' }));
}

function restartFeed() {
  automaticPages = true;
  updateRoute();
  const linked = linkedItemId && !linkedConsumed;
  const started = pager.reset({ ...filters, ...(linked ? {linkedItemId} : {}), scrollSeed: crypto.randomUUID() });
  // A lone linked poem can leave the footer in view the whole time, so the
  // footer watcher never fires again. Fetch the next page once it shows.
  return linked ? started.then(() => { if (automaticPages && !pager.error) return pager.loadMore(); }) : started;
}

let readingCard, readingFooter, readingClose, readingOrigin;
const reading = createReadingReturn({
  capture: () => {
    const origin = { y: window.scrollY, url: location.href, state: history.state,
      automaticPages, footerHidden: $('feed-footer').hidden, accountHidden: $('account-toggle').hidden };
    readingOrigin = origin;
    automaticPages = false;
    return origin;
  },
  show: (item, first) => {
    closePostDetails();
    resetSwipeReview();
    readingCard?.remove();
    for (const card of $('feed').children) card.hidden = true;
    $('feed-footer').hidden = true;
    $('account-toggle').hidden = true;
    readingCard = makePostCard(item);
    $('feed').append(readingCard);
    if (first) {
      readingClose = node('button', 'post-close', '×');
      readingClose.type = 'button';
      readingClose.setAttribute('aria-label', 'Return to where you were');
      readingClose.addEventListener('click', () => history.back());
      $('account-toggle').after(readingClose);
      readingFooter = node('section', 'feed-footer');
      const resume = node('button', '', 'Continue browsing');
      resume.type = 'button';
      resume.addEventListener('click', () => history.back());
      readingFooter.append(resume);
      $('feed').after(readingFooter);
    }
    const params = new URLSearchParams(location.search);
    params.set('item', item.id);
    history[first ? 'pushState' : 'replaceState']({ ppReading: true }, '', location.pathname + '?' + params);
    window.scrollTo({ top: 0, behavior: 'instant' });
    readingClose.focus({ preventScroll: true });
  },
  restore: origin => {
    closePostDetails();
    resetSwipeReview();
    readingCard?.remove();
    readingFooter?.remove();
    readingClose?.remove();
    readingCard = readingFooter = readingClose = readingOrigin = null;
    for (const card of $('feed').children) card.hidden = false;
    $('feed-footer').hidden = origin.footerHidden;
    $('account-toggle').hidden = origin.accountHidden;
    automaticPages = origin.automaticPages;
    window.scrollTo({ top: origin.y, behavior: 'instant' });
    observeSwipeCards($('feed').children);
    const source = [...$('feed').children].find(card => card.getBoundingClientRect().top >= -1);
    source?.querySelector('.post-open')?.focus({ preventScroll: true });
  },
});
function discardReading() {
  if (!reading.active) return;
  history.replaceState(readingOrigin.state, '', readingOrigin.url);
  $('account-toggle').hidden = readingOrigin.accountHidden;
  $('feed-footer').hidden = readingOrigin.footerHidden;
  reading.discard();
  readingFooter?.remove();
  readingClose?.remove();
  readingCard = readingFooter = readingClose = readingOrigin = null;
}
window.addEventListener('popstate', event => {
  if (reading.active) reading.close();
  // Forward navigation to a discarded reading visit remains a canonical deep
  // link; never revive a retained queue after an account change.
  else if (event.state?.ppReading) location.reload();
});

function renderCaption(item) {
  const caption = node('div', 'card-caption');
  if (item.type === 'EXC') caption.append(node('span', 'source-label', 'Excerpt from'));
  if (item.type === 'FP') caption.append(node('span', 'source-label', 'Full poem'));
  if (item.title) caption.append(node('span', '', item.title));
  if (item.author) caption.append(node('span', '', item.author));
  const line = bookLine(item);
  if (line?.related) caption.append(node('span', 'book-name', `${line.prefix}: ${line.book}`));
  else if (line) caption.append(node('span', 'book-name', line.book));
  return caption;
}
function appendVideo(stage, item) {
  const url = new URL(item.mediaUrl);
  let embed = '';
  if (url.hostname === 'youtu.be') embed = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(url.pathname.slice(1));
  if (['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname) && url.searchParams.get('v')) {
    embed = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(url.searchParams.get('v'));
  }
  if (url.hostname === 'drive.google.com') {
    const id = url.pathname.match(/\/d\/([^/]+)/)?.[1] || url.searchParams.get('id');
    if (id) embed = 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/preview';
  }
  if (embed) {
    const frame = node('iframe');
    frame.src = embed;
    frame.title = item.title || 'Video';
    frame.allowFullscreen = true;
    frame.allow = 'fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    stage.replaceChildren(frame);
  } else {
    const video = node('video');
    video.src = item.mediaUrl;
    video.controls = true;
    video.preload = 'none';
    video.playsInline = true;
    stage.replaceChildren(video);
    videoObserver?.observe(video);
  }
}
const videoObserver = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const entry of entries) if (!entry.isIntersecting) entry.target.pause();
}, { threshold: 0.05 }) : null;

// Author Toolkit: an author's own lane, or staff previewing one (?authorPreview=1).
function authorLaneOpen() {
  return !contestReading && !filters.lane && (isAuthorOnly() ? !!ownAuthor : (isStaff() && initial.get('authorPreview') === '1'));
}
const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const authorCardTools = authorKit.then((kit) => kit?.createAuthorCardTools({ auth, canUse: () => true }));
function authorTools(item) {
  if (!swipeVariant || !authorLaneOpen() || !sameName(item.author, isAuthorOnly() ? ownAuthor : filters.author)) return null;
  const slot = node('div', 'post-author-tools-slot');
  authorCardTools.then((make) => {
    const tools = make?.(item);
    if (tools) slot.replaceWith(tools); else slot.remove();
  }).catch(() => slot.remove());
  return slot;
}
function makePostCard(item) {
  return (swipeVariant ? renderSwipeCard : renderPostCard)(item, {
    createVotes: createVoteControls,
    openImage,
    viewerUrl: originalViewerUrl(item, routeFilters()),
    openRelated: swipeVariant ? item => reading.open(item) : undefined,
    authorTools,
  });
}
// Author lane guide: shown once per device for authors, and from Account → How this works.
let authorGuideOffered = false;
function offerAuthorGuide() {
  const button = $('author-guide-open');
  if (!button) return;
  const open = authorLaneOpen();
  button.hidden = !open;
  if (open && isAuthorOnly() && !authorGuideOffered) {
    authorGuideOffered = true;
    authorKit.then((kit) => kit?.maybeShowAuthorGuideOnce());
  }
}
function renderCard(item) {
  if (postVariant) {
    offerAuthorGuide();
    const card = makePostCard(item);
    // A page already in flight may finish while a related version is open.
    card.hidden = reading.active;
    $('feed').append(card);
    return;
  }
  const card = node('article', 'scroll-card');
  card.dataset.itemId = item.id;
  card.setAttribute('aria-label', [item.type, item.title, item.author].filter(Boolean).join(' · '));
  const media = node('div', 'card-media');
  if (['EXC', 'FP'].includes(item.type)) {
    const text = node('div', 'card-text');
    const poem = node('p', 'poem-lines');
    for (const line of item.text.replace(/\r\n?/g, '\n').split('\n')) poem.append(node('span', 'poem-line', line || '\u00a0'));
    text.append(poem);
    media.append(text);
  } else if (item.mediaUrl && (['VV', 'YT', 'VIDEO', 'HV'].includes(item.type) || /\.(mp4|webm|mov)(?:\?|$)/i.test(item.mediaUrl))) {
    const stage = node('div', 'video-stage');
    const play = node('button', '', 'Load video');
    play.type = 'button';
    play.addEventListener('click', () => appendVideo(stage, item), { once: true });
    stage.append(play);
    media.append(stage);
  } else if (item.mediaUrl) {
    const stage = node('button', 'image-stage' + (item.type === 'INT' ? ' interior-stage' : ''));
    stage.type = 'button';
    stage.setAttribute('aria-label', 'Enlarge ' + (item.title || 'image'));
    stage.addEventListener('click', () => openImage(item, stage));
    const image = node('img');
    image.src = item.previewUrl || item.mediaUrl;
    image.alt = [item.type === 'INT' ? 'Interior photo' : 'Graphic', item.title, item.author].filter(Boolean).join(' · ');
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => { stage.disabled = true; stage.replaceChildren(node('p', '', 'Image unavailable. Open this item in the original viewer below.')); }, { once: true });
    stage.append(image);
    media.append(stage);
  } else media.append(node('p', 'card-text', 'No preview is available. Open this item in the original viewer below.'));
  media.append(renderCaption(item));
  card.append(media);

  card.append(...createVoteControls(item, card));
  const details = node('details', 'card-details');
  details.append(node('summary', '', 'About this item'));
  const detailBook = bookLine(item);
  details.append(node('p', '', [item.type, item.catalog, detailBook && (detailBook.related ? `${detailBook.prefix}: ${detailBook.book}` : detailBook.book)].filter(Boolean).join(' · ')));
  const original = node('a', '', 'Open in single-item view');
  original.href = originalViewerUrl(item, routeFilters());
  details.append(original);
  if (item.bookUrl) { const book = node('a', '', 'Book details'); book.href = campaignBookUrl(item.bookUrl); book.target = '_blank'; book.rel = 'noopener'; details.append(node('br'), book); }
  card.append(details);
  $('feed').append(card);
}

function createVoteControls(item, card) {
  const controls = node('div', 'votes');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Your response to ' + (item.title || 'this item'));
  const status = node('p', 'card-status');
  status.setAttribute('role', 'status');
  // Swipe is for the public (Sam, 9 Dec 2026): only Love, Share and Info.
  // Swiping past a card records nothing. Staff review on the desktop view.
  // An author's own lane (and staff previewing one) keeps all four choices, and Share
  // moves into Info (Sam, 9 Dec 2026: "Authors want to keep the four choices").
  const authorLane = swipeVariant && authorLaneOpen();
  for (const [value, emoji, label] of swipeVariant && !authorLane ? votes.filter(([v]) => v === 'moved me') : votes) {
    const button = node('button', 'vote-button');
    button.dataset.vote = value;
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', 'false');
    const icon = node('span', 'emoji', outlineReviewIcon ? undefined : emoji);
    if (outlineReviewIcon) icon.append(outlineReviewIcon(value));
    button.append(icon, node('span', '', label));
    button.firstChild.setAttribute('aria-hidden', 'true');
    button.addEventListener('click', async () => {
      const identity = readerIdentity();
      const voteButtons = controls.querySelectorAll('[data-vote]');
      for (const control of voteButtons) control.disabled = true;
      status.textContent = 'Saving your response…';
      try {
        if (!auth.currentUser) await auth.signInAnonymously();
        // An account change requires a fresh feed; never attribute this card's
        // in-flight vote to a newly signed-in person.
        if (identity !== readerIdentity()) throw new Error('Your account changed. Please review the refreshed feed.');
        await api('vote', { imageId: item.id, voteType: value, userId: auth.currentUser?.email || anonymousId });
        window.ppTrack?.('vote', {
          vote_value: value.replace(' ', '_'),
          content_type: String(item.type || '').toUpperCase(),
          item_id: String(item.id),
          author: String(item.author || ''),
          book: String(item.book || ''),
        });
        if (identity !== readerIdentity() || !card.isConnected) return;
        if (swipeVariant) {
          sessionVotes++;
          if (!auth.currentUser?.email && sessionVotes >= 8) {
            welcomeCalibrated = true;
            try { localStorage.setItem('pp_welcome_calibrated', '1'); } catch { /* Continue for this session. */ }
          }
        }
        button.setAttribute('aria-pressed', 'true');
        if (discover && value === 'moved me' && discoveryFeed(true)) {
          discover.rememberLovedPoet(item.author);
          discover.showChips(item, enterLane);
        }
        status.textContent = 'Saved: ' + label + '.';
      } catch (error) {
        if (identity !== readerIdentity() || !card.isConnected) return;
        status.textContent = error.message || 'Response not saved. Please retry.';
        for (const control of voteButtons) control.disabled = false;
      }
    });
    controls.append(button);
  }
  if (swipeVariant) {
    // Classics have no link of their own yet, so they get no Share.
    if (!item.classic && !authorLane) controls.append(swipeAction('Share', SHARE_ICON, async (button) => {
      button.disabled = true;
      try {
        const result = await sharePost(item, { share: navigator.share?.bind(navigator), copy: navigator.clipboard?.writeText?.bind(navigator.clipboard) });
        status.textContent = { shared: 'Shared.', copied: 'Link copied.', canceled: '', manual: 'Open Info to copy the link.' }[result] || '';
        if (result === 'shared' || result === 'copied') window.ppTrack?.('share', { item_id: String(item.id), content_type: String(item.type || '').toUpperCase(), method: result });
      } finally { button.disabled = false; }
    }));
    controls.append(swipeAction('Info', INFO_ICON, () => card.querySelector('.post-open')?.click()));
    controls.style.gridTemplateColumns = `repeat(${controls.children.length},minmax(0,1fr))`;
  }
  return [controls, status];
}
const ACTION_SVG = 'viewBox="0 0 24 24" class="review-icon" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
const SHARE_ICON = `<svg ${ACTION_SVG}><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>`;
const INFO_ICON = `<svg ${ACTION_SVG}><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r="0.9" fill="currentColor" stroke="none"/></svg>`;
function swipeAction(label, icon, onClick) {
  const button = node('button', 'vote-button swipe-action');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  const glyph = node('span', 'emoji');
  glyph.setAttribute('aria-hidden', 'true');
  glyph.innerHTML = icon;
  button.append(glyph, node('span', '', label));
  button.addEventListener('click', () => onClick(button));
  return button;
}

if ('IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting) && automaticPages && !pager.error) pager.loadMore();
    // Swipe asks for the next page while the reader is still a poem or so away,
  // so it is usually there before they reach the footer.
}, { rootMargin: swipeVariant ? '100px 0px 150% 0px' : '650px 0px' }).observe($('feed-footer'));
}
$('account-toggle').addEventListener('click', () => {
  $('account-menu').hidden = !$('account-menu').hidden;
  $('account-toggle').setAttribute('aria-expanded', String(!$('account-menu').hidden));
});
$('sign-in').addEventListener('click', async () => {
  try { await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
  catch (error) { if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(error.code)) await auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider()); else $('account-status').textContent = 'Sign-in did not complete. Please try again.'; }
});
// Author Toolkit: email sign-in and the author guide link, added to the Account menu here
// so the page markup and script tags stay as they are.
if (swipeVariant) {
  authorKit.then((kit) => kit?.mountEmailSignIn({ auth, menu: $('account-menu'), googleButton: $('sign-in') }));
  const guideOpen = node('button', '', 'How this works');
  guideOpen.type = 'button';
  guideOpen.id = 'author-guide-open';
  guideOpen.hidden = true;
  guideOpen.addEventListener('click', () => authorKit.then((kit) => kit?.showAuthorGuide({ preview: !isAuthorOnly() })));
  $('sign-out').before(guideOpen);
}
$('sign-out').addEventListener('click', () => auth.signOut().catch(() => { $('account-status').textContent = 'Sign-out did not complete. Please retry.'; }));
loader.watchAuth(auth, {
  identityFor: (user) => user?.email || anonymousId,
  reset(user) {
    // A feed that started early stays when the check finds no account.
    signInCheck = signInCheck === 'early' && !user?.email ? 'kept' : 'answered';
    if (signInCheck !== 'kept') {
      sessionVotes = 0;
      pager.reset(null);
    }
    $('account-status').textContent = user?.email || 'Browsing without an account';
    $('sign-in').hidden = !!user?.email;
    $('sign-out').hidden = !user?.email;
    account = null;
    ownAuthor = '';
  },
  async prepare(user, isCurrent) {
    if (signInCheck === 'kept') {
      signInCheck = 'answered';
      loader.update(pager);
      return;
    }
    account = user?.email ? await api('me') : null;
    if (!isCurrent()) return;
    if (isAuthorOnly()) {
      if (typeof account?.authorDisplayName === 'string') {
        ownAuthor = account.authorDisplayName.trim();
      } else {
        const data = await api('my/authorProfileEditorData');
        if (!isCurrent()) return;
        ownAuthor = String(data?.profile?.displayName || data?.workingProfile?.displayName || '').trim();
      }
      if (!ownAuthor) throw new Error('Your author profile could not be resolved. Please use the single-item view for now.');
    }
    chooseFilters();
    await restartFeed();
  },
});
noSavedAccount().then((none) => {
  if (!none || signInCheck !== 'waiting') return;
  signInCheck = 'early';
  chooseFilters();
  return restartFeed();
}).catch(() => {});
