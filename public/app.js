// ================================
// Poetry, Please — APP.JS (Desktop + Mobile split ready)
// ================================

// ===== Constants =====
(function migrateCachedMobilePage() {
  const pathname = location.pathname;
  if (pathname.replace(/\/+$/, '') !== '/m') return;
  const search = location.search, hash = location.hash;
  import('/mobile-entry.js').then(({ cachedMobileTarget }) => {
    const target = cachedMobileTarget(pathname, search);
    if (target) location.replace(target + hash);
  }).catch(error => console.warn('Mobile routing could not be refreshed', error));
})();

const CONSTANTS = { API_BASE: '/api' };

// --- Mobile mode detection (robust + testable) ---
// Order of precedence:
// 1) window.__PP_FORCE_MOBILE / window.__PP_FORCE_DESKTOP
// 2) URL query (?mobile=1 / ?desktop=1)
// 3) localStorage flags ('pp_force_mobile' / 'pp_force_desktop' = "1")
// 4) <body data-ui="mobile">
// 5) /mobile.html in the URL
// 6) Heuristic: user agent OR narrow viewport (<= 768px)
// Guarded to avoid redeclarations.
(function(){
  if (typeof window.IS_MOBILE_UI !== 'undefined') return;// already set elsewhere

  const url = new URL(location.href);
  const q = (k) => url.searchParams.get(k);
  const ls = (k) => {
    try { return (localStorage.getItem(k) || '').trim(); }
    catch (_) { return ''; }
  };

  const forced =
    (window.__PP_FORCE_MOBILE === true) ? true :
    (window.__PP_FORCE_DESKTOP === true) ? false :
    (q('mobile') === '1') ? true :
    (q('desktop') === '1') ? false :
    (ls('pp_force_mobile') === '1') ? true :
    (ls('pp_force_desktop') === '1') ? false :
    null;

  const byAttr   = (document.body?.dataset?.ui === 'mobile');
  const byURL    = /\/mobile\.html(?:$|\?|#)/.test(location.pathname + location.search + location.hash);

  // Heuristic: UA or narrow viewport
  const byHeuristic =
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    Math.min(window.innerWidth, window.screen?.width || 0) <= 768;

  // Choose final (NO heuristics here to avoid mismatch with detect.html)
var computed =
  (forced !== null) ? forced :
  (byAttr || byURL) ? true :
  false; // default to desktop unless page/URL/force says mobile


  // Expose as global without redeclare errors
  window.IS_MOBILE_UI = computed;


  // Optional: quick debug so you can see *why* it chose mobile
  console.debug('[PP] IS_MOBILE_UI =', computed, {
    forced, byAttr, byURL, byHeuristic,
    vw: window.innerWidth, sw: window.screen?.width, ua: navigator.userAgent
  });
})();
const IS_MOBILE_UI = window.IS_MOBILE_UI;
const IS_EMBED_UI = (
  window.__PP_EMBED === true ||
  document.body?.dataset?.ui === 'embed' ||
  /\/embed(?:\.html)?(?:$|\?|#)/.test(location.pathname + location.search + location.hash) ||
  new URL(location.href).searchParams.get('embed') === '1'
);

const LoadTiming = (() => {
  const params = new URLSearchParams(window.location.search);
  const enabled = params.get('debugLoad') === '1';
  const start = performance.now();
  const rows = [];
  let panel = null;
  function copyTimings() {
    const lines = rows.map((row) => `${row.ms}ms ${row.label}${row.detail ? ` ${row.detail}` : ''}`);
    const text = `Load timings\n${lines.join('\n')}`;
    navigator.clipboard?.writeText(text).catch(() => window.prompt('Copy load timings:', text));
  }
  function render() {
    if (!enabled || !document.body) return;
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'pp-load-debug';
      panel.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:30000;max-width:min(420px,calc(100vw - 24px));max-height:48vh;overflow:auto;background:rgba(18,15,12,0.92);color:#fff;border-radius:12px;padding:12px 14px;font:12px/1.35 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;box-shadow:0 18px 48px rgba(0,0,0,0.28);';
      panel.addEventListener('click', (event) => {
        if (event.target?.id === 'pp-copy-load-timings') copyTimings();
      });
      document.body.appendChild(panel);
    }
    panel.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:700;margin-bottom:8px;"><span>Load timings</span><button id="pp-copy-load-timings" type="button" style="border:1px solid rgba(255,255,255,.4);border-radius:8px;background:transparent;color:#fff;padding:3px 7px;font:inherit;cursor:pointer;">Copy</button></div>${rows.map((row) => `<div><strong>${row.ms}ms</strong> ${row.label}${row.detail ? ` <span style="opacity:.72">${row.detail}</span>` : ''}</div>`).join('')}`;
  }
  function mark(label, detail = '') {
    if (!enabled) return;
    const row = { label, detail, ms: Math.round(performance.now() - start) };
    rows.push(row);
    console.debug(`[PP load] ${row.ms}ms ${label}${detail ? ` ${detail}` : ''}`);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', render, { once: true });
    } else {
      render();
    }
  }
  window.PP_LOAD_TIMING = { mark, rows, enabled };
  mark('scriptStart');
  return { enabled, mark, rows };
})();

(function ensureMobileRouteParity() {
  if (IS_EMBED_UI) return;
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname !== '/app') return;

  const params = new URLSearchParams(window.location.search);
  const explicitDesktop = params.get('view') === 'desktop' || params.get('desktop') === '1';
  if (explicitDesktop) return;

  const ua = navigator.userAgent || '';
  const isMobileUA = /Mobi|Android|iPhone|iPad|iPod/i.test(ua);
  let isMobile = params.get('view') === 'mobile' || params.get('mobile') === '1' || isMobileUA;

  try {
    if (!isMobile && navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') {
      isMobile = !!navigator.userAgentData.mobile;
    }
    if (!isMobile) {
      const platform = navigator.platform || '';
      if (/Mac/.test(platform) && navigator.maxTouchPoints > 1) isMobile = true;
    }
  } catch (_) {}

  if (!isMobile) {
    // Book links from emails and texts (Dec 2026) open Swipe's book lane on desktop
    // too: Swipe is the public experience. Staff /app?book= links without email or
    // text tags, and links with other lane filters (embeds), stay in this view.
    const medium = (params.get('utm_medium') || '').toLowerCase();
    const fromMessage = medium === 'email' || medium === 'sms' || params.has('mc_cid');
    const otherLane = ['bookGroup', 'type', 'author', 'catalog', 'event', 'authorPreview'].some(key => params.has(key));
    if (fromMessage && (params.get('book') || '').trim() && !otherLane) {
      window.location.replace('/m' + window.location.search + (window.location.hash || ''));
    }
    return;
  }

  params.delete('desktop');
  params.set('view', 'mobile');
  const nextQuery = params.toString();
  const nextUrl = `/m${nextQuery ? `?${nextQuery}` : ''}${window.location.hash || ''}`;
  window.location.replace(nextUrl);
})();

function safeLocalStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function safeLocalStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (_) {}
}

function safeLocalStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch (_) {}
}

function sanitizeStoredAppState() {
  const pinnedView = (safeLocalStorageGet('pp_view') || '').trim();
  if (pinnedView && pinnedView !== 'mobile' && pinnedView !== 'desktop') {
    safeLocalStorageRemove('pp_view');
  }

  const anonId = (safeLocalStorageGet('pp_anon') || '').trim();
  if (anonId && !/^(local-[a-z0-9]{6,}|poetrylover\d+)$/i.test(anonId)) {
    safeLocalStorageRemove('pp_anon');
  }
}


sanitizeStoredAppState();

const LoaderController = window.PoetryPleaseStartupLoader.create({
  hasCurrentItem: () => Boolean(currentItem),
  markTiming: LoadTiming.mark,
  onScreenReady: queueDeferredBootWork,
  retryFirstItem: ppAutoloadFirstItem,
});

let deferredBootQueued = false;
let deferredBootFirstQueuedAt = 0;
const DEFERRED_BOOT_MAX_WAIT_MS = 15000;

// The filter lists and the ratings file are background work. They wait until
// the first card has settled, so they cannot compete with it. A signed-in
// reader's first load only starts after the account lookup, so "not started
// yet" counts as waiting too. An empty or failed first load releases the wait,
// and the cap releases it whatever happens.
function deferredBootShouldWait() {
  if (firstCardSettled) return false;
  if (Date.now() - deferredBootFirstQueuedAt >= DEFERRED_BOOT_MAX_WAIT_MS) return false;
  if (routeItemUnavailable) return false;
  return __pp_initialLoadSeq === 0 || __pp_initialLoad;
}

function queueDeferredBootWork() {
  if (deferredBootQueued) return;
  deferredBootQueued = true;
  if (!deferredBootFirstQueuedAt) deferredBootFirstQueuedAt = Date.now();
  const run = () => {
    if (deferredBootShouldWait()) {
      deferredBootQueued = false;
      setTimeout(queueDeferredBootWork, 180);
      return;
    }
    LoadTiming.mark('deferredBootRun');
    const selType = document.getElementById('type-filter');
    const selCat  = document.getElementById('catalog-filter');
    const selBook = document.getElementById('book-filter');
    const selEvent = document.getElementById('event-filter');
    const cachedTypes = Array.isArray(lastData?.imageTypes) ? lastData.imageTypes : null;
    const cachedCatalogs = Array.isArray(lastData?.releaseCatalogs) ? lastData.releaseCatalogs : null;
    const cachedEvents = Array.isArray(lastData?.sourceEvents) ? lastData.sourceEvents : [];
    if (IS_EMBED_UI) {
      // Embed views use URL-supplied filters only.
    } else if (!IS_MOBILE_UI) {
      const typeTask = cachedTypes ? populateTypesSelect(cachedTypes) : fetchAndPopulateTypes();
      typeTask.then(() => {
        const sel = document.getElementById('type-filter');
        if (sel) sel.onchange = () => setTypeFilter(sel.value);
      });
      const catalogTask = cachedCatalogs ? populateCatalogsSelect(cachedCatalogs) : fetchAndPopulateCatalogs();
      catalogTask.then(() => {
        const sel = document.getElementById('catalog-filter');
        if (sel) sel.onchange = () => setCatalogFilter(sel.value);
      });
      const bookTask = fetchAndPopulateBooks();
      bookTask.then(() => {
        const sel = document.getElementById('book-filter');
        if (sel) sel.onchange = () => setBookDropdownFilter(sel.value);
      });
      populateEventsSelect(cachedEvents).then(() => {
        const sel = document.getElementById('event-filter');
        if (sel) sel.onchange = () => setEventFilter(sel.value);
      });
      const queueModeSel = document.getElementById('queue-mode-filter');
      if (queueModeSel) queueModeSel.onchange = () => setQueueMode(queueModeSel.value);
    } else {
      if (selType) (cachedTypes ? populateTypesSelect(cachedTypes) : fetchAndPopulateTypes()).then(() => { selType.onchange = () => setTypeFilter(selType.value); });
      if (selCat)  (cachedCatalogs ? populateCatalogsSelect(cachedCatalogs) : fetchAndPopulateCatalogs()).then(() => { selCat.onchange  = () => setCatalogFilter(selCat.value); });
      if (selBook) fetchAndPopulateBooks().then(() => { selBook.onchange = () => setBookDropdownFilter(selBook.value); });
      if (selEvent) populateEventsSelect(cachedEvents).then(() => { selEvent.onchange = () => setEventFilter(selEvent.value); });
      const queueModeSel = document.getElementById('queue-mode-filter');
      if (queueModeSel) queueModeSel.onchange = () => setQueueMode(queueModeSel.value);
    }
    if (!IS_EMBED_UI) {
      if (lastData?.ratingsSummary) {
        ratingsMap = lastData.ratingsSummary || {};
      } else {
        getRatingsSummaryWrapped().then(map => { ratingsMap = map || {}; }).catch(()=>{ ratingsMap = {}; });
      }
    }
  };
  if ('requestIdleCallback' in window) {
    requestIdleCallback(run, { timeout: 1500 });
  } else {
    setTimeout(run, 250);
  }
}

function setPinnedViewPreference(view) {
  if (view !== 'mobile' && view !== 'desktop') return;
  localStorage.setItem('pp_view', view);
}

function navigateToPreferredView(view) {
  const nextView = view === 'mobile' ? 'mobile' : 'desktop';
  setPinnedViewPreference(nextView);

  const params = new URLSearchParams(location.search);
  ['view', 'mobile', 'desktop'].forEach((key) => params.delete(key));
  params.set('view', nextView);
  const targetPath = nextView === 'mobile' ? '/m' : '/app';
  const targetQuery = params.toString();
  const targetUrl = `${targetPath}${targetQuery ? `?${targetQuery}` : ''}${location.hash || ''}`;
  location.assign(targetUrl);
}

function syncAdminViewToggle(isAdmin) {
  const mobileTools = document.getElementById('mobile-admin-tools');
  if (!isAdmin) {
    if (mobileTools) mobileTools.innerHTML = '';
    return;
  }

  if (mobileTools) {
    mobileTools.innerHTML = `
      <label class="admin-preview-toggle" title="Switch between the desktop and mobile app views">
        <input id="mobile-admin-view-toggle" type="checkbox" ${IS_MOBILE_UI ? 'checked' : ''} />
        <span>Mobile preview</span>
      </label>
    `;
    document.getElementById('mobile-admin-view-toggle')?.addEventListener('change', (event) => {
      navigateToPreferredView(event.target.checked ? 'mobile' : 'desktop');
    });
  }
}

// ===== Small API client with Firebase ID token =====
async function getIdTokenOrNull() {
  const user = firebase.auth().currentUser;
  return user ? await user.getIdToken(false) : null;
}
async function api(path, { method = 'POST', body } = {}) {
  const url = `${CONSTANTS.API_BASE}/${path.replace(/^\//, '')}`;
  const timingLabel = `api:${path.replace(/^\//, '').split('?')[0]}`;
  LoadTiming.mark(`${timingLabel}:start`);
  let token = await getIdTokenOrNull();
  const doFetch = async (tkn) =>
    fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(tkn ? { Authorization: `Bearer ${tkn}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include'
    });
  let res = await doFetch(token);
  if (res.status === 401) {
    const user = firebase.auth().currentUser;
    if (user) {
      token = await user.getIdToken(true);
      res = await doFetch(token);
    }
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${method} ${url} failed: ${res.status} ${text}`);
  }
  const isJSON = res.headers.get('content-type')?.includes('application/json');
  LoadTiming.mark(`${timingLabel}:end`, String(res.status));
  return isJSON ? res.json() : res.text();
}

let authorInviteStatus = { checked: false, inFlight: false, redeemed: false };
let currentAccount = null;
let ownAuthorName = '';
let lastFeedIdentityKey = null;

// Same phone test as ensureMobileRouteParity, for pages opened with view=desktop.
function isPhoneDevice() {
  try {
    if (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) return true;
    if (navigator.userAgentData && navigator.userAgentData.mobile === true) return true;
    return /Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1;
  } catch (_) { return false; }
}

function readAuthorInviteToken() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('authorInvite') || '').trim();
}

function clearAuthorInviteToken() {
  const params = new URLSearchParams(window.location.search);
  params.delete('authorInvite');
  const nextQuery = params.toString();
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', nextUrl);
}

async function redeemAuthorInviteIfPresent() {
  const token = readAuthorInviteToken();
  if (!token || authorInviteStatus.inFlight || authorInviteStatus.redeemed) return;
  const user = firebase.auth().currentUser;
  if (!user) return;

  authorInviteStatus.inFlight = true;
  try {
    const result = await api('authorInvites/redeem', { body: { token } });
    authorInviteStatus.redeemed = true;
    clearAuthorInviteToken();
    if (result?.testPreview && result.previewAuthor) {
      // Staff opening a test invite: show the author's view as a staff preview. No account is claimed.
      flashMessage(`Test invite: showing ${result.previewAuthor}'s view as a staff preview.`);
      const params = new URLSearchParams({ author: result.previewAuthor, locked: '1', authorPreview: '1' });
      if (result.previewBook) params.set('book', result.previewBook);
      window.setTimeout(() => { window.location.href = `/app?${params.toString()}`; }, 500);
      return;
    }
    flashMessage('Author invite redeemed.');
    console.info('Author invite redeemed', result);
    const authorName = String(result?.profile?.displayName || '').trim();
    // Phones finish in the author's own Swipe lane (Swipe opens it for a signed-in
    // author on plain /m); desktop stays on /app (Author Toolkit handoff, GO 9 Dec 2026).
    window.setTimeout(() => {
      window.location.href = !authorName ? '/author/edit'
        : isPhoneDevice() ? '/m'
        : `/app?author=${encodeURIComponent(authorName)}&locked=1`;
    }, 500);
  } catch (err) {
    console.warn('Author invite redemption failed', err);
    showAuthorInviteProblem(err);
  } finally {
    authorInviteStatus.inFlight = false;
    authorInviteStatus.checked = true;
  }
}

// The invite link used to fail silently; tell the author what went wrong and what to do.
function authorInviteProblemText(err, signedInAs = '') {
  const raw = String(err?.message || '');
  let code = '';
  let invitedAddress = '';
  try {
    const body = JSON.parse(raw.slice(raw.indexOf('{')));
    code = String(body?.error || '');
    invitedAddress = String(body?.inviteEmail || '');
  } catch (_) {}
  if (code === 'email_mismatch') {
    const target = invitedAddress || 'the address that received it';
    return {
      text: `This invitation is for ${invitedAddress || 'a different email address'}${signedInAs ? `, but you're signed in as ${signedInAs}` : ''}. Sign out, then open the invitation link again and sign in with ${target}.`,
      signOut: true,
    };
  }
  if (code === 'invite_expired') {
    return { text: "This invitation link has expired. Reply to the invitation email and we'll send you a new one." };
  }
  if (code === 'invite_not_found') {
    return { text: "This invitation link has already been used or replaced. If you already set up your account, you're all set. Otherwise, reply to the invitation email and we'll help." };
  }
  if (code === 'test_invite_not_claimable') {
    return { text: "This is a test invitation. Sign in with a Button Poetry staff account to see the author's view. It can't set up an author account." };
  }
  return { text: "We couldn't open your invitation just now. Try the link again in a minute, or reply to the invitation email and we'll help." };
}

function showAuthorInviteProblem(err) {
  const account = firebase.auth().currentUser;
  const { text, signOut } = authorInviteProblemText(err, account && !account.isAnonymous ? (account.email || '') : '');
  document.getElementById('author-invite-problem')?.remove();
  const box = document.createElement('div');
  box.id = 'author-invite-problem';
  box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10050;width:min(520px,calc(100vw - 32px));padding:16px 18px;border-radius:16px;background:#fffdf8;color:#1e1a15;border:1px solid #dad0c1;box-shadow:0 18px 48px rgba(24,19,12,0.18);font:15px/1.45 system-ui,-apple-system,sans-serif;';
  const message = document.createElement('p');
  message.style.margin = '0 0 12px';
  message.textContent = text;
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';
  const button = (label, onClick, primary = false) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.style.cssText = `min-height:44px;padding:8px 14px;border-radius:12px;border:1px solid #2f5d62;font:inherit;cursor:pointer;${primary ? 'background:#2f5d62;color:#fff;' : 'background:#fff;color:#2f5d62;'}`;
    el.addEventListener('click', onClick);
    return el;
  };
  if (signOut) {
    // Keep the invite in the address bar so signing back in with the right account retries it.
    actions.append(button('Sign out', () => { firebase.auth().signOut().catch(() => {}).finally(() => box.remove()); }, true));
  } else {
    clearAuthorInviteToken();
  }
  actions.append(button('Close', () => box.remove()));
  box.append(message, actions);
  document.body.append(box);
}

// ===== UI Helpers =====
window.$  = window.$  || ((sel) => document.querySelector(sel));
window.on = window.on || ((el, evt, fn) => el && el.addEventListener(evt, fn));
function show(el, yes) { if (el) el.style.display = yes ? 'block' : 'none'; }
function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// ===== Auth UI =====
function getVisibleUser() {
  const user = firebase.auth().currentUser;
  if (!user || user.isAnonymous) return null;
  return user;
}

function currentUserIsAdmin() {
  const user = getVisibleUser();
  const normalizedEmail = (user?.email || '').trim().toLowerCase();
  return !!currentAccount?.roles?.includes('admin') || normalizedEmail === 'sam@buttonpoetry.com';
}

// Staff looking at an author's lane as that author (test invite or admin preview). Votes here are not saved,
// so staff can try the buttons without adding their own votes to the author's items (Saff's test, 9 Dec 2026).
function isStaffAuthorPreview() {
  return !!getVisibleUser() && authorPreviewMode && !!selectedAuthor &&
    (currentUserIsAdmin() || !!currentAccount?.roles?.includes('team'));
}

function currentUserIsTeamOrAdmin() {
  if (authorPreviewMode) return false;
  return currentUserIsAdmin() || !!currentAccount?.roles?.includes('team');
}

const PROMO_TYPES = ['QI', 'INT', 'EXC'];
function isAuthorOnlyAccount() {
  const roles = currentAccount?.roles || [];
  return roles.includes('author') && !roles.includes('team') && !roles.includes('admin');
}
function isAuthorPromoLane() {
  if (!getVisibleUser() || !filterByAuthor || !selectedAuthor) return false;
  if (authorPreviewMode) return currentUserIsAdmin() || !!currentAccount?.roles?.includes('team');
  const roles = currentAccount?.roles || [];
  return roles.includes('author') && !roles.includes('team') && !roles.includes('admin') &&
    !!ownAuthorName && valuesMatch(selectedAuthor, ownAuthorName);
}
function isPromoType(value) {
  return value === 'PROMO' || PROMO_TYPES.includes(value);
}
function promoLaneLabel(value) {
  return ({ PROMO: 'All promotional material', QI: 'Quote images', INT: 'Interior photos', EXC: 'Excerpts' })[value] || value;
}
function updateAuthorPromoControls() {
  const container = document.getElementById('type-filter-container');
  const select = document.getElementById('type-filter');
  if (!container || !select) return;
  const label = container.querySelector('label[for="type-filter"]');
  const promo = isAuthorPromoLane();
  if (label) label.textContent = promo ? 'Promotional material:' : 'Filter by Image Type:';
  if (promo) {
    const counts = lastData?.promoLaneCounts || {};
    select.replaceChildren(...['PROMO', ...PROMO_TYPES].map((type) => {
      const option = document.createElement('option');
      option.value = type;
      const count = counts[type];
      option.textContent = `${promoLaneLabel(type)}${count ? ` — ${count.reviewed} of ${count.total} reviewed` : ''}`;
      return option;
    }));
    select.value = isPromoType(selectedType) ? selectedType : 'PROMO';
    let progress = document.getElementById('promo-review-progress');
    if (!progress) {
      progress = document.createElement('span');
      progress.id = 'promo-review-progress';
      progress.style.cssText = 'display:block;font-size:0.8rem;color:#5d625d;margin-top:3px;';
      container.appendChild(progress);
    }
    const count = counts[select.value];
    progress.textContent = count ? `${promoLaneLabel(select.value)}: ${count.reviewed} of ${count.total} reviewed` : '';
    progress.hidden = !count;
  } else {
    document.getElementById('promo-review-progress')?.remove();
    let staffProgress = document.getElementById('staff-promo-review-progress');
    if (currentUserIsTeamOrAdmin() && filterByAuthor && selectedAuthor && lastData?.promoLaneCounts) {
      if (!staffProgress) {
        staffProgress = document.createElement('span');
        staffProgress.id = 'staff-promo-review-progress';
        staffProgress.style.cssText = 'display:block;font-size:0.8rem;color:#5d625d;margin-top:3px;';
        container.appendChild(staffProgress);
      }
      const counts = lastData.promoLaneCounts;
      staffProgress.textContent = `Your review progress: ${PROMO_TYPES.map((type) => {
        const count = counts[type];
        return `${type} ${count?.reviewed ?? 0}/${count?.total ?? 0}`;
      }).join(' · ')}`;
    } else {
      staffProgress?.remove();
    }
  }
}

function getFeedIdentityKey() {
  const user = getVisibleUser();
  if (user?.email) return `user:${String(user.email).trim().toLowerCase()}`;
  const anonId = String(safeLocalStorageGet('pp_anon') || '').trim().toLowerCase();
  return anonId ? `anon:${anonId}` : 'anon:none';
}

function resetFeedForIdentityChange() {
  queue = [];
  idx = -1;
  historyStack.length = 0;
  currentItem = null;
  window.currentItem = null;
  __pp_initialLoadSeq += 1;
  __pp_initialLoad = false;
}


function getCurrentBuildLabel() {
  const currentScript = Array.from(document.scripts).find((script) => /\/app\.js(\?|$)/.test(script.src || ''));
  if (!currentScript?.src) return 'local';
  try {
    const url = new URL(currentScript.src, window.location.origin);
    return url.searchParams.get('v') || 'local';
  } catch (_) {
    return 'local';
  }
}

function ensureFeedSignalsModal() {
  let modal = document.getElementById('pp-feed-signals-modal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'pp-feed-signals-modal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:11000;background:rgba(30,26,21,0.38);display:none;align-items:center;justify-content:center;padding:20px;';
  modal.innerHTML = `
    <div style="width:min(640px,100%);max-height:min(84vh,760px);overflow:auto;background:rgba(255,253,248,0.98);border:1px solid #dad0c1;border-radius:22px;padding:20px;box-shadow:0 24px 60px rgba(24,19,12,0.22);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
        <div>
          <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#6c6558;">Admin Feed Signals</div>
          <h2 style="margin:4px 0 0;font-size:28px;line-height:1;">Current Item</h2>
        </div>
        <button id="pp-feed-signals-close" type="button" style="border:1px solid #dad0c1;background:#fff;border-radius:999px;padding:8px 14px;cursor:pointer;">Close</button>
      </div>
      <div id="pp-feed-signals-body" style="display:grid;gap:14px;"></div>
    </div>
  `;
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.style.display = 'none';
  });
  document.body.appendChild(modal);
  document.getElementById('pp-feed-signals-close')?.addEventListener('click', () => {
    modal.style.display = 'none';
  });
  return modal;
}

function formatRate(v) {
  return `${Math.round((Number(v || 0) * 1000)) / 10}%`;
}

function renderFeedSignalsModal() {
  if (!currentUserIsAdmin()) return;
  const item = currentItem;
  ensureFeedSignalsModal();
  const body = document.getElementById('pp-feed-signals-body');
  if (!body) return;
  if (!item) {
    body.innerHTML = '<div style="color:#6c6558;">No current item is loaded yet.</div>';
    return;
  }
  const signals = refreshItemFeedSignals(item) || getFeedSignals(item);
  const bucketTone = signals.bucket === 'confirmation'
    ? '#efe7d9'
    : signals.bucket === 'boosted'
      ? '#d7e7e9'
      : signals.bucket === 'muted'
        ? '#f2dfd8'
        : '#ece7db';
  const bucketInk = signals.bucket === 'confirmation'
    ? '#7a5c38'
    : signals.bucket === 'boosted'
      ? '#2f5d62'
      : signals.bucket === 'muted'
        ? '#8b3d37'
        : '#6c6558';
  body.innerHTML = `
    <div style="display:grid;gap:10px;">
      <div style="padding:14px 16px;border:1px solid #e8dece;border-radius:18px;background:#fff;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6c6558;">Item</div>
        <div style="margin-top:6px;font-weight:700;font-size:20px;">${item.title || 'Untitled'}</div>
        <div style="margin-top:4px;color:#6c6558;">${item.author || 'Unknown author'} • ${item.book || 'No book'}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;">
        <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Feed score</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${signals.feedScore.toFixed(3)}</div></div>
        <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:${bucketTone};color:${bucketInk};"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;opacity:0.8;">Bucket</div><div style="margin-top:6px;font-size:24px;font-weight:700;text-transform:capitalize;">${signals.bucket}</div></div>
        <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Confidence</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${signals.confidence.toFixed(2)}</div></div>
        <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Votes</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${signals.totalVotes}</div></div>
      </div>
      <div style="padding:14px 16px;border:1px solid #e8dece;border-radius:18px;background:#fff;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6c6558;">Signals</div>
        <div style="display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin-top:10px;">
          <div style="color:#6c6558;">Raw score</div><div>${signals.rawScore}</div>
          <div style="color:#6c6558;">Score per vote</div><div>${signals.scorePerVote.toFixed(3)}</div>
          <div style="color:#6c6558;">Moved Me rate</div><div>${formatRate(signals.movedMeRate)}</div>
          <div style="color:#6c6558;">Meh rate</div><div>${formatRate(signals.mehRate)}</div>
          <div style="color:#6c6558;">Dislike rate</div><div>${formatRate(signals.dislikeRate)}</div>
          <div style="color:#6c6558;">Needs confirmation</div><div>${signals.needsConfirmation ? 'Yes' : 'No'}</div>
          <div style="color:#6c6558;">Likes / Dislikes / Meh / Moved Me</div><div>${signals.likes} / ${signals.dislikes} / ${signals.meh} / ${signals.movedMe}</div>
          <div style="color:#6c6558;">External signal</div><div>${signals.externalSignalScore.toFixed(3)}</div>
          <div style="color:#6c6558;">External boost</div><div>${signals.externalBoost.toFixed(3)}</div>
          <div style="color:#6c6558;">YT views / likes / comments</div><div>${signals.socialViews} / ${signals.socialLikes} / ${signals.socialComments}</div>
        </div>
      </div>
      <div style="padding:14px 16px;border:1px solid #e8dece;border-radius:18px;background:#fff;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6c6558;">Interleaving</div>
        <div style="margin-top:10px;display:grid;grid-template-columns:auto 1fr;gap:8px 16px;">
          <div style="color:#6c6558;">Placement</div><div>${signals.position ?? 0}</div>
          <div style="color:#6c6558;">Cycle</div><div>${signals.interleaveCycle ?? '—'}</div>
          <div style="color:#6c6558;">Slot</div><div>${signals.interleaveSlot || '—'}</div>
          <div style="color:#6c6558;">Note</div><div>${signals.interleaveNote || 'No special placement note.'}</div>
        </div>
      </div>
    </div>
  `;
}

function openFeedSignalsModal() {
  if (!currentUserIsAdmin()) return;
  renderFeedSignalsModal();
  const modal = ensureFeedSignalsModal();
  modal.style.display = 'flex';
}

function ensureCountsModal() {
  let modal = document.getElementById('pp-counts-modal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'pp-counts-modal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:11000;background:rgba(30,26,21,0.38);display:none;align-items:center;justify-content:center;padding:20px;';
  modal.innerHTML = `
    <div style="width:min(560px,100%);max-height:min(84vh,720px);overflow:auto;background:rgba(255,253,248,0.98);border:1px solid #dad0c1;border-radius:22px;padding:20px;box-shadow:0 24px 60px rgba(24,19,12,0.22);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
        <div>
          <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#6c6558;">Internal Counts</div>
          <h2 style="margin:4px 0 0;font-size:28px;line-height:1;">Voting Snapshot</h2>
        </div>
        <button id="pp-counts-close" type="button" style="border:1px solid #dad0c1;background:#fff;border-radius:999px;padding:8px 14px;cursor:pointer;">Close</button>
      </div>
      <div id="pp-counts-body" style="display:grid;gap:14px;"></div>
    </div>
  `;
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.style.display = 'none';
  });
  document.body.appendChild(modal);
  document.getElementById('pp-counts-close')?.addEventListener('click', () => {
    modal.style.display = 'none';
  });
  return modal;
}

function renderCountsModal() {
  if (!currentUserIsTeamOrAdmin()) return;
  ensureCountsModal();
  const body = document.getElementById('pp-counts-body');
  if (!body) return;
  const counts = {
    likes: document.getElementById('count-like')?.textContent || '0',
    dislikes: document.getElementById('count-dislike')?.textContent || '0',
    moved: document.getElementById('count-moved')?.textContent || '0',
    meh: document.getElementById('count-meh')?.textContent || '0',
    skips: document.getElementById('count-skip')?.textContent || '0',
  };
  const domainText = document.getElementById('domain-counter')?.textContent || 'No domain counter yet.';
  body.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;">
      <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Likes</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${counts.likes}</div></div>
      <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Dislikes</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${counts.dislikes}</div></div>
      <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Moved Me</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${counts.moved}</div></div>
      <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Meh</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${counts.meh}</div></div>
      <div style="padding:12px 14px;border:1px solid #e8dece;border-radius:16px;background:#fff;"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#6c6558;">Skips</div><div style="margin-top:6px;font-size:24px;font-weight:700;">${counts.skips}</div></div>
    </div>
    <div style="padding:14px 16px;border:1px solid #e8dece;border-radius:18px;background:#fff;">
      <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6c6558;">Domain</div>
      <div style="margin-top:8px;">${domainText}</div>
    </div>
  `;
}

function openCountsModal() {
  if (!currentUserIsTeamOrAdmin()) return;
  renderCountsModal();
  const modal = ensureCountsModal();
  modal.style.display = 'flex';
}

async function scrubRecentMehVotes(hours = 24) {
  if (!currentUserIsTeamOrAdmin()) return;
  const confirmed = window.confirm(`Delete your meh votes from the last ${hours} hours?`);
  if (!confirmed) return;
  try {
    const result = await api('me/scrubRecentMeh', { method: 'POST', body: { hours } });
    const deleted = Number(result?.deleted || 0);
    flashMessage(
      deleted
        ? `Removed ${deleted} recent meh vote${deleted === 1 ? '' : 's'}.`
        : 'No recent meh votes needed cleanup.'
    );
    const mehEl = document.getElementById('count-meh');
    if (mehEl && deleted) {
      mehEl.textContent = String(Math.max(0, Number(mehEl.textContent || 0) - deleted));
      refreshCountsModalIfOpen();
    }
  } catch (err) {
    console.warn('recent meh scrub error', err);
    flashMessage(err?.message || 'Could not scrub recent meh votes right now.');
  }
}

function refreshCountsModalIfOpen() {
  if (document.getElementById('pp-counts-modal')?.style.display === 'flex') {
    renderCountsModal();
  }
}

function updateUserStatusUI() {
  const user = getVisibleUser();
  const div = $('#user-status');
  const loadBtn = $('#load-button');
  if (IS_EMBED_UI) {
    if (div) div.innerHTML = '';
    if (loadBtn) loadBtn.style.display = 'none';
    updateFilterControlsVisibility();
    return;
  }
  if (user) {
    const isAdmin = !authorPreviewMode && currentUserIsAdmin();
    if (div) {
      const label = user.email || user.uid;
      const isTeam = !authorPreviewMode && !!currentAccount?.roles?.includes('team');
      const canEditAuthorProfile = isAdmin;
      const canAccessScoreboard = isAdmin || isTeam;
      const canBuildContests = !authorPreviewMode && (isAdmin || !!currentAccount?.roles?.includes('contest_builder'));
      const canReviewContests = !authorPreviewMode && !isAuthorOnlyAccount() && (canAccessScoreboard || canBuildContests || (user.emailVerified && String(user.email || '').toLowerCase().endsWith('@buttonpoetry.com')));
      const roleBadge = isAdmin
        ? ' <a id="admin-badge" href="/admin.html" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#d7e7e9;color:#2f5d62;font-size:12px;font-weight:600;text-decoration:none;">Admin</a>'
        : '';
      const teamBadge = isTeam
        ? ' <a id="team-admin-badge" href="/admin.html" title="Open team and admin tools" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#efe3ff;color:#5f3b88;font-size:12px;font-weight:600;text-decoration:none;">Team tools</a>'
        : '';
      const profileHref = authorPreviewMode && selectedAuthor ? `/author/edit?reviewAuthor=${encodeURIComponent(selectedAuthor)}` : '/author/edit';
      // The author page editor is hidden from authors for now (Sam, 9 Dec 2026); staff previews keep the link.
      const profileBadge = canEditAuthorProfile && authorPreviewMode
        ? ` <a id="author-profile-badge" href="${profileHref}" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#f0e3d2;color:#7a4d20;font-size:12px;font-weight:600;text-decoration:none;">Edit profile</a>`
        : '';
      const ownContentBadge = ownAuthorName && !authorPreviewMode && !isAuthorOnlyAccount()
        ? ` <a id="author-content-badge" href="/app?author=${encodeURIComponent(ownAuthorName)}&locked=1" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#dceff1;color:#345f64;font-size:12px;font-weight:600;text-decoration:none;">My content</a>`
        : '';
      const reviewAuthorName = authorPreviewMode && selectedAuthor ? selectedAuthor : ownAuthorName;
      const reviewBase = reviewAuthorName
        ? `/app?author=${encodeURIComponent(reviewAuthorName)}&locked=1${filterByBook && selectedBook ? `&book=${encodeURIComponent(selectedBook)}` : ''}${authorPreviewMode ? '&authorPreview=1' : ''}`
        : '';
      const graphicsStartBadges = reviewBase
        ? ` <a id="author-qi-preset" href="${reviewBase}&type=QI" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#dceff1;color:#345f64;font-size:12px;font-weight:700;text-decoration:none;">Start here: quote images</a> <a id="author-int-preset" href="${reviewBase}&type=INT" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#dceff1;color:#345f64;font-size:12px;font-weight:700;text-decoration:none;">Then interior photos</a>`
        : '';
      const browseBadge = ownContentBadge && lockedLane && valuesMatch(selectedAuthor, ownAuthorName)
        ? ' <a id="browse-all-badge" href="/app?browse=1" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#ece7db;color:#5f574b;font-size:12px;font-weight:600;text-decoration:none;">Browse all</a>'
        : '';
      const staffReviewLink = canAccessScoreboard
        ? ' <a href="/staff-review.html">Staff review priorities</a>'
        : '';
      const scoreboardBadge = canAccessScoreboard
        ? ' <a id="scoreboard-badge" href="/scoreboard" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#e6efe1;color:#3f5f36;font-size:12px;font-weight:600;text-decoration:none;">Scoreboard</a>'
        : '';
      const contestBuilderBadge = canBuildContests
        ? ' <a id="contest-builder-badge" href="/contest-builder.html" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#e4eff0;color:#315f64;font-size:12px;font-weight:600;text-decoration:none;">Build contests</a>'
        : '';
      const contestReviewBadge = canReviewContests
        ? ' <a id="contest-review-badge" href="/contest-review.html?view=all" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#e4eff0;color:#315f64;font-size:12px;font-weight:600;text-decoration:none;">Review entries</a>'
        : '';
      // Team view of the assignment hub: only roles the server lets see it (TEAM_VIEW_ROLES in functions/assignment-hub.js).
      const canSeeTeamAssignments = !authorPreviewMode && (isAdmin || ['contest_admin', 'reader_notes'].some((role) => currentAccount?.roles?.includes(role)));
      const teamAssignmentsBadge = canSeeTeamAssignments
        ? ' <a id="team-assignments-badge" href="/assignments.html" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#e6efe1;color:#3f5f36;font-size:12px;font-weight:600;text-decoration:none;">Team assignments</a>'
        : '';
      const feedSignalsBadge = isAdmin
        ? ' <button id="feed-signals-badge" type="button" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;border:1px solid #dad0c1;background:#f5efe4;color:#6a5134;font-size:12px;font-weight:600;cursor:pointer;">Feed signals</button>'
        : '';
      const countsBadge = canAccessScoreboard
        ? ' <button id="counts-badge" type="button" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;border:1px solid #dad0c1;background:#f2eee5;color:#6c6558;font-size:12px;font-weight:600;cursor:pointer;">Counts</button>'
        : '';
      const scrubMehBadge = canAccessScoreboard
        ? ' <button id="scrub-meh-badge" type="button" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;border:1px solid #dad0c1;background:#f8f2e8;color:#7a5c38;font-size:12px;font-weight:600;cursor:pointer;">Scrub recent meh</button>'
        : '';
      const buildBadge = canAccessScoreboard
        ? ` <span id="build-badge" style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#ece7db;color:#6c6558;font-size:12px;font-weight:600;">Build ${getCurrentBuildLabel()}</span>`
        : '';
      const authorPreviewBadge = authorPreviewMode && selectedAuthor
        ? ` <span style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#f0e3d2;color:#7a4d20;font-size:12px;font-weight:600;">Author preview: ${escapeHtml(selectedAuthor)}</span>`
        : '';
      const viewToggle = isAdmin
        ? ` <label style="display:inline-flex;align-items:center;gap:6px;margin-left:8px;padding:4px 10px;border-radius:999px;background:#ffffffcc;border:1px solid #dad0c1;font-size:12px;font-weight:600;color:#2f5d62;">
              <input id="admin-view-toggle" type="checkbox" ${IS_MOBILE_UI ? 'checked' : ''} style="margin:0;accent-color:#2f5d62;" />
              <span>Mobile preview</span>
            </label>`
        : '';
      const staffTools = `${roleBadge}${teamBadge}${ownContentBadge}${graphicsStartBadges}${browseBadge}${profileBadge}${staffReviewLink}${scoreboardBadge}${contestBuilderBadge}${contestReviewBadge}${teamAssignmentsBadge}${feedSignalsBadge}${countsBadge}${scrubMehBadge}${buildBadge}${viewToggle}`;
      if (canAccessScoreboard && !document.getElementById('staff-menu-styles')) {
        const style = document.createElement('style');
        style.id = 'staff-menu-styles';
        style.textContent = `
          .staff-tools-menu { display:inline-block;position:relative;margin-left:8px;vertical-align:middle;z-index:30; }
          .staff-tools-menu summary { display:inline-block;list-style:none;cursor:pointer;padding:7px 11px;border:1px solid #dad0c1;border-radius:10px;background:#fff;color:#2f5d62;font-weight:700; }
          .staff-tools-menu summary::-webkit-details-marker { display:none; }
          .staff-tools-menu summary:focus-visible { outline:2px solid #2f5d62;outline-offset:2px; }
          .staff-tools-menu nav { position:absolute;right:0;top:calc(100% + 6px);width:min(320px,calc(100vw - 32px));max-height:70vh;overflow:auto;padding:8px;border:1px solid #dad0c1;border-radius:14px;background:#fffdf8;box-shadow:0 16px 36px #18130c2e; }
          .staff-tools-menu nav a,.staff-tools-menu nav button,.staff-tools-menu nav label,.staff-tools-menu nav span { display:block !important;width:100%;margin:0 !important;padding:9px 11px !important;border:0 !important;border-radius:8px !important;background:transparent !important;color:#2f5d62 !important;text-align:left;font-size:14px !important; }
          .staff-tools-menu nav a:hover,.staff-tools-menu nav button:hover { background:#d7e7e9 !important; }
          .staff-tools-menu nav label { display:flex !important; }
        `;
        document.head.appendChild(style);
      }
      div.innerHTML = canAccessScoreboard
        ? `Logged in as ${label}${authorPreviewBadge}<details class="staff-tools-menu" id="staff-tools-menu"><summary aria-label="Open navigation menu">☰ Menu</summary><nav aria-label="Team navigation">${staffTools}<button id="logout-button" type="button">Log out</button></nav></details>`
        : `Logged in as ${label}${authorPreviewBadge}${staffTools} <button id="logout-button" type="button">Log out</button>`;
      on($('#logout-button'), 'click', async () => {
        try {
          await firebase.auth().signOut();
        } catch (err) {
          console.warn('Logout failed', err);
        }
      });
      on($('#feed-signals-badge'), 'click', openFeedSignalsModal);
      on($('#counts-badge'), 'click', openCountsModal);
      on($('#scrub-meh-badge'), 'click', () => scrubRecentMehVotes(24));
      on($('#admin-view-toggle'), 'change', (event) => {
        navigateToPreferredView(event.target.checked ? 'mobile' : 'desktop');
      });
    }
    if (loadBtn) loadBtn.disabled = false;
    syncAdminViewToggle(isAdmin);
  } else {
    if (div) {
      div.innerHTML = "<button id='open-login-options'>Log in or create account</button> or continue anonymously";
      on($('#open-login-options'), 'click', showLoginScreen);
    }
    if (loadBtn) loadBtn.disabled = false;
    syncAdminViewToggle(false);
  }
  updateFilterControlsVisibility();
  renderAuthorReviewGuide();
}

// Signed-in author looking at their own lane (locked to their own author name).
function isInOwnAuthorLane() {
  return !!getVisibleUser() && !authorPreviewMode &&
    !!currentAccount?.roles?.includes('author') && !!ownAuthorName &&
    !!filterByAuthor && valuesMatch(selectedAuthor, ownAuthorName);
}

function renderAuthorReviewGuide() {
  const status = document.getElementById('user-status');
  const mobileHeader = IS_MOBILE_UI ? document.querySelector('.wrap > header') : null;
  if ((!status && !mobileHeader) || IS_EMBED_UI) return;
  let guide = document.getElementById('author-review-guide');
  if (!guide) {
    guide = document.createElement('section');
    guide.id = 'author-review-guide';
    guide.setAttribute('aria-label', 'Author review shortcuts');
    guide.style.cssText = `${IS_MOBILE_UI ? 'grid-column:1/-1;width:100%;margin:2px 0 4px;padding:10px 12px;max-height:min(52vh,420px);overflow-y:auto;overscroll-behavior:contain;' : 'max-width:760px;margin:12px auto 18px;padding:16px 20px;'}border:1px solid #d8c8aa;border-radius:12px;background:#fff9ed;color:#302b23;line-height:1.45;`;
    if (status) status.insertAdjacentElement('afterend', guide);
    else mobileHeader.appendChild(guide);
  }
  const isOwnAuthorLane = isInOwnAuthorLane();
  const isStaffPreview = !!getVisibleUser() && authorPreviewMode && !!selectedAuthor &&
    (currentUserIsAdmin() || currentAccount?.roles?.includes('team'));
  guide.hidden = !(isOwnAuthorLane || isStaffPreview);
  const topBar = guide.closest('.top-bar');
  topBar?.classList.toggle('has-author-review-guide', !guide.hidden);
  if (guide.hidden) {
    topBar?.classList.remove('author-guide-collapsed');
    return;
  }
  const laneHref = (type) => `${IS_MOBILE_UI ? '/m' : '/app'}?author=${encodeURIComponent(selectedAuthor)}&locked=1${filterByBook && selectedBook ? `&book=${encodeURIComponent(selectedBook)}` : ''}${authorPreviewMode ? '&authorPreview=1' : ''}&type=${encodeURIComponent(type)}`;
  const savedCollapse = safeLocalStorageGet('pp_author_review_guide_collapsed');
  // Desktop opens on an author's first visit so the button meanings are visible.
  // Phones start folded so the poem stays in view (the tour explains the buttons there).
  // Either way, the author's own choice is remembered after that.
  const collapsed = savedCollapse === 'true' || savedCollapse === 'false'
    ? savedCollapse === 'true'
    : IS_MOBILE_UI;
  topBar?.classList.toggle('author-guide-collapsed', collapsed);
  guide.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
    <h2 style="margin:0;font-size:${IS_MOBILE_UI ? '1rem' : '1.2rem'};">Your book on Poetry Please</h2>
    <button type="button" id="author-review-guide-toggle" style="min-height:44px;" aria-expanded="${!collapsed}" aria-controls="author-review-guide-body">${collapsed ? 'Expand' : 'Collapse'}</button>
  </div>
  <div id="author-review-guide-body" ${collapsed ? 'hidden' : ''} style="margin-top:8px;">
    <p style="margin:0 0 8px;"><strong>1. Pick your favorites.</strong> Start with <a href="${escapeHtml(laneHref('QI'))}">quote images</a> and <a href="${escapeHtml(laneHref('INT'))}">interior photos</a>. Choose <strong>Like</strong> for graphics you want us to use, <strong>Moved Me</strong> for favorites you want in prominent positions and more places, <strong>Meh</strong> if you have no strong preference, or <strong>Dislike</strong> for graphics you do not want us to run again.</p>
    <p style="margin:0 0 8px;"><strong>2. Then your excerpts.</strong> Vote on the <a href="${escapeHtml(laneHref('EXC'))}">excerpts</a> you would most like us to use when we promote your book. Your choices help us decide what to feature and what graphics to make next.</p>
    <p style="margin:0;"><strong>3. Something wrong?</strong> Use <strong>Flag issue with this content</strong> on that item and tell us what's wrong. Our team will fix it or make a new one.</p>
  </div>`;
  guide.querySelector('#author-review-guide-toggle').addEventListener('click', () => {
    const body = guide.querySelector('#author-review-guide-body');
    const nextCollapsed = !body.hidden;
    body.hidden = nextCollapsed;
    const button = guide.querySelector('#author-review-guide-toggle');
    button.textContent = nextCollapsed ? 'Expand' : 'Collapse';
    button.setAttribute('aria-expanded', String(!nextCollapsed));
    safeLocalStorageSet('pp_author_review_guide_collapsed', String(nextCollapsed));
    topBar?.classList.toggle('author-guide-collapsed', nextCollapsed);
    requestAnimationFrame(adjustViewportFit);
  });
}

function parseOptionalCount(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? String(Math.floor(parsed)) : '';
}

function normalizePoemTextForLength(value = '') {
  return String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

function buildPoemLengthText(item = {}, includeMetadata = false) {
  const poemText = normalizePoemTextForLength(item.excerpt || item.fullText || item.text || '');
  if (!includeMetadata) return poemText;
  return [item.author || '', item.title || item.poem || '', poemText]
    .map(normalizePoemTextForLength)
    .filter(Boolean)
    .join('\n');
}

function poemCharacterCount(item = {}, includeMetadata = false) {
  return buildPoemLengthText(item, includeMetadata).length;
}

function poemLineCount(item = {}, includeMetadata = false) {
  const text = buildPoemLengthText(item, includeMetadata);
  return text ? text.split('\n').length : 0;
}

function ensureFullPoemLengthControls() {
  const existing = document.getElementById('fp-length-filter-container');
  if (existing) return existing;
  const typeContainer = document.getElementById('type-filter-container');
  if (!typeContainer) return null;
  const container = document.createElement('div');
  container.id = 'fp-length-filter-container';
  container.style.cssText = 'display:none;gap:8px;align-items:flex-end;flex-wrap:wrap;';
  container.innerHTML = '<label>Max characters <input id="fp-max-characters" type="number" min="0" step="1" inputmode="numeric" placeholder="Any" aria-label="Maximum full poem characters"></label><label>Max lines <input id="fp-max-lines" type="number" min="0" step="1" inputmode="numeric" placeholder="Any" aria-label="Maximum full poem lines"></label><label title="When checked, author and title are prepended as separate lines before both counts are calculated."><input id="fp-length-include-metadata" type="checkbox"> Include author + title in counts</label>';
  typeContainer.insertAdjacentElement('afterend', container);
  document.getElementById('fp-max-characters')?.addEventListener('change', (event) => setFullPoemLengthFilter('characters', event.target.value));
  document.getElementById('fp-max-lines')?.addEventListener('change', (event) => setFullPoemLengthFilter('lines', event.target.value));
  document.getElementById('fp-length-include-metadata')?.addEventListener('change', (event) => setFullPoemLengthFilter('metadata', event.target.checked));
  return container;
}

function updateFilterControlsVisibility() {
  const canSeeDropdownFilters = currentUserIsTeamOrAdmin();
  const roles = Array.isArray(currentAccount?.roles) ? currentAccount.roles : [];
  const canSeeTypeFilter = IS_MOBILE_UI
    ? (isAuthorPromoLane() || (canSeeDropdownFilters && filterByAuthor && selectedAuthor))
    : (canSeeDropdownFilters || (!authorPreviewMode && roles.includes('author')) || isAuthorPromoLane());
  const typeContainer = document.getElementById('type-filter-container');
  const catalogContainer = document.getElementById('catalog-filter-container');
  const eventContainer = document.getElementById('event-filter-container');
  const bookContainer = document.getElementById('book-filter-container');
  const queueModeContainer = document.getElementById('queue-mode-container');
  const lengthContainer = ensureFullPoemLengthControls();
  ensureTeamReviewFilters(canSeeDropdownFilters && !eventReadingMode);
  if (eventReadingMode) {
    [typeContainer, catalogContainer, eventContainer, bookContainer, queueModeContainer, lengthContainer]
      .forEach((el) => { if (el) el.style.display = 'none'; });
    return;
  }
  if (typeContainer) {
    if (canSeeTypeFilter) typeContainer.style.removeProperty('display');
    else typeContainer.style.display = 'none';
  }
  if (catalogContainer) {
    if (canSeeDropdownFilters) catalogContainer.style.removeProperty('display');
    else catalogContainer.style.display = 'none';
  }
  if (eventContainer) {
    if (canSeeDropdownFilters) eventContainer.style.removeProperty('display');
    else eventContainer.style.display = 'none';
  }
  if (bookContainer) {
    if (canSeeDropdownFilters) bookContainer.style.removeProperty('display');
    else bookContainer.style.display = 'none';
  }
  if (queueModeContainer) {
    if (canSeeDropdownFilters) queueModeContainer.style.removeProperty('display');
    else queueModeContainer.style.display = 'none';
  }
  if (lengthContainer) {
    const showLengthFilters = canSeeDropdownFilters && normalizeFilterValue(selectedType) === 'fp' && !IS_EMBED_UI;
    lengthContainer.style.display = showLengthFilters ? (IS_MOBILE_UI ? 'grid' : 'flex') : 'none';
  }
  updateAuthorPromoControls();
}

async function refreshCurrentAccount() {
  const user = getVisibleUser();
  if (!user) {
    currentAccount = null;
    updateFilterControlsVisibility();
    return null;
  }
  try {
    currentAccount = await api('me', { method: 'GET' });
  } catch (err) {
    console.warn('Failed to load account state', err);
    currentAccount = null;
  }
  updateFilterControlsVisibility();
  return currentAccount;
}

async function prepareOwnAuthorLane(user) {
  ownAuthorName = '';
  if (authorPreviewMode && selectedAuthor &&
      (currentUserIsAdmin() || currentAccount?.roles?.includes('team'))) {
    if (!isPromoType(selectedType)) selectedType = 'PROMO';
    syncFilterControls();
    writeRouteState();
    updateFilterControlsVisibility();
    return;
  }
  if (!user || !currentAccount?.roles?.includes('author')) return;
  try {
    // The server resolves this account's profile; do not infer a pen name from
    // email or let the browser select another author. The account call carries
    // the name, so the first card does not wait on the author editor's full
    // library read. That lookup remains only as a fallback.
    if (typeof currentAccount.authorDisplayName === 'string') {
      ownAuthorName = currentAccount.authorDisplayName.trim();
    } else {
      const data = await api('my/authorProfileEditorData', { method: 'GET' });
      if (firebase.auth().currentUser?.uid !== user.uid) return;
      ownAuthorName = String(data?.profile?.displayName || data?.workingProfile?.displayName || '').trim();
    }
  } catch (err) {
    console.warn('Could not resolve own author profile for feed routing', err);
    return;
  }

  const isAuthorOnly = !currentAccount?.roles?.some((role) => role === 'team' || role === 'admin');
  const browseRequested = new URLSearchParams(window.location.search).get('browse') === '1';
  if (!ownAuthorName || !isAuthorOnly || browseRequested || authorPreviewMode ||
      readAuthorInviteToken() || selectedItemId) return;

  selectedAuthor = ownAuthorName;
  filterByAuthor = true;
  lockedLane = true;
  if (!isPromoType(selectedType)) selectedType = 'PROMO';
  syncFilterControls();
  writeRouteState();
  updateFilterControlsVisibility();
}

async function mergeAnonymousVotesIntoAccount() {
  const user = getVisibleUser();
  if (!user?.email) return;
  const anonId = localStorage.getItem('pp_anon');
  if (!anonId) return;
  const markerKey = `pp_anon_merged_${user.email.toLowerCase()}`;
  if (localStorage.getItem(markerKey) === anonId) return;
  try {
    await api('mergeAnonVotes', { body: { anonId } });
    localStorage.setItem(markerKey, anonId);
    localStorage.removeItem('pp_anon');
  } catch (err) {
    console.warn('Failed to merge anonymous votes into account', err);
  }
}
function showAppScreen() {
  show($('#login-screen'), false);
  show($('#registration-screen'), false);
  show($('#poetry-screen'), true);
}

function showLoginScreen() {
  hideWelcomeChoice();
  show($('#registration-screen'), false);
  show($('#login-screen'), true);
  show($('#poetry-screen'), false);
  const googleButton = $('#login-google');
  if (googleButton) {
    const unavailable = isFirebasePreviewChannel();
    googleButton.disabled = unavailable;
    googleButton.textContent = unavailable ? 'Google sign-in unavailable in this preview' : 'Continue with Google';
  }
  if (isFirebasePreviewChannel()) {
    setLoginStatus('This Firebase preview channel does not complete Google authentication. Use email and password to test this preview; the production Google flow is unchanged.');
  }
  $('#email')?.focus();
}

function showRegistrationForm() {
  hideWelcomeChoice();
  show($('#login-screen'), false);
  show($('#registration-screen'), true);
  show($('#poetry-screen'), false);
  $('#reg-email')?.focus();
}

function setLoginStatus(message = '') {
  const status = $('#login-status');
  if (status) status.textContent = message;
}

function isFirebasePreviewChannel() {
  return /^poetryplease-org--.+\.web\.app$/i.test(window.location.hostname);
}

async function signInWithGoogle() {
  hideWelcomeChoice();
  if (isFirebasePreviewChannel()) {
    showLoginScreen();
    return;
  }

  const auth = firebase.auth();
  const provider = new firebase.auth.GoogleAuthProvider();

  // Preserve the production behavior: redirect on mobile, popup on desktop,
  // and redirect fallback when the popup is blocked or unavailable.
  const isMobileUA = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  try {
    if (isMobileUA) {
      await auth.signInWithRedirect(provider);
      return;
    }
    await auth.signInWithPopup(provider);
  } catch (err) {
    if (
      err?.code === 'auth/popup-blocked' ||
      err?.code === 'auth/cancelled-popup-request' ||
      /opener|blocked|closed|COOP/i.test(err?.message || '')
    ) {
      await auth.signInWithRedirect(provider);
    } else {
      console.error('Google sign-in failed:', err);
      setLoginStatus(`Google sign-in failed (${err?.code || 'unknown-error'}). Please try again or use email and password.`);
    }
  }
}

// Email sign-in and sign-up problems show as a plain line on the screen,
// not a browser pop-up with Firebase's own wording.
function emailAuthProblemText(err, { registering = false } = {}) {
  const code = String(err?.code || '');
  if (['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-not-found'].includes(code)) {
    return "That email and password don't match. Try again, or use Reset password. If you usually sign in with Google, use Continue with Google instead.";
  }
  if (code === 'auth/invalid-email') return "That email address doesn't look right. Please check it and try again.";
  if (code === 'auth/missing-password') return 'Please enter your password.';
  if (code === 'auth/too-many-requests') return 'Too many tries in a row. Wait a few minutes, or use Reset password.';
  if (code === 'auth/user-disabled') return 'This account is turned off. Reply to your invitation email or contact our support team for help.';
  if (code === 'auth/email-already-in-use') return 'That email already has an account. Go back to Log in, or use Reset password there.';
  if (code === 'auth/weak-password') return 'Please choose a password with at least 6 characters.';
  if (code === 'auth/network-request-failed') return "We couldn't reach the server. Check your connection and try again.";
  return `${registering ? 'Sign-up' : 'Sign-in'} didn't work${code ? ` (${code})` : ''}. Please try again.`;
}

function setRegistrationStatus(message = '') {
  let status = $('#registration-status');
  if (!status && message) {
    status = document.createElement('div');
    status.id = 'registration-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    $('#registration-form')?.insertAdjacentElement('afterend', status);
  }
  if (status) status.textContent = message;
}

async function handleEmailLogin(e) {
  e?.preventDefault();
  setLoginStatus('');
  try { await firebase.auth().signInWithEmailAndPassword($('#email')?.value, $('#password')?.value); }
  catch (e2) {
    console.warn('Email sign-in failed', e2?.code || e2);
    setLoginStatus(emailAuthProblemText(e2));
  }
}

async function handlePasswordReset() {
  const emailInput = $('#email');
  const email = (emailInput?.value || '').trim();
  const button = $('#forgot-password');
  const status = $('#password-reset-status');
  if (!email) {
    if (status) status.textContent = 'Enter your email address first.';
    emailInput?.focus();
    return;
  }

  if (button) button.disabled = true;
  if (status) status.textContent = 'Sending password reset email…';
  try {
    await firebase.auth().sendPasswordResetEmail(email);
    if (status) status.textContent = 'If this email has an account, a password reset message is on the way.';
  } catch (err) {
    if (err?.code === 'auth/user-not-found') {
      if (status) status.textContent = 'If this email has an account, a password reset message is on the way.';
    } else {
      console.error('Password reset failed:', err);
      if (status) status.textContent = 'Password reset could not be sent. Please try again or contact support@buttonpoetry.com.';
    }
  } finally {
    if (button) button.disabled = false;
  }
}

async function handleRegistration(e) {
  e?.preventDefault();
  setRegistrationStatus('');
  try { await firebase.auth().createUserWithEmailAndPassword($('#reg-email')?.value, $('#reg-password')?.value); }
  catch (e2) {
    console.warn('Email sign-up failed', e2?.code || e2);
    setRegistrationStatus(emailAuthProblemText(e2, { registering: true }));
  }
}

// ===== API Mappings (to your Cloud Functions) =====
const STARTUP_BATCH_SIZE = 40;
const WELCOME_BATCH_SIZE = 12;
const WELCOME_CALIBRATION_VOTES = 8;
const FULL_HYDRATION_BATCH_SIZE = 1000;
const FILTERED_REVIEW_BATCH_SIZE = 120;
const fetchBootstrapWrapped       = () => api('bootstrap',       { body: { limit: STARTUP_BATCH_SIZE, includeRatingsSummary: false } });
const fetchBootstrapAnonWrapped   = (anonId, welcome = false) => api('bootstrap', {
  body: {
    anonId,
    limit: welcome ? WELCOME_BATCH_SIZE : STARTUP_BATCH_SIZE,
    welcome,
    includeRatingsSummary: false,
  }
});
const fetchFilteredWrapped        = (filters) => api('fetchFiltered', { body: { limit: FILTERED_REVIEW_BATCH_SIZE, ...filters } });
const fetchEmbedBookWrapped       = (filters) => api('fetchFiltered', { body: { limit: 20, embedBook: true, ...filters } });
const fetchFullDataWrapped        = () => api('fetchData',        { body: { limit: FULL_HYDRATION_BATCH_SIZE, includeDomainMeta: true } });
const fetchFullDataAnonWrapped    = (anonId) => api('fetchDataAnon', { body: { anonId, limit: FULL_HYDRATION_BATCH_SIZE, includeDomainMeta: true } });
const fetchContentByIdWrapped     = (id) => api(`contentById?id=${encodeURIComponent(id)}`, { method: 'GET' });
const getJSONWrapped              = (path) => api(path, { method: 'GET' });
const submitVoteWrapped           = (imageId, voteType, userId) => api('vote', { body: { imageId, voteType, userId } });
const getRatingsSummaryWrapped    = () => api('ratingsSummary',  { method: 'GET' });
const submitContentFlagWrapped    = (imageId, note) => api('contentFlags', { method: 'POST', body: { imageId, note } });

function hideWelcomeChoice() {
  const el = document.getElementById('pp-welcome-choice');
  if (el) el.remove();
}

function showWelcomeChoice() {
  if (IS_EMBED_UI || document.getElementById('pp-welcome-choice')) return;
  const visible = getVisibleUser();
  if (visible) return;
  const el = document.createElement('div');
  el.id = 'pp-welcome-choice';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'pp-welcome-title');
  el.innerHTML = `
    <div class="pp-welcome-card">
      <div class="pp-welcome-kicker">Poetry, Please</div>
      <h2 id="pp-welcome-title">Start reading now</h2>
      <p>Votes are welcome either way. Log in when you want them saved across devices.</p>
      <div class="pp-welcome-actions">
        <button id="pp-welcome-continue" class="pp-welcome-primary" type="button">Continue without logging in</button>
        <button id="pp-welcome-login" class="pp-welcome-secondary" type="button">Log in or create account</button>
      </div>
    </div>
  `;
  document.body.appendChild(el);
  window.ppTrack?.('welcome_prompt_shown');
  document.getElementById('pp-welcome-continue')?.addEventListener('click', () => {
    window.ppTrack?.('welcome_prompt_choice', { choice: 'continue' });
    hideWelcomeChoice();
    if (!currentItem) ppAutoloadFirstItem();
  });
  document.getElementById('pp-welcome-login')?.addEventListener('click', () => {
    window.ppTrack?.('welcome_prompt_choice', { choice: 'login' });
    showLoginScreen();
  });
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    window.ppTrack?.('welcome_prompt_choice', { choice: 'dismiss' });
    hideWelcomeChoice();
  });
  document.getElementById('pp-welcome-continue')?.focus();
}

// Of 17 real email readers who saw the login prompt (Oct 22-25), 3 answered
// and none voted. Skip it for email arrivals and record the skip so the effect
// on votes can be measured.
const EMAIL_REFERRER_HOSTS = /(^|\.)(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com|mail\.aol\.com)$/;
function isEmailArrival() {
  try {
    if (sessionStorage.getItem('pp_email_arrival') === '1') return true;
    const params = new URLSearchParams(location.search);
    let referrerHost = '';
    try { referrerHost = document.referrer ? new URL(document.referrer).hostname : ''; } catch (_) {}
    const email = params.get('utm_medium')?.toLowerCase() === 'email' || params.has('mc_cid')
      || EMAIL_REFERRER_HOSTS.test(referrerHost);
    if (email) sessionStorage.setItem('pp_email_arrival', '1');
    return email;
  } catch (_) {
    return false;
  }
}

function scheduleWelcomeChoice() {
  if (IS_EMBED_UI) return;
  if (isEmailArrival()) {
    window.ppTrack?.('welcome_prompt_skipped', { reason: 'email' });
    return;
  }
  window.setTimeout(() => {
    if (!window.__pp_authResolved) return;
    if (currentItem || getVisibleUser()) return;
    // The first card is still loading. Hold the prompt until that card is
    // showing, so it never covers a loading placeholder. If no card arrives
    // (empty or failed feed), show it anyway after the maximum wait.
    let shown = false;
    const showOnce = () => {
      if (shown) return;
      shown = true;
      showWelcomeChoice();
    };
    if (firstCardSettled) { showOnce(); return; }
    firstCardWaiters.push(showOnce);
    window.setTimeout(showOnce, WELCOME_CHOICE_MAX_WAIT_MS);
  }, 1400);
}
const WELCOME_CHOICE_MAX_WAIT_MS = 8000;

// ===== Campaign tags on book links =====
// Same rule and storage key as campaignBookUrl in scroll-feed-core.js: keep the
// arrival link's utm_ tags for the visit and add them to buttonpoetry.com book
// links, so a sale that starts from a text or email is credited to it.
const PP_CAMPAIGN_KEY = 'pp_campaign_utm';
function ppArrivalCampaign() {
  const tags = {};
  try {
    for (const [key, value] of new URLSearchParams(location.search)) if (key.startsWith('utm_') && value) tags[key] = value;
    if (Object.keys(tags).length) sessionStorage.setItem(PP_CAMPAIGN_KEY, JSON.stringify(tags));
    else return JSON.parse(sessionStorage.getItem(PP_CAMPAIGN_KEY) || '{}') || {};
  } catch (_) { /* Storage unavailable: use this page's tags only. */ }
  return tags;
}
ppArrivalCampaign();
function ppCampaignBookUrl(value) {
  try {
    const url = new URL(String(value));
    if (url.protocol !== 'https:') return '';
    const campaign = ppArrivalCampaign();
    if (!Object.keys(campaign).length || !/(^|\.)buttonpoetry\.com$/i.test(url.hostname)) return url.href;
    if ([...url.searchParams.keys()].some((key) => key.startsWith('utm_'))) return url.href;
    for (const [key, val] of Object.entries(campaign)) url.searchParams.set(key, val);
    return url.href;
  } catch (_) {
    return '';
  }
}
function ppOpenBook(item) {
  const href = item && item.bookUrl ? ppCampaignBookUrl(item.bookUrl) : '';
  if (href) window.open(href, '_blank', 'noopener,noreferrer');
}

// ===== Anonymous ID helper (local only, no API) =====
async function getOrCreateAnonId() {
  let anon = localStorage.getItem('pp_anon');
  if (anon) return anon;

  anon = 'local-' + Math.random().toString(36).slice(2, 10);
  localStorage.setItem('pp_anon', anon);
  return anon;
}


/* ============================================================
   Frontend functionality (filters, metadata, votes, counters)
   ============================================================ */

// --- Minimal CSS injection (works even if styles.css missing) ---
(function injectUIPatchStyles(){
  const css = `
  #pp-welcome-choice{
    position:fixed;
    inset:0;
    z-index:22000;
    display:flex;
    align-items:center;
    justify-content:center;
    padding:24px;
    background:rgba(250,247,240,0.78);
    backdrop-filter:blur(5px);
  }
  .pp-welcome-card{
    width:min(100%,420px);
    border:1px solid #d8cdbd;
    border-radius:20px;
    background:#fffaf2;
    box-shadow:0 24px 80px rgba(43,34,24,0.18);
    padding:28px;
    text-align:center;
    color:#34291f;
  }
  .pp-welcome-kicker{
    font:600 12px/1.2 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
    letter-spacing:0.16em;
    text-transform:uppercase;
    color:#7a6d5c;
    margin-bottom:10px;
  }
  .pp-welcome-card h2{
    margin:0;
    font-family:Georgia,serif;
    font-size:34px;
    line-height:1.05;
    letter-spacing:0;
  }
  .pp-welcome-card p{
    margin:12px 0 22px;
    font-size:15px;
    line-height:1.45;
    color:#6c6558;
  }
  .pp-welcome-actions{
    display:flex;
    gap:10px;
    justify-content:center;
    flex-wrap:wrap;
  }
  .pp-welcome-actions button{
    min-height:44px;
    border:1px solid #d8cdbd;
    border-radius:999px;
    padding:12px 18px;
    font-weight:700;
    cursor:pointer;
  }
  .pp-welcome-primary{ background:#34291f; color:#fff; }
  .pp-welcome-secondary{ background:#fff; color:#34291f; }
  @media (max-width: 520px) {
    #pp-welcome-choice{ align-items:flex-end; padding:16px; }
    .pp-welcome-card{ padding:24px 20px; }
    .pp-welcome-card h2{ font-size:30px; }
    .pp-welcome-actions{ flex-direction:column; }
    .pp-welcome-actions button{ width:100%; }
  }
  .top-bar{ display:flex; align-items:center; gap:12px; flex-wrap:nowrap; padding:8px 12px; }
  .top-bar .spacer{flex:1;}
  #user-status{ white-space:nowrap; font-size:.9rem; opacity:.9; }
  @media (min-width: 900px) {
    .top-bar.has-author-review-guide { align-items:flex-start; }
    .top-bar.has-author-review-guide:not(.author-guide-collapsed) { flex-wrap:wrap; }
    .top-bar.has-author-review-guide:not(.author-guide-collapsed) #author-review-guide { flex:1 1 100%; }
    .top-bar.author-guide-collapsed { position:relative; padding-right:250px; }
    .top-bar.author-guide-collapsed #user-status { white-space:normal; }
    .top-bar.author-guide-collapsed #author-review-guide {
      position:absolute; top:8px; right:12px; z-index:10;
      margin:0 !important; max-width:420px !important; box-sizing:border-box;
    }
  }

  #media-wrap{ max-width:min(1280px,98vw); margin:6px auto 12px; text-align:center; }
  .button-row{ display:flex; justify-content:center; gap:10px; margin:10px 0 0; flex-wrap:wrap; }
  #btn-go-back:disabled{ opacity:.45; cursor:not-allowed; }
  .button-container{ display:flex; justify-content:center; }
  h1#page-title{ display:none !important; }
  #load-button{
    font-family:"Cormorant Garamond", Garamond, "Times New Roman", serif;
    font-size:clamp(26px, 3.2vw, 42px);
    line-height:1;
    padding:16px 34px 18px;
    border-radius:4px;
    border:1px solid #b8aea0;
    background:#f5ebdb;
    color:#2f2417;
    box-shadow:0 1px 0 rgba(255,255,255,0.6) inset;
    transition:background-color 120ms ease, border-color 120ms ease, transform 120ms ease, box-shadow 120ms ease;
  }
  #load-button:hover:not(:disabled){
    background:#eadbc4;
    border-color:#9c8d7a;
    box-shadow:0 2px 8px rgba(73,54,24,0.08);
  }
  #load-button:active:not(:disabled){
    background:#dfceb5;
    transform:translateY(1px);
    box-shadow:0 1px 3px rgba(73,54,24,0.08) inset;
  }
  #load-button:focus-visible{
    outline:2px solid #8a7352;
    outline-offset:2px;
  }

  #counters-bar{ display:none !important; position:sticky; bottom:0; justify-content:center; gap:18px;
    padding:10px 12px; border-top:1px solid #e6e6e6; background:#faf7f0; z-index:5; }
  #counters-bar span{ white-space:nowrap; }

  /* Viewport-fit scaffolding */
  html, body { height: 100%; background:#faf7f0; color:#111; }
  body { min-height: 100dvh; }
  .media-box {
    height: var(--media-max-h, 70dvh);
    max-height: var(--media-max-h, 70dvh);
    display: flex; align-items: center; justify-content: center;
    width: 100%;
    overflow: hidden;
    box-sizing: border-box;
    padding: 0;
  }
  .media-box.text-media-box {
    height: auto;
    max-height: none;
    min-height: 0;
    flex-direction: column;
    align-items: center;
    overflow: visible;
    padding-top: 8px;
  }
  /* Hug the video. The box used to keep the full media height while a
     width-limited video sat centred inside it, leaving a big gap above. */
  .media-box.video-media-box {
    height: auto;
    max-height: none;
    overflow: visible;
  }
  .video-frame-shell{
    width:min(100%, calc(var(--media-max-h, 70dvh) * 16 / 9));
    max-width:100%;
    aspect-ratio:16 / 9;
    margin:0 auto;
    border-radius:12px;
    overflow:hidden;
    background:#000;
    box-sizing:border-box;
  }
  .video-frame-shell.is-portrait{
    width:min(100%, calc(var(--media-max-h, 70dvh) * 9 / 16), 420px);
    aspect-ratio:9 / 16;
  }
  .video-frame-shell iframe,
  .video-frame-shell video{
    width:100%;
    height:100%;
    max-width:100%;
    max-height:100%;
    display:block;
    border:0;
    object-fit:contain;
    background:#000;
  }
  .media-box > a{
    display:flex;
    align-items:center;
    justify-content:center;
    width:100%;
    height:100%;
  }
  .media-box img, .media-box video {
    max-width: 100%;
    max-height: 100%;
    height: auto;
    object-fit: contain;
  }
  .media-box.int-media-box { flex-direction: column; background: #000; }
  .int-media-box img { flex: 1 1 auto; min-height: 0; }
  .int-source-caption {
    flex: 0 0 auto;
    max-width: 100%;
    box-sizing: border-box;
    padding: 8px 16px 12px;
    color: #fff;
    font: 13px/1.3 system-ui, sans-serif;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .int-source-caption span { display: block; }
  .int-source-caption-title { font-weight: 600; margin-bottom: 2px; }
  .int-source-caption .int-source-book { font-style: italic; opacity: .8; }

  /* Mobile: transform only the IMAGE pixels, not the UI/layout */
  .media-box img {
    transform: translate(var(--pp-media-x, 0px), var(--pp-media-y, 0px)) scale(var(--pp-media-zoom, 1));
    transform-origin: center center;
    transition: transform 120ms ease;
    touch-action: pan-y;
  }

  .button-row { padding-bottom: env(safe-area-inset-bottom, 0); }

  .excerpt-text { max-width: min(1000px, 95vw); margin: 0 auto; text-align: left; white-space: pre-wrap; }
  .excerpt-text.excerpt-card {
    width: min(1000px, 88vw);
    max-width: min(1000px, 88vw);
    padding: 4px 10px 0;
  }
  .excerpt-text.full-poem-scroll-shell {
    width: min(1000px, 88vw);
    max-width: min(1000px, 88vw);
    max-height: min(var(--media-max-h, 70dvh), 58dvh);
    height: auto;
    overflow: hidden;
    box-sizing: border-box;
    padding: 4px 14px 12px;
  }
  .full-poem-scroll-content {
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
  }
  .text-media-heading {
    display: none;
    width: min(1000px, 88vw);
    box-sizing: border-box;
    padding: 0 14px 10px;
    text-align: left;
    line-height: 1.3;
  }
  body[data-ui="mobile"] .text-media-heading { display: block; color: #fff; }
  .text-media-heading-title { display: block; font-weight: 700; }
  .text-media-heading-author { display: block; opacity: .78; font-size: .85em; }
  .excerpt-source-caption { margin-top: 1rem; font-size: .85em; line-height: 1.35; opacity: .8; }
  .excerpt-source-caption-title, .excerpt-source-caption-author { display: block; }
  .excerpt-source-caption-title { font-style: italic; }
  .excerpt-text.full-poem-scroll-shell.is-overflowing {
    overflow-y: auto;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }
  .excerpt-text.full-poem-scroll-shell.is-overflowing::-webkit-scrollbar { display: none; }
  .excerpt-text.full-poem-scroll-shell.is-overflowing .full-poem-scroll-content {
    justify-content: flex-start;
    padding-bottom: 18vh;
  }
  .full-poem-scroll-controls {
    display: none;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin: 8px auto 0;
  }
  .full-poem-scroll-controls.is-visible { display: flex; }
  .full-poem-scroll-controls button {
    min-height: 38px;
    padding: 7px 11px;
    font-size: 0.85rem;
  }
  .full-poem-more-button {
    width: 42px;
    font-size: 1.15rem !important;
    line-height: 1;
  }
  .full-poem-scroll-controls.is-at-end .full-poem-more-button {
    opacity: 0.45;
  }
  .full-poem-title { margin: 0 0 1.4rem; font-size: clamp(1.1rem, 2vw, 1.35rem); font-weight: 700; line-height: 1.2; }
  .full-poem-body { margin: 0; }
  .poem-logical-line { display:block; padding-left:2em; text-indent:-2em; overflow-wrap:break-word; }
  @media (max-width: 768px) {
    .text-media-heading,
    .excerpt-text.excerpt-card,
    .excerpt-text.full-poem-scroll-shell {
      width: calc(100vw - 12px);
      max-width: calc(100vw - 12px);
      box-sizing: border-box;
      padding-left: 8px;
      padding-right: 8px;
    }
    .full-poem-scroll-content { width: 100%; max-width: 100%; }
  }
  body[data-ui="mobile"] .text-media-heading,
  body[data-ui="mobile"] .excerpt-text.excerpt-card,
  body[data-ui="mobile"] .excerpt-text.full-poem-scroll-shell {
    width: 100%;
    max-width: 100%;
  }
  body[data-ui="mobile"] .excerpt-text.full-poem-scroll-shell.is-overflowing .full-poem-scroll-content {
    padding-bottom: max(18vh, 140px);
  }
  .meta-row { display:flex; justify-content:space-between; align-items:center; gap:12px; margin:6px 0; padding:0 6px; }
  .meta-row p { margin:0; }
  .vote-btn.voted { opacity:.85; }
  .toast { color:#0a7e22; margin-top:8px; min-height:1.4em; }
  .vote-counter { padding:5px 10px; border:1px solid #e6e6e6; border-radius:6px; background:#fafafa; }
  .review-progress { margin:0 auto 6px; padding:4px 12px; border-radius:999px; background:#efeade;
    color:#4a4336; font-size:13px; font-weight:700; width:fit-content; max-width:100%; text-align:center; }
  .review-progress[hidden] { display:none; }
  body[data-ui="embed"]{
    background:#f7f1e5;
    padding:0;
    margin:0;
  }
  body[data-ui="embed"] #user-status,
  body[data-ui="embed"] #type-filter-container,
  body[data-ui="embed"] #catalog-filter-container,
  body[data-ui="embed"] #book-filter-container,
  body[data-ui="embed"] #queue-mode-container,
  body[data-ui="embed"] #login-screen,
  body[data-ui="embed"] #registration-screen,
  body[data-ui="embed"] #load-button,
  body[data-ui="embed"] #review-progress,
  body[data-ui="embed"] #vote-row,
  body[data-ui="embed"] #counters-bar,
  body[data-ui="embed"] #error,
  body[data-ui="embed"] #message{
    display:none !important;
  }
  body[data-ui="embed"] #poetry-screen{
    max-width:min(960px, 100vw);
    margin:0 auto;
    padding:10px clamp(8px, 2vw, 18px) 14px;
    box-sizing:border-box;
  }
  body[data-ui="embed"] #gallery{
    display:none !important;
  }
  body[data-ui="embed"] #media-wrap{
    max-width:min(920px, 100vw);
    margin:0 auto 6px;
  }
  body[data-ui="embed"] .media-box{
    height:min(74dvh, 860px);
    max-height:min(74dvh, 860px);
  }
  body[data-ui="embed"] .meta-row{
    padding:0;
    margin:4px 0;
  }
  body[data-ui="embed"] .meta-row p{
    font-size:14px;
    line-height:1.35;
  }
  body[data-ui="embed"] #under-controls{
    margin-top:8px;
    gap:12px;
  }
  body[data-ui="embed"] #under-controls button{
    padding:10px 16px;
    border-radius:999px;
    border:1px solid #d7cbb8;
    background:#fffaf2;
    color:#3b3022;
    font-weight:600;
    cursor:pointer;
  }
  body[data-ui="embed"] .video-frame-shell{
    box-shadow:0 8px 30px rgba(30, 26, 21, 0.08);
  }
  @media (max-width: 680px) {
    body[data-ui="embed"] #poetry-screen{
      padding:8px 8px 10px;
    }
    body[data-ui="embed"] .media-box{
      height:min(70dvh, 720px);
      max-height:min(70dvh, 720px);
    }
    body[data-ui="embed"] #under-controls{
      gap:8px;
    }
    body[data-ui="embed"] #under-controls button{
      padding:9px 13px;
      font-size:13px;
    }
    body[data-ui="embed"] .meta-row p{
      font-size:13px;
    }
  }
  `;
  const tag = document.createElement('style'); tag.appendChild(document.createTextNode(css)); document.head.appendChild(tag);
})();

// --- Top bar slotting existing user-status (skip on mobile UI) ---
(function buildTopBar(){
  if (IS_MOBILE_UI || IS_EMBED_UI) return; // do not inject desktop top bar on mobile/embed
  if (document.querySelector('.top-bar')) return;
  const topBar = document.createElement('div'); topBar.className = 'top-bar';
  const filters = document.createElement('div'); filters.id = 'filters';
  const spacer = document.createElement('div'); spacer.className = 'spacer';
  let userStatus = document.querySelector('#user-status'); if (!userStatus){ userStatus = document.createElement('div'); userStatus.id='user-status'; }
  topBar.append(filters, spacer, userStatus); document.body.insertBefore(topBar, document.body.firstChild);
})();

// ===== State =====
const historyStack = [];
let currentItem = null;
window.currentItem = null; // <-- expose for mobile.html

let lastData = null;     // server payload (fetchData / fetchDataAnon)
let fullFeedHydrationStarted = false;
let fullFeedHydrationDone = false;
let queue = [];          // filtered & shuffled list
let idx = -1;            // position in queue
let isTransitioning = false;

function postEmbedSize() {
  if (!IS_EMBED_UI) return;
  try {
    const height = Math.max(
      document.body?.scrollHeight || 0,
      document.documentElement?.scrollHeight || 0
    );
    window.parent?.postMessage({
      type: 'poetry-please-embed-resize',
      height,
      href: window.location.href,
    }, '*');
  } catch (_err) {}
}

// ===== Mobile pinch-to-zoom and pan (image only) =====
const __ppGestureState = new WeakMap();
const __ppPoemScrollState = new WeakMap();

function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }

function getGestureState_(imgEl) {
  if (!imgEl) return { scale: 1, x: 0, y: 0 };
  if (!__ppGestureState.has(imgEl)) {
    __ppGestureState.set(imgEl, { scale: 1, x: 0, y: 0, mode: '', startX: 0, startY: 0, baseX: 0, baseY: 0, pinchStartDist: 0, pinchStartScale: 1 });
  }
  return __ppGestureState.get(imgEl);
}

function clampGestureState_(imgEl, state) {
  const baseW = imgEl?.offsetWidth || 0;
  const baseH = imgEl?.offsetHeight || 0;
  const overflowX = Math.max(0, ((baseW * state.scale) - baseW) / 2);
  const overflowY = Math.max(0, ((baseH * state.scale) - baseH) / 2);
  state.x = clamp(state.x, -overflowX, overflowX);
  state.y = clamp(state.y, -overflowY, overflowY);
  if (state.scale <= 1.001) {
    state.scale = 1;
    state.x = 0;
    state.y = 0;
  }
  return state;
}

function applyMediaTransform_(imgEl) {
  const state = clampGestureState_(imgEl, getGestureState_(imgEl));
  const box = imgEl?.closest?.('.media-box');
  if (box) {
    box.style.setProperty('--pp-media-zoom', String(state.scale));
    box.style.setProperty('--pp-media-x', `${state.x}px`);
    box.style.setProperty('--pp-media-y', `${state.y}px`);
  }
}

function teardownFullPoemAutoScroll_(shell) {
  const state = __ppPoemScrollState.get(shell);
  if (!state) return;
  if (state.rafId) cancelAnimationFrame(state.rafId);
  if (state.resumeTimer) clearTimeout(state.resumeTimer);
  if (state.resizeObserver) state.resizeObserver.disconnect();
  if (Array.isArray(state.listeners)) {
    state.listeners.forEach(({ target, type, handler, options }) => target.removeEventListener(type, handler, options));
  }
  shell.classList.remove('is-user-paused');
  __ppPoemScrollState.delete(shell);
}

function setupFullPoemAutoScroll_(shell) {
  if (!shell) return;
  teardownFullPoemAutoScroll_(shell);

  const maxScroll = Math.max(0, shell.scrollHeight - shell.clientHeight);
  const overflowThreshold = 2;
  const controls = shell.parentElement?.querySelector('.full-poem-scroll-controls');
  shell.classList.toggle('is-overflowing', maxScroll > overflowThreshold);
  shell.scrollTop = 0;
  controls?.classList.toggle('is-visible', maxScroll > overflowThreshold);
  controls?.classList.remove('is-at-end');
  if (maxScroll <= overflowThreshold) {
    const resizeObserver = new ResizeObserver(() => {
      if ((shell.scrollHeight - shell.clientHeight) > overflowThreshold) setupFullPoemAutoScroll_(shell);
    });
    resizeObserver.observe(shell);
    __ppPoemScrollState.set(shell, { resizeObserver, listeners: [] });
    return;
  }

  const state = {
    rafId: 0,
    lastTs: 0,
    pausedUntil: performance.now() + 500,
    listeners: [],
    pausedByUser: false,
    resizeObserver: null,
  };
  const speed = IS_MOBILE_UI ? 14 : 20;

  const addListener = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    state.listeners.push({ target, type, handler, options });
  };

  const modeButton = controls?.querySelector('.full-poem-scroll-mode');
  const moreButton = controls?.querySelector('.full-poem-more-button');
  const setPaused = (paused) => {
    state.pausedByUser = paused;
    state.lastTs = 0;
    shell.classList.toggle('is-user-paused', state.pausedByUser);
    if (modeButton) {
      modeButton.textContent = state.pausedByUser ? 'Auto-scroll: Off' : 'Auto-scroll: On';
      modeButton.setAttribute('aria-pressed', String(!state.pausedByUser));
    }
    if (!paused && !state.rafId) state.rafId = requestAnimationFrame(tick);
  };
  if (modeButton) addListener(modeButton, 'click', () => setPaused(!state.pausedByUser));
  if (moreButton) addListener(moreButton, 'click', () => {
    setPaused(true);
    shell.scrollBy({ top: Math.max(120, shell.clientHeight * 0.72), behavior: 'smooth' });
  });
  ['wheel', 'touchstart', 'pointerdown'].forEach((type) => addListener(shell, type, () => setPaused(true), { passive: true }));
  addListener(shell, 'scroll', () => {
    const remaining = shell.scrollHeight - shell.clientHeight - shell.scrollTop;
    controls?.classList.toggle('is-at-end', remaining <= 2);
    if (moreButton) moreButton.disabled = remaining <= 2;
  }, { passive: true });

  const tick = (ts) => {
    if (!document.body.contains(shell)) {
      teardownFullPoemAutoScroll_(shell);
      return;
    }
    const currentMax = Math.max(0, shell.scrollHeight - shell.clientHeight);
    if (currentMax <= 24) {
      shell.scrollTop = 0;
      shell.classList.remove('is-overflowing');
      controls?.classList.remove('is-visible');
      teardownFullPoemAutoScroll_(shell);
      return;
    }
    if (state.pausedByUser) {
      state.lastTs = ts;
      state.rafId = requestAnimationFrame(tick);
      return;
    }
    if (ts < state.pausedUntil) {
      state.lastTs = ts;
      state.rafId = requestAnimationFrame(tick);
      return;
    }
    if (!state.lastTs) state.lastTs = ts;
    const delta = (ts - state.lastTs) / 1000;
    state.lastTs = ts;
    const nextTop = Math.min(currentMax, shell.scrollTop + (speed * delta));
    shell.scrollTop = nextTop;
    if (nextTop >= currentMax - 0.5) {
      state.rafId = 0;
      return;
    }
    state.rafId = requestAnimationFrame(tick);
  };

  state.rafId = requestAnimationFrame(tick);
  __ppPoemScrollState.set(shell, state);
}

function attachPinchZoomToImage_(imgEl) {
  if (!IS_MOBILE_UI) return;
  if (!imgEl || imgEl.__ppPinchBound) return;
  imgEl.__ppPinchBound = true;

  const dist = (t1, t2) => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const state = getGestureState_(imgEl);
  applyMediaTransform_(imgEl);

  imgEl.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 2) {
      state.mode = 'pinch';
      state.pinchStartDist = dist(e.touches[0], e.touches[1]);
      state.pinchStartScale = state.scale;
      imgEl.style.transition = 'none';
      e.preventDefault();
    } else if (e.touches && e.touches.length === 1 && state.scale > 1) {
      state.mode = 'pan';
      state.startX = e.touches[0].clientX;
      state.startY = e.touches[0].clientY;
      state.baseX = state.x;
      state.baseY = state.y;
      imgEl.style.transition = 'none';
      e.preventDefault();
    }
  }, { passive: false });

  imgEl.addEventListener('touchmove', (e) => {
    if (!e.touches) return;
    if (state.mode === 'pinch' && e.touches.length === 2) {
      const d = dist(e.touches[0], e.touches[1]);
      const ratio = d / (state.pinchStartDist || d);
      state.scale = clamp(state.pinchStartScale * ratio, 1, 3);
      applyMediaTransform_(imgEl);
      e.preventDefault();
      return;
    }
    if (state.mode === 'pan' && e.touches.length === 1 && state.scale > 1) {
      state.x = state.baseX + (e.touches[0].clientX - state.startX);
      state.y = state.baseY + (e.touches[0].clientY - state.startY);
      applyMediaTransform_(imgEl);
      e.preventDefault();
    }
  }, { passive: false });

  imgEl.addEventListener('touchend', (e) => {
    if (e.touches?.length === 1 && state.scale > 1) {
      state.mode = 'pan';
      state.startX = e.touches[0].clientX;
      state.startY = e.touches[0].clientY;
      state.baseX = state.x;
      state.baseY = state.y;
    } else if (!e.touches || e.touches.length === 0) {
      state.mode = '';
      imgEl.style.transition = 'transform 120ms ease';
      applyMediaTransform_(imgEl);
    }
  }, { passive: true });

  imgEl.addEventListener('touchcancel', () => {
    state.mode = '';
    imgEl.style.transition = 'transform 120ms ease';
    applyMediaTransform_(imgEl);
  }, { passive: true });

  imgEl.addEventListener('dblclick', () => {
    state.scale = 1;
    state.x = 0;
    state.y = 0;
    imgEl.style.transition = 'transform 120ms ease';
    applyMediaTransform_(imgEl);
  });
}


// Filters
let filterByAuthor = false;
let filterByBook   = false;
let selectedType   = '';
let selectedCatalog= '';
let selectedBookGroup = '';
let selectedContestYear = '';
let selectedMaxCharacters = '';
let selectedMaxLines = '';
let selectedLengthIncludesMetadata = false;
let selectedAuthor = '';
let selectedBook = '';
let selectedEvent = '';
let selectedQueueMode = 'ranked';
let activeWelcomeLane = false;
let selectedItemId = '';
let embedLockedItemId = '';
let embedRotationTimer = null;
const EMBED_ROTATION_MS = 45000;
let selectedItemRecord = null;
const sessionFlaggedContentIds = new Set();
let routeItemConsumed = false;
let routeItemUnavailable = false;
let lockedLane = false;
let eventReadingMode = false;
let authorPreviewMode = false;

// Ratings + heuristics state
let ratingsMap = {};                // { imageId: {score,total,rating} }
let lastVoteType = null;            // 'like'|'dislike'|'meh'|'moved me'
let sessionVotes = 0;
let sessionNegatives = 0;
let servedCounter = 0;              // increments per render

// Preload
const preloadCache  = new Map();    // src -> Promise
const PRELOAD_AHEAD = 2;

// ===== Counters =====
function updateCounters({ like=0, dislike=0, moved=0, meh=0, skip=0 }){
  const inc = (id, n) => { const el = $('#'+id); if (n && el) el.textContent = (+el.textContent + n); };
  inc('count-like', like);
  inc('count-dislike', dislike);
  inc('count-moved', moved);
  inc('count-meh', meh);
  inc('count-skip', skip);
  refreshCountsModalIfOpen();
}

function userCanFlagContent() {
  const roles = Array.isArray(currentAccount?.roles) ? currentAccount.roles : [];
  return roles.some((role) => role === 'author' || role === 'team' || role === 'admin');
}

function downloadableAuthorAssetUrl(item) {
  if (IS_EMBED_UI || !item?.author || !item?.mediaUrl) return '';
  const type = String(item.imageType || '').toUpperCase();
  if (['EXC', 'FP', 'YT', 'VV', 'VIDEO', 'HV'].includes(type) ||
      isVideoUrl(item.mediaUrl) || isYouTubeUrl(item.mediaUrl)) return '';
  try {
    const url = new URL(item.mediaUrl, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch (_) { return ''; }
}

function userCanDownloadAuthorAsset(item) {
  if (!getVisibleUser() || !downloadableAuthorAssetUrl(item)) return false;
  const roles = Array.isArray(currentAccount?.roles) ? currentAccount.roles : [];
  if (authorPreviewMode) return (currentUserIsAdmin() || roles.includes('team')) &&
    !!selectedAuthor && valuesMatch(item.author, selectedAuthor);
  if (currentUserIsAdmin() || roles.includes('team')) return true;
  return roles.includes('author') && !!ownAuthorName && valuesMatch(item.author, ownAuthorName);
}

async function downloadAuthorAsset(item) {
  const source = downloadableAuthorAssetUrl(item);
  if (!source || !userCanDownloadAuthorAsset(item)) return;
  const safeName = [item.author, item.book, item.title || item.id]
    .filter(Boolean).join(' - ').replace(/[^a-z0-9._ -]+/gi, '').trim().slice(0, 120) || 'poetry-please-image';
  const clickLink = (href, download) => {
    const link = document.createElement('a');
    link.href = href;
    if (download) link.download = download;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };
  const driveId = source.match(/^https:\/\/drive\.google\.com\/file\/d\/([^/?#]+)/i)?.[1];
  if (driveId) {
    clickLink('https://drive.google.com/uc?export=download&id=' + encodeURIComponent(driveId));
    return;
  }
  try {
    const sourceUrl = new URL(source);
    const isLibraryAsset = sourceUrl.hostname === 'firebasestorage.googleapis.com' &&
      sourceUrl.pathname.startsWith('/v0/b/poetry-please.firebasestorage.app/o/');
    let response;
    if (isLibraryAsset) {
      const token = await getIdTokenOrNull();
      if (!token || !item.id) throw new Error('Sign in to download this image');
      response = await fetch(`${CONSTANTS.API_BASE}/authorAssetDownload/${encodeURIComponent(item.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } else {
      response = await fetch(source);
    }
    if (!response.ok) throw new Error('Asset request failed');
    const blob = await response.blob();
    if (!blob.size || blob.type.startsWith('text/') || blob.type === 'application/json') {
      throw new Error('Asset response was not an image');
    }
    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
      'image/gif': 'gif', 'image/avif': 'avif' })[blob.type] ||
      source.split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'img';
    const objectUrl = URL.createObjectURL(blob);
    clickLink(objectUrl, safeName + '.' + extension);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (error) {
    console.warn('Direct asset download unavailable; opening the image instead', error);
    clickLink(source, safeName);
    flashMessage('The image opened in a new tab. Use Save image if your browser did not download it.');
  }
}

function normalizeFilterValue(value) {
  return String(value || '').trim().toLowerCase();
}

function valuesMatch(a, b) {
  return normalizeFilterValue(a) === normalizeFilterValue(b);
}

function canonicalCatalogFilterValue(value) {
  const trimmed = String(value || '').trim();
  return normalizeFilterValue(trimmed) === 'short form contest' ? 'Contest' : trimmed;
}

function readRouteState() {
  const params = new URLSearchParams(window.location.search);
  return {
    item: params.get('item') || '',
    type: params.get('type') || '',
    catalog: params.get('catalog') || '',
    bookGroup: params.get('bookGroup') || '',
    contestYear: params.get('contestYear') || '',
    author: params.get('author') || '',
    book: params.get('book') || '',
    event: params.get('event') || '',
    maxCharacters: params.get('maxChars') || '',
    maxLines: params.get('maxLines') || '',
    includeLengthMetadata: params.get('includeLengthMetadata') || '',
    locked: params.get('locked') || params.get('laneLocked') || '',
    reading: params.get('reading') || '',
    authorPreview: params.get('authorPreview') || ''
  };
}

function writeRouteState() {
  const params = new URLSearchParams(window.location.search);
  const nextState = {
    item: selectedItemId,
    type: selectedType,
    catalog: selectedCatalog,
    bookGroup: selectedBookGroup,
    contestYear: selectedContestYear,
    author: filterByAuthor ? selectedAuthor : '',
    book: filterByBook ? selectedBook : '',
    event: selectedEvent,
    maxChars: normalizeFilterValue(selectedType) === 'fp' ? selectedMaxCharacters : '',
    maxLines: normalizeFilterValue(selectedType) === 'fp' ? selectedMaxLines : '',
    includeLengthMetadata: normalizeFilterValue(selectedType) === 'fp' && selectedLengthIncludesMetadata ? '1' : '',
    locked: lockedLane ? '1' : '',
    reading: eventReadingMode ? '1' : '',
    authorPreview: authorPreviewMode ? '1' : ''
  };

  Object.entries(nextState).forEach(([key, value]) => {
    const trimmed = String(value || '').trim();
    if (trimmed) params.set(key, trimmed);
    else params.delete(key);
  });

  const nextQuery = params.toString();
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', nextUrl);
}

function syncFilterControls() {
  const typeSel = document.getElementById('type-filter');
  const catalogSel = document.getElementById('catalog-filter');
  const bookSel = document.getElementById('book-filter');
  const eventSel = document.getElementById('event-filter');
  const queueModeSel = document.getElementById('queue-mode-filter');
  ensureFullPoemLengthControls();
  const maxCharactersInput = document.getElementById('fp-max-characters');
  const maxLinesInput = document.getElementById('fp-max-lines');
  const includeMetadataInput = document.getElementById('fp-length-include-metadata');
  if (typeSel) typeSel.value = selectedType;
  if (catalogSel) catalogSel.value = selectedCatalog;
  if (bookSel) bookSel.value = filterByBook ? selectedBook : '';
  if (eventSel) eventSel.value = selectedEvent;
  const groupSel = document.getElementById('book-group-filter');
  const yearSel = document.getElementById('contest-year-filter');
  if (groupSel) groupSel.value = selectedBookGroup;
  if (yearSel) { yearSel.value = selectedContestYear; yearSel.parentElement.hidden = !selectedBookGroup; }
  if (queueModeSel) queueModeSel.value = selectedQueueMode;
  if (maxCharactersInput) maxCharactersInput.value = selectedMaxCharacters;
  if (maxLinesInput) maxLinesInput.value = selectedMaxLines;
  if (includeMetadataInput) includeMetadataInput.checked = selectedLengthIncludesMetadata;
  updateAuthorPromoControls();
  [typeSel, catalogSel, bookSel, eventSel, queueModeSel, maxCharactersInput, maxLinesInput, includeMetadataInput, groupSel, yearSel].forEach((control) => {
    if (control) control.disabled = !!lockedLane && !(control === typeSel && isAuthorPromoLane());
  });
}

function initializeRouteState() {
  const route = readRouteState();
  selectedItemId = route.item.trim();
  selectedItemRecord = null;
  routeItemConsumed = false;
  routeItemUnavailable = false;
  selectedType = route.type.trim();
  selectedCatalog = canonicalCatalogFilterValue(route.catalog);
  selectedBookGroup = route.bookGroup === 'chapbook-winners' ? route.bookGroup : '';
  selectedContestYear = selectedBookGroup && /^\d{4}$/.test(route.contestYear) ? route.contestYear : '';
  if (selectedBookGroup && !selectedType) selectedType = 'FP';
  selectedAuthor = route.author.trim();
  selectedBook = route.book.trim();
  selectedEvent = route.event.trim();
  selectedMaxCharacters = parseOptionalCount(route.maxCharacters);
  selectedMaxLines = parseOptionalCount(route.maxLines);
  selectedLengthIncludesMetadata = ['1', 'true', 'yes'].includes(String(route.includeLengthMetadata || '').trim().toLowerCase());
  lockedLane = ['1', 'true', 'yes', 'locked'].includes(String(route.locked || '').trim().toLowerCase());
  authorPreviewMode = ['1', 'true', 'yes', 'preview'].includes(String(route.authorPreview || '').trim().toLowerCase()) && !!selectedAuthor;
  if (authorPreviewMode) lockedLane = true;
  filterByAuthor = !!selectedAuthor;
  filterByBook = !!selectedBook;
  eventReadingMode = route.reading === '1' && lockedLane && !selectedItemId
    && selectedCatalog === 'Contest' && selectedType.toUpperCase() === 'QI'
    && !!selectedEvent && !selectedBook && !selectedAuthor;
}

function setBookGroupFilter(value) {
  if (lockedLane) return;
  selectedBookGroup = value === 'chapbook-winners' ? value : '';
  selectedContestYear = '';
  selectedBook = ''; filterByBook = false;
  selectedAuthor = ''; filterByAuthor = false;
  selectedCatalog = ''; selectedEvent = '';
  if (selectedBookGroup) selectedType = 'FP';
  syncFilterControls(); updateFilterControlsVisibility(); writeRouteState();
  fetchAndPopulateBooks(); ensureFilterReadyThenRebuild();
}

function setContestYearFilter(value) {
  if (lockedLane) return;
  selectedContestYear = selectedBookGroup && /^\d{4}$/.test(value) ? value : '';
  selectedBook = ''; filterByBook = false;
  syncFilterControls(); writeRouteState();
  fetchAndPopulateBooks(); ensureFilterReadyThenRebuild();
}

function ensureTeamReviewFilters(visible) {
  if (IS_MOBILE_UI || IS_EMBED_UI) return;
  let panel = document.getElementById('team-review-filters');
  const type = document.getElementById('type-filter-container');
  if (!visible) {
    if (panel) {
      panel.hidden = true;
      panel.open = false;
      if (panel.contains(type)) panel.before(type);
    }
    return;
  }
  if (!panel) {
    panel = document.createElement('details');
    panel.id = 'team-review-filters';
    panel.innerHTML = `
      <summary><span aria-hidden="true">☰</span> Review filters</summary>
      <section class="review-filter-menu" aria-label="Review filters">
        <div class="review-filter-primary">
          <label>Book group<select id="book-group-filter"><option value="">All books</option><option value="chapbook-winners">Chapbook contest winners</option></select></label>
          <label hidden>Contest year<select id="contest-year-filter"><option value="">All contest years</option></select></label>
        </div>
        <details class="review-filter-more"><summary>More filters</summary><div class="review-filter-advanced"></div></details>
        <div class="review-lane-actions"><a href="/app?bookGroup=chapbook-winners&amp;type=FP">Review winning chapbooks</a><button type="button" id="copy-review-lane">Copy review link</button><span id="copy-review-status" role="status"></span></div>
      </section>`;
    type.before(panel);
    const style = document.createElement('style');
    style.textContent = `
      #team-review-filters { position:relative; width:max-content; max-width:calc(100% - 24px); margin:4px auto; z-index:10; font:14px/1.4 system-ui; }
      #team-review-filters[hidden], #team-review-filters [hidden] { display:none; }
      #team-review-filters > summary { display:flex; align-items:center; gap:8px; min-height:40px; padding:0 12px; border:1px solid #dad0c1; border-radius:8px; background:#fffdf8; }
      #team-review-filters > summary::-webkit-details-marker { display:none; }
      #team-review-filters summary { cursor:pointer; font-weight:600; }
      #team-review-filters .review-filter-menu {
        box-sizing:border-box; position:absolute; top:calc(100% + 6px); left:50%; transform:translateX(-50%);
        width:min(480px, calc(100vw - 24px)); max-height:60vh; overflow:auto;
        padding:14px; border:1px solid #dad0c1; border-radius:12px;
        background:#fffdf8; box-shadow:0 8px 24px #21180d26;
      }
      #team-review-filters .review-filter-primary, #team-review-filters .review-filter-advanced { display:flex; flex-wrap:wrap; align-items:end; gap:10px; }
      #team-review-filters label { display:flex; flex-direction:column; gap:4px; }
      #team-review-filters select { box-sizing:border-box; width:100%; min-height:40px; padding:6px; border:1px solid #bfb5a6; border-radius:7px; background:white; font:inherit; }
      #team-review-filters .review-filter-primary > div, #team-review-filters .review-filter-primary > label { flex:1 1 180px; min-width:0; margin:0; }
      #team-review-filters .review-filter-more > summary { padding:10px 0; }
      #team-review-filters .review-lane-actions { display:flex; flex-wrap:wrap; align-items:center; gap:10px; }
      #team-review-filters button { min-height:36px; }
    `;
    panel.append(style);
    document.addEventListener('pointerdown', event => {
      if (panel.open && !panel.contains(event.target)) panel.open = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !panel.open) return;
      panel.open = false;
      panel.firstElementChild.focus();
    });
    document.getElementById('book-group-filter').onchange = e => setBookGroupFilter(e.target.value);
    document.getElementById('contest-year-filter').onchange = e => setContestYearFilter(e.target.value);
    document.getElementById('copy-review-lane').onclick = async () => {
      writeRouteState(); const current = new URL(location.href); const url = new URL('/app', location.origin);
      for (const name of ['bookGroup', 'contestYear', 'type', 'book', 'author', 'catalog', 'event', 'maxChars', 'maxLines', 'includeLengthMetadata']) {
        if (current.searchParams.has(name)) url.searchParams.set(name, current.searchParams.get(name));
      }
      try { await navigator.clipboard.writeText(url.href); document.getElementById('copy-review-status').textContent = 'Link copied'; }
      catch { document.getElementById('copy-review-status').textContent = 'Copy the address from your browser.'; }
    };
    getJSONWrapped('bookReviewGroups').then(groups => {
      const select = document.getElementById('contest-year-filter');
      for (const year of groups.find(group => group.id === 'chapbook-winners')?.years || []) {
        const option = document.createElement('option'); option.value = String(year); option.textContent = String(year); select.append(option);
      }
      select.value = selectedContestYear;
    }).catch(error => console.warn('Book review groups unavailable', error));
  }
  panel.hidden = false;
  const primary = panel.querySelector('.review-filter-primary');
  const group = document.getElementById('book-group-filter'); const year = document.getElementById('contest-year-filter');
  primary.prepend(type); primary.append(document.getElementById('book-filter-container'), year.parentElement);
  const typeLabel = type.querySelector('label'); if (typeLabel) typeLabel.textContent = 'Content';
  const bookLabel = document.querySelector('label[for="book-filter"]'); if (bookLabel) bookLabel.textContent = 'Book';
  const advanced = panel.querySelector('.review-filter-advanced');
  for (const id of ['catalog-filter-container', 'event-filter-container', 'queue-mode-container', 'fp-length-filter-container']) {
    const element = document.getElementById(id); if (element) advanced.append(element);
  }
  group.value = selectedBookGroup; year.value = selectedContestYear; year.parentElement.hidden = !selectedBookGroup;
  group.disabled = year.disabled = lockedLane;
}

function setTypeFilter(value) {
  if (lockedLane && !isAuthorPromoLane()) {
    syncFilterControls();
    flashMessage('Finish this set first, then choose new settings.');
    return;
  }
  selectedType = isAuthorPromoLane()
    ? (isPromoType(String(value || '').trim()) ? String(value).trim() : 'PROMO')
    : String(value || '').trim();
  syncFilterControls();
  updateFilterControlsVisibility();
  writeRouteState();
  ensureFilterReadyThenRebuild();
}

function setFullPoemLengthFilter(kind, value) {
  if (lockedLane) {
    syncFilterControls();
    flashMessage('Finish this set first, then choose new settings.');
    return;
  }
  if (kind === 'characters') selectedMaxCharacters = parseOptionalCount(value);
  if (kind === 'lines') selectedMaxLines = parseOptionalCount(value);
  if (kind === 'metadata') selectedLengthIncludesMetadata = value === true;
  syncFilterControls();
  writeRouteState();
  ensureFilterReadyThenRebuild();
}

function setCatalogFilter(value) {
  if (lockedLane) {
    syncFilterControls();
    flashMessage('Finish this set first, then choose new settings.');
    return;
  }
  selectedCatalog = canonicalCatalogFilterValue(value);
  syncFilterControls();
  fetchAndPopulateBooks().finally(() => {
    writeRouteState();
    ensureFilterReadyThenRebuild();
  });
}

function setAuthorFilter(active, author = currentItem?.author || selectedAuthor) {
  if (lockedLane) {
    syncFilterControls();
    flashMessage('Finish this set first, then choose new settings.');
    return;
  }
  const nextAuthor = String(author || '').trim();
  filterByAuthor = !!active && !!nextAuthor;
  selectedAuthor = filterByAuthor ? nextAuthor : '';
  writeRouteState();
  ensureFilterReadyThenRebuild();
}

function setBookFilter(active, book = currentItem?.book || selectedBook) {
  if (lockedLane) {
    syncFilterControls();
    flashMessage('Finish this set first, then choose new settings.');
    return;
  }
  const nextBook = String(book || '').trim();
  filterByBook = !!active && !!nextBook;
  selectedBook = filterByBook ? nextBook : '';
  syncFilterControls();
  writeRouteState();
  ensureFilterReadyThenRebuild();
}

function setBookDropdownFilter(value) {
  setBookFilter(!!String(value || '').trim(), value);
}

function setEventFilter(value) {
  if (lockedLane) {
    syncFilterControls();
    flashMessage('Finish this set first, then choose new settings.');
    return;
  }
  selectedEvent = String(value || '').trim();
  syncFilterControls();
  writeRouteState();
  ensureFilterReadyThenRebuild();
}

function exitLockedLane() {
  eventReadingMode = false;
  lockedLane = false;
  authorPreviewMode = false;
  selectedItemId = '';
  selectedItemRecord = null;
  routeItemUnavailable = false;
  selectedType = '';
  selectedCatalog = '';
  selectedAuthor = '';
  selectedBook = '';
  selectedEvent = ''; selectedBookGroup = ''; selectedContestYear = '';
  document.getElementById('event-reading-context')?.remove();
  filterByAuthor = false;
  filterByBook = false;
  syncFilterControls();
  writeRouteState();
  // The previous batch was fetched with the old locked filter. Refetch the
  // general feed instead of rebuilding from that filtered batch.
  lastData = null;
  resetFeedForIdentityChange();
  window.dispatchEvent(new CustomEvent('pp:state', { detail: { item: null } }));
  LoaderController.showInline();
  ppAutoloadFirstItem();
}

function setQueueMode(value) {
  if (lockedLane) {
    syncFilterControls();
    flashMessage('Finish this set first, then choose new settings.');
    return;
  }
  selectedQueueMode = String(value || 'ranked').trim() || 'ranked';
  syncFilterControls();
  rebuildQueueAfterFilter();
}

initializeRouteState();
ensureFullPoemLengthControls();
syncFilterControls();
updateFilterControlsVisibility();

// ---- Shim for mobile.html to call desktop logic & expose state ----
(function exposePP(){
  const state = { likes:0, dislikes:0, skips:0 };

  // Keep a reference to original updateCounters and augment it
  const __updateCounters = updateCounters;
  updateCounters = function(patch){
    __updateCounters(patch || {});
    state.likes    += (patch?.like||0);
    state.dislikes += (patch?.dislike||0);
    state.skips    += (patch?.skip||0);
    dispatchEvent(new CustomEvent('pp:state'));
  };

  window.PP = {
    vote: (kind) => onVoteAny(kind),
    skip: () => onSkip(),
    goBack: () => onGoBack(),
    openBook: () => ppOpenBook(currentItem),
    getState: () => ({
      user: firebase.auth().currentUser || null,
      item: currentItem,
      likes: state.likes, dislikes: state.dislikes, skips: state.skips,
      filters: {
        type: selectedType,
        catalog: selectedCatalog,
        authorOnly: filterByAuthor,
        bookOnly: filterByBook,
        author: selectedAuthor,
        book: selectedBook,
        item: selectedItemId
      }
    }),
    setFilterAuthor: (active) => setAuthorFilter(active, currentItem?.author || selectedAuthor),
    setFilterBook: (active) => setBookFilter(active, currentItem?.book || selectedBook),
    canFlagCurrentContent: () => userCanFlagContent(),
    flagCurrentContent: () => flagCurrentContent(),
    getCurrentItem: () => currentItem,
    getCounters: () => ({ likes: state.likes, dislikes: state.dislikes, skips: state.skips })
  };
})();

// ---- Info sheet wiring (non-breaking) ----
(function () {
  const $ = (id) => document.getElementById(id);

  const sheet    = $('pp-info');
  const bookEl   = $('info-book');
  const titleEl  = $('info-title');
  const authorEl = $('info-author');
  const cntEl    = $('info-counters');
  const cbAuthor = $('info-filter-author');
  const cbBook   = $('info-filter-book');
  const flagBtn  = $('info-flag-content');

  function getCurrentItem() {
  if (window.PP?.getCurrentItem) return window.PP.getCurrentItem();
  const s = window.PP?.getState?.();
  if (s && s.item) return s.item;
  return window.PP?.state?.currentItem || window.currentItem || null;
}


  function getCounters() {
  if (window.PP?.getCounters) return window.PP.getCounters();
  const s = window.PP?.getState?.();
  if (s && ('likes' in s || 'dislikes' in s || 'skips' in s)) {
    return { likes: s.likes || 0, dislikes: s.dislikes || 0, skips: s.skips || 0 };
  }
  return window.PP?.state?.counters || null;
}


  function getFilters() {
    // Expecting booleans like { authorOnly, bookOnly } from your state
    return window.PP?.state?.filters || {};
  }

  function setAuthorOnly(v) {
    if (window.PP?.setFilterAuthor) return window.PP.setFilterAuthor(v);
    if (window.PP?.setFilters) return window.PP.setFilters({ authorOnly: !!v });
    // no-op fallback
  }

  function setBookOnly(v) {
    if (window.PP?.setFilterBook) return window.PP.setFilterBook(v);
    if (window.PP?.setFilters) return window.PP.setFilters({ bookOnly: !!v });
    // no-op fallback
  }

  function populate() {
    const sheet    = document.getElementById('pp-info');
    const bookEl   = document.getElementById('info-book');
    const titleEl  = document.getElementById('info-title');
    const authorEl = document.getElementById('info-author');
    const cntEl    = document.getElementById('info-counters');
    const cbAuthor = document.getElementById('info-filter-author');
    const cbBook   = document.getElementById('info-filter-book');
    const flagBtn  = document.getElementById('info-flag-content');

    // ✅ Desktop: no info sheet → do nothing
    if (!sheet) return;

    const item = getCurrentItem();
    if (!item) return;

    if (bookEl)   bookEl.textContent   = item.book  || item.bookTitle  || '—';
    if (titleEl)  titleEl.textContent  = item.title || item.poemTitle  || '—';
    if (authorEl) authorEl.textContent = item.author || item.writer    || '—';

    const f = getFilters();
    if (cbAuthor) cbAuthor.checked = !!(f.authorOnly || f.sameAuthor || f.author);
    if (cbBook)   cbBook.checked   = !!(f.bookOnly   || f.sameBook   || f.book);

    const c = getCounters();
    if (cntEl) {
      if (c && typeof c.likes !== 'undefined') {
        cntEl.textContent = `Likes: ${c.likes} · Dislikes: ${c.dislikes} · Skips: ${c.skips}`;
      } else {
        const badge = document.querySelector('.badge');
        cntEl.textContent = badge ? badge.textContent : '—';
      }
    }

    if (flagBtn) {
      const canFlag = !!item && userCanFlagContent();
      flagBtn.hidden = !canFlag;
      flagBtn.disabled = !canFlag;
    }
    renderRelatedItemLinks(item);
  }


  // Public toggle
  window.PP = window.PP || {};
  window.PP.toggleInfo = function (open) {
    if (!sheet) return;
    const next = (typeof open === 'boolean') ? open : sheet.getAttribute('data-open') !== 'true';
    if (next) populate();
    sheet.setAttribute('data-open', next ? 'true' : 'false');
    sheet.setAttribute('aria-hidden', next ? 'false' : 'true');
  };

  // Sync checkbox changes
  if (cbAuthor) cbAuthor.addEventListener('change', (e) => setAuthorOnly(!!e.target.checked));
  if (cbBook)   cbBook.addEventListener('change',   (e) => setBookOnly(!!e.target.checked));
  if (flagBtn)  flagBtn.addEventListener('click',   () => flagCurrentContent());
  

  // Keep content fresh when item changes (if you already dispatch something like this)
  window.addEventListener('pp:item-changed', populate);
  document.addEventListener('DOMContentLoaded', populate);
  window.addEventListener('pp:state', populate);

})();


// How the book line reads. "related": a performance piece that is not in this book,
// which is another of the author's books. "none": no book line. Keep in step with
// bookLine() in scroll-feed-core.js.
function bookRelationOf(item) {
  const relation = String(item?.bookRelation || '').toLowerCase();
  return relation === 'related' || relation === 'none' ? relation : '';
}
function bookLabel(item, promptPoemSet = false) {
  if (bookRelationOf(item) === 'related') return `More from this poet: ${item.book || ''}`;
  return `${promptPoemSet ? 'From the book' : 'From their book'}: ${item.book || ''}`;
}

// ===== Mapping (matches your GAS) =====
function mapGraphic(g){
  if (Array.isArray(g)) {
    return {
      id: g[3] || null,
      mediaUrl: g[4] || null,
      bookUrl: g[5] || null,
      releaseCatalog: g[6] || '',
      imageType: g[7] || '',
      excerpt: g[8] || '',
      youtubeId: g[9] || '',
      uploadTime: g[10] || '',
      socialViews: Number(g[11] || 0) || 0,
      socialLikes: Number(g[12] || 0) || 0,
      socialComments: Number(g[13] || 0) || 0,
      socialDislikes: Number(g[14] || 0) || 0,
      sourceEvent: g[15] || '',
      sourceEventLabel: g[16] || '',
      assetSet: g[17] || null,
      bookReviewAttributes: g[18] || null,
      displayPreviewUrl: g[19] || null,
      bookRelation: g[20] || '',
      author: g[0] || '',
      title: g[1] || '',
      book: g[2] || '',
      raw: g
    };
  }
  return {
    id: g?.imageId ?? g?.contentId ?? g?.id ?? g?.uid ?? null,
    mediaUrl: g?.imageType === 'YT'
      ? (g?.youtubeUrl ?? g?.url ?? g?.imageUrl ?? null)
      : (g?.imageUrl ?? g?.videoUrl ?? g?.driveLink ?? g?.url ?? null),
    bookUrl: g?.bookUrl ?? g?.bookLink ?? g?.link ?? '',
    releaseCatalog: g?.releaseCatalog ?? '',
    sourceEvent: g?.sourceEvent ?? '',
    sourceEventLabel: g?.sourceEventLabel ?? '',
    assetSet: g?.assetSet || null,
    bookReviewAttributes: g?.bookReviewAttributes || null,
    displayPreviewUrl: g?.displayPreviewUrl || null,
    bookRelation: g?.bookRelation || '',
    imageType: g?.imageType ?? '',
    excerpt: g?.excerpt ?? '',
    author: g?.author ?? '',
    title: g?.title ?? g?.poem ?? '',
    book: g?.book ?? '',
    youtubeId: g?.youtubeId ?? '',
    uploadTime: g?.uploadTime ?? '',
    socialViews: Number(g?.socialViews || 0) || 0,
    socialLikes: Number(g?.socialLikes || 0) || 0,
    socialComments: Number(g?.socialComments || 0) || 0,
    socialDislikes: Number(g?.socialDislikes || 0) || 0,
    socialSyncSource: g?.socialSyncSource ?? '',
    socialLastSyncedAt: g?.socialLastSyncedAt ?? null,
    raw: g
  };
}

const CONTENT_TYPE_LABELS = {
  VIDEO: 'All Video',
  GP: 'Graphics',
  EXC: 'Excerpts',
  FP: 'Full Poems',
  FPI: 'Full Poem Images',
  VV: 'Video',
  YT: 'YouTube',
  BC: 'Book Covers',
};

function formatContentTypeLabel(value) {
  const code = String(value || '').trim();
  return CONTENT_TYPE_LABELS[code] || code || 'Unknown';
}
function isAggregateVideoType(value = '') {
  const normalized = normalizeFilterValue(value);
  return normalized === 'video' || normalized === 'videos' || normalized === 'allvideo' || normalized === 'all-video';
}
function matchesSelectedType(item, typeValue) {
  const normalized = normalizeFilterValue(typeValue);
  if (!normalized || (selectedBookGroup === 'chapbook-winners' && normalized === 'all')) return true;
  const itemType = normalizeFilterValue(item?.imageType);
  if (normalized === 'promo') return PROMO_TYPES.some((type) => normalizeFilterValue(type) === itemType);
  if (isAggregateVideoType(normalized)) {
    return itemType === 'vv' || itemType === 'yt';
  }
  return itemType === normalized;
}

// ===== Utilities =====
function isVideoUrl(url='') {
  const ext = url.split('?')[0].split('#')[0].split('.').pop().toLowerCase();
  return ['mov','mp4','webm','ogg'].includes(ext);
}
function isYouTubeUrl(url='') {
  const raw = String(url || '').trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return /(^|\.)youtu\.be$/i.test(parsed.hostname) || /(^|\.)youtube\.com$/i.test(parsed.hostname);
  } catch (_err) {
    return false;
  }
}
function extractYouTubeId(url='') {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const parsed = new URL(raw);
    if (/(^|\.)youtu\.be$/i.test(parsed.hostname)) {
      return String(parsed.pathname || '').replace(/^\/+/, '').split('/')[0] || '';
    }
    if (/(^|\.)youtube\.com$/i.test(parsed.hostname)) {
      const watchId = parsed.searchParams.get('v');
      if (watchId) return watchId;
      const parts = String(parsed.pathname || '').split('/').filter(Boolean);
      const marker = parts.findIndex((part) => ['embed', 'shorts', 'live'].includes(part));
      if (marker >= 0 && parts[marker + 1]) return parts[marker + 1];
    }
  } catch (_err) {}
  return '';
}
function youtubeEmbedUrl(url='') {
  const id = extractYouTubeId(url);
  return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0` : '';
}
function extractGoogleDriveFileId(url='') {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const directMatch = raw.match(/\/file\/d\/([A-Za-z0-9_-]+)/i);
  if (directMatch?.[1]) return directMatch[1];
  try {
    const parsed = new URL(raw);
    if (!/(^|\.)drive\.google\.com$/i.test(parsed.hostname)) return '';
    const idParam = parsed.searchParams.get('id');
    if (idParam) return idParam;
    const parts = String(parsed.pathname || '').split('/').filter(Boolean);
    const fileIndex = parts.findIndex((part) => part === 'd');
    if (fileIndex >= 0 && parts[fileIndex + 1]) return parts[fileIndex + 1];
  } catch (_err) {}
  return '';
}
function isGoogleDriveFileUrl(url='') {
  return !!extractGoogleDriveFileId(url);
}
function googleDrivePreviewUrl(url='') {
  const id = extractGoogleDriveFileId(url);
  return id ? `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview` : '';
}
function isPortraitVideoItem(item) {
  const misc = String(item?.raw?.misc || '');
  const fileName = String(item?.raw?.updatedFileName || item?.raw?.fileName || '');
  const title = String(item?.title || '');
  const catalog = String(item?.releaseCatalog || '');
  return (
    /\bformat=vertical\b/i.test(misc) ||
    /\bvertical\b/i.test(fileName) ||
    /\bvertical\b/i.test(title) ||
    /vertical workshop excerpts/i.test(catalog) ||
    /^workshop clips$/i.test(String(item?.sourceEvent || ''))
  );
}
function isWorkshopItem(item) {
  const catalog = String(item?.releaseCatalog || '');
  const misc = String(item?.raw?.misc || '');
  const title = String(item?.title || '');
  return (
    /vertical workshop excerpts/i.test(catalog) ||
    /^workshop clips$/i.test(String(item?.sourceEvent || '')) ||
    /workshop/i.test(misc) ||
    /button up: poetry 101/i.test(title)
  );
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function ratingOf(g) {
  const r = ratingsMap[g?.id]?.rating;
  return (typeof r === 'number') ? r : 1; // default 1 (neutral-positive)
}
function isLowRated(g)  { return ratingOf(g) < 1; }
function isHighRated(g) { return ratingOf(g) >= 1; }
function ratingMetaOf(g) {
  return ratingsMap[g?.id] || { score: 0, total: 0, rating: 1, likes: 0, dislikes: 0, meh: 0, movedMe: 0 };
}

function computeExternalSignalScore(g) {
  const views = Number(g?.socialViews || g?.raw?.socialViews || 0) || 0;
  const likes = Number(g?.socialLikes || g?.raw?.socialLikes || 0) || 0;
  const comments = Number(g?.socialComments || g?.raw?.socialComments || 0) || 0;
  const dislikes = Number(g?.socialDislikes || g?.raw?.socialDislikes || 0) || 0;
  const engagementRate = (likes + (comments * 2) - (dislikes * 0.5)) / Math.max(views, 1);
  const reachScore = Math.log10(Math.max(views, 1));
  return {
    views,
    likes,
    comments,
    dislikes,
    engagementRate,
    reachScore,
    externalSignalScore: (engagementRate * 1000) + reachScore,
  };
}

function getFeedSignals(g) {
  const meta = ratingMetaOf(g);
  const likes = Number(meta.likes || 0);
  const dislikes = Number(meta.dislikes || 0);
  const meh = Number(meta.meh || 0);
  const movedMe = Number(meta.movedMe || 0);
  const totalVotes = Number(meta.total || (likes + dislikes + meh + movedMe) || 0);
  const rawScore = likes + (movedMe * 2) - dislikes;
  const scorePerVote = totalVotes ? rawScore / totalVotes : 0;
  const movedMeRate = totalVotes ? movedMe / totalVotes : 0;
  const mehRate = totalVotes ? meh / totalVotes : 0;
  const dislikeRate = totalVotes ? dislikes / totalVotes : 0;
  const confidence = Math.min(1, totalVotes / 10);
  const needsConfirmation = totalVotes === 1 && movedMe === 1;
  const feedScore = (
    (scorePerVote * 0.9) +
    (movedMeRate * 1.2) -
    (mehRate * 0.3) -
    (dislikeRate * 0.85)
  ) * (0.35 + (0.65 * confidence));
  const externalSignals = computeExternalSignalScore(g);
  const lowVoteYouTube = String(g?.imageType || '').toUpperCase() === 'YT' && totalVotes < 3;
  const externalBoost = lowVoteYouTube
    ? Math.max(0, Math.min(0.35, Math.sqrt(Math.max(0, externalSignals.externalSignalScore)) * 0.03))
    : 0;

  let bucket = 'standard';
  if (needsConfirmation) bucket = 'confirmation';
  else if (totalVotes >= 2 && (feedScore >= 0.65 || movedMeRate >= 0.22)) bucket = 'boosted';
  else if (totalVotes >= 3 && (feedScore <= 0.15 || mehRate >= 0.45 || dislikeRate >= 0.28)) bucket = 'muted';

  return {
    likes,
    dislikes,
    meh,
    movedMe,
    totalVotes,
    rawScore,
    scorePerVote,
    movedMeRate,
    mehRate,
    dislikeRate,
    confidence,
    needsConfirmation,
    feedScore,
    externalSignalScore: externalSignals.externalSignalScore,
    externalBoost,
    socialViews: externalSignals.views,
    socialLikes: externalSignals.likes,
    socialComments: externalSignals.comments,
    socialDislikes: externalSignals.dislikes,
    engagementRate: externalSignals.engagementRate,
    bucket,
  };
}
function refreshItemFeedSignals(item) {
  if (!item) return null;
  const previousSignals = item.__feedSignals || {};
  const nextSignals = getFeedSignals(item);
  item.__feedSignals = {
    ...nextSignals,
    interleaveSlot: previousSignals.interleaveSlot,
    interleaveCycle: previousSignals.interleaveCycle,
    position: previousSignals.position,
    interleaveNote: previousSignals.interleaveNote,
  };
  return item.__feedSignals;
}
function isMutedCandidate(g) { return getFeedSignals(g).bucket === 'muted'; }
function isBoostedCandidate(g) { return getFeedSignals(g).bucket === 'boosted'; }
function isConfirmationCandidate(g) { return getFeedSignals(g).bucket === 'confirmation'; }
function communityAffinityOf(g) {
  const signals = getFeedSignals(g);
  return signals.feedScore + signals.externalBoost;
}
function orderByCommunityPreference(list, options = {}) {
  const includeMuted = options.includeMuted !== false;
  const confirmation = [];
  const boosted = [];
  const standard = [];
  const muted = [];

  list.forEach((item) => {
    item.__feedSignals = getFeedSignals(item);
    if (item.__feedSignals.bucket === 'confirmation') confirmation.push(item);
    else if (item.__feedSignals.bucket === 'muted') muted.push(item);
    else if (item.__feedSignals.bucket === 'boosted') boosted.push(item);
    else standard.push(item);
  });

  const sortWithin = (items) => items
    .map((item) => ({
      item,
      score: communityAffinityOf(item)
        + (options.preferVisual && ['QI', 'INT'].includes(String(item.imageType || '').toUpperCase()) ? 0.8 : 0)
        + ((Math.random() - 0.5) * 0.22),
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);

  const confirmationQ = sortWithin(confirmation);
  const boostedQ = sortWithin(boosted);
  const standardQ = sortWithin(standard);
  const mutedQ = includeMuted ? sortWithin(muted) : [];
  const ordered = [];
  let cycle = 0;
  let position = 0;
  const pushWithPlacement = (item, slotType) => {
    if (!item) return;
    item.__feedSignals = item.__feedSignals || getFeedSignals(item);
    item.__feedSignals.interleaveSlot = slotType;
    item.__feedSignals.interleaveCycle = cycle + 1;
    item.__feedSignals.position = position + 1;
    item.__feedSignals.interleaveNote =
      slotType === 'confirmation-review' ? 'Confirmation slot for a single moved-me vote that needs another review.' :
      slotType === 'boosted-primary' ? 'Primary boost slot.' :
      slotType === 'boosted-secondary' ? 'Secondary boost slot in alternating cycles.' :
      slotType === 'standard-primary' ? 'Core discovery slot.' :
      slotType === 'standard-secondary' ? 'Secondary standard slot.' :
      slotType === 'muted-exploration' ? 'Exploration slot for muted content.' :
      'Default placement.';
    ordered.push(item);
    position += 1;
  };

  while (confirmationQ.length || boostedQ.length || standardQ.length || mutedQ.length) {
    if (boostedQ.length) pushWithPlacement(boostedQ.shift(), 'boosted-primary');
    if (confirmationQ.length) pushWithPlacement(confirmationQ.shift(), 'confirmation-review');
    if (standardQ.length) pushWithPlacement(standardQ.shift(), 'standard-primary');
    if (boostedQ.length && cycle % 2 === 0) pushWithPlacement(boostedQ.shift(), 'boosted-secondary');
    if (standardQ.length) pushWithPlacement(standardQ.shift(), 'standard-secondary');
    if (mutedQ.length && cycle % 4 === 3) pushWithPlacement(mutedQ.shift(), 'muted-exploration');
    cycle += 1;
  }

  return ordered;
}

// ===== Data fetch wrappers =====
async function fetchLatestBatch() {
  const user = await waitForAuthReadyForFeed();
  if (user && !user.isAnonymous) return fetchBootstrapWrapped();

  const anonId = await getOrCreateAnonId();
  const welcome = safeLocalStorageGet('pp_welcome_calibrated') !== '1';
  return fetchBootstrapAnonWrapped(anonId, welcome);
}

function hasActiveFeedFilters() {
  return !!(selectedBookGroup || selectedType || selectedCatalog || selectedEvent || (filterByAuthor && selectedAuthor) || (filterByBook && selectedBook) || (normalizeFilterValue(selectedType) === 'fp' && (selectedMaxCharacters || selectedMaxLines)));
}

function getActiveFilterPayload(extra = {}) {
  return {
    type: selectedType || '',
    catalog: selectedCatalog || '',
    author: filterByAuthor ? selectedAuthor : '',
    book: filterByBook ? selectedBook : '',
    event: selectedEvent,
    bookGroup: selectedBookGroup,
    contestYear: selectedContestYear,
    ...(eventReadingMode ? { eventReading: true } : {}),
    // Staff author preview: the server ignores the staff member's own votes so the
    // preview shows the author's whole queue (the server checks the staff role).
    ...(authorPreviewMode && filterByAuthor && selectedAuthor ? { authorPreview: '1' } : {}),
    maxCharacters: normalizeFilterValue(selectedType) === 'fp' ? selectedMaxCharacters : '',
    maxLines: normalizeFilterValue(selectedType) === 'fp' ? selectedMaxLines : '',
    includeLengthMetadata: normalizeFilterValue(selectedType) === 'fp' && selectedLengthIncludesMetadata,
    ...extra,
  };
}

function waitForAuthReadyForFeed() {
  if (window.__pp_authResolved) return Promise.resolve(firebase.auth().currentUser || null);
  return new Promise((resolve) => {
    let done = false;
    let timer = null;
    let unsubscribe = () => {};
    const finish = (user) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      unsubscribe();
      resolve(user || firebase.auth().currentUser || null);
    };
    unsubscribe = firebase.auth().onAuthStateChanged((user) => {
      window.__pp_authResolved = true;
      finish(user);
    });
    timer = window.setTimeout(() => finish(firebase.auth().currentUser || null), 2500);
  });
}

async function fetchFilteredFeedData() {
  const user = await waitForAuthReadyForFeed();
  if (user && !user.isAnonymous) return fetchFilteredWrapped(getActiveFilterPayload());

  const anonId = await getOrCreateAnonId();
  return fetchFilteredWrapped(getActiveFilterPayload({ anonId }));
}

async function fetchFullFeedData() {
  const user = await waitForAuthReadyForFeed();
  if (user && !user.isAnonymous) return fetchFullDataWrapped();

  const anonId = await getOrCreateAnonId();
  return fetchFullDataAnonWrapped(anonId);
}

async function fetchBestBatchForCurrentView() {
  if (IS_EMBED_UI && filterByBook && selectedBook && !selectedItemId) {
    const anonId = await getOrCreateAnonId();
    return fetchEmbedBookWrapped(getActiveFilterPayload({ anonId }));
  }
  return hasActiveFeedFilters() ? fetchFilteredFeedData() : fetchLatestBatch();
}

async function ensureFilterReadyThenRebuild() {
  if (selectedItemId && !selectedItemRecord) {
    try {
      const result = await fetchContentByIdWrapped(selectedItemId);
      if (result?.item) selectedItemRecord = mapGraphic(result.item);
    } catch (err) {
      console.warn('Selected item fetch for filters failed', err);
    }
  }
  if (hasActiveFeedFilters()) {
    try {
      const data = await fetchFilteredFeedData();
      if (data && Array.isArray(data.newGraphics)) {
        initQueueFromData(data);
        return;
      }
    } catch (err) {
      console.warn('Filtered feed fetch failed', err);
    }
  }
  rebuildQueueAfterFilter();
}

// Classic mobile tops its queue up with the full feed, a download of about
// 4 MB. It used to start right after the first card; it now starts when the
// reader is close to the end of the cards already loaded. The welcome lane
// keeps its own short set until calibration finishes, as it does on Desktop.
const MOBILE_HYDRATE_WHEN_REMAINING = 8;
function hydrateWhenQueueRunsLow() {
  if (!IS_MOBILE_UI || IS_EMBED_UI) return;
  if (activeWelcomeLane || eventReadingMode || hasActiveFeedFilters()) return;
  if (!Array.isArray(queue) || queue.length > MOBILE_HYDRATE_WHEN_REMAINING) return;
  hydrateFullFeedInBackground();
}

async function hydrateFullFeedInBackground() {
  if (IS_EMBED_UI) return;
  if (fullFeedHydrationStarted || fullFeedHydrationDone) return;
  fullFeedHydrationStarted = true;

  const run = async () => {
    try {
      const data = await fetchFullFeedData();
      if (!data || !Array.isArray(data.newGraphics)) return;
      if (hasActiveFeedFilters()) {
        fullFeedHydrationDone = true;
        return;
      }
      const currentId = getPreferredCurrentItemId();
      lastData = data;
      if (currentId && !hasActiveFeedFilters()) {
        const hydratedQueue = buildFilteredList(data);
        const currentPos = hydratedQueue.findIndex((g) => valuesMatch(g.id, currentId));
        if (currentPos >= 0) hydratedQueue.splice(currentPos, 1);
        queue = [currentItem || queue[idx], ...hydratedQueue].filter(Boolean);
        idx = 0;
        fullFeedHydrationDone = true;
        return;
      }
      if (currentId) {
        rebuildQueueAfterFilter();
      } else {
        initQueueFromData(data);
      }
      fullFeedHydrationDone = true;
    } catch (err) {
      console.warn('Full feed hydration failed', err);
      fullFeedHydrationStarted = false;
    }
  };

  if ('requestIdleCallback' in window) {
    requestIdleCallback(() => { run(); }, { timeout: 2500 });
  } else {
    setTimeout(run, 2000);
  }
}

// ===== Filters: population =====
function buildBookFilterOptions(books = []) {
  return Array.from(new Map((books || [])
    .map((book) => String(book || '').trim())
    .filter(Boolean)
    .map((book) => [normalizeFilterValue(book), book])).values())
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

async function populateBooksSelect(books) {
  const sel = $('#book-filter');
  if (!sel) return;
  const filteredBooks = buildBookFilterOptions(books);
  const selectedBookKey = normalizeFilterValue(selectedBook);
  sel.querySelectorAll('option:not(:first-child)').forEach(o => o.remove());
  filteredBooks.forEach(b => {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = b;
    sel.appendChild(opt);
  });
  if (filterByBook && selectedBookKey && !filteredBooks.some((book) => normalizeFilterValue(book) === selectedBookKey)) {
    selectedBook = '';
    filterByBook = false;
    writeRouteState();
  }
  syncFilterControls();
}

async function populateTypesSelect(types) {
  const sel = $('#type-filter');
  if (!sel) return;
  sel.querySelectorAll('option:not(:first-child)').forEach(o=>o.remove());
  const aggregate = document.createElement('option');
  aggregate.value = 'VIDEO';
  aggregate.textContent = formatContentTypeLabel('VIDEO');
  sel.appendChild(aggregate);
  (types || []).forEach(t => {
    if (!t) return;
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = formatContentTypeLabel(t);
    sel.appendChild(opt);
  });
  syncFilterControls();
  updateAuthorPromoControls();
}

async function populateCatalogsSelect(cats) {
  const sel = $('#catalog-filter');
  if (!sel) return;
  sel.querySelectorAll('option:not(:first-child)').forEach(o=>o.remove());
  const normalized = Array.from(new Map((cats || [])
    .map(canonicalCatalogFilterValue)
    .filter(Boolean)
    .map((catalog) => [normalizeFilterValue(catalog), catalog])).values())
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  normalized.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    sel.appendChild(opt);
  });
  syncFilterControls();
}

async function populateEventsSelect(events) {
  const sel = $('#event-filter');
  if (!sel) return;
  sel.querySelectorAll('option:not(:first-child)').forEach((option) => option.remove());
  Array.from(new Set((events || []).map((event) => String(event || '').trim()).filter(Boolean)))
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
    .forEach((event) => {
      const option = document.createElement('option');
      option.value = event;
      option.textContent = event;
      sel.appendChild(option);
    });
  syncFilterControls();
}

async function fetchAndPopulateBooks() {
  try {
    const catalog = canonicalCatalogFilterValue(selectedCatalog);
    const params = new URLSearchParams();
    if (catalog) params.set('catalog', catalog);
    if (selectedBookGroup) params.set('bookGroup', selectedBookGroup);
    if (selectedContestYear) params.set('contestYear', selectedContestYear);
    const path = 'books' + (params.size ? '?' + params : '');
    const books = await getJSONWrapped(path).catch(() => []);
    await populateBooksSelect(books);
  } catch(e) { console.warn('fetchAndPopulateBooks error', e); }
}

async function fetchAndPopulateTypes() {
  try {
    let types = Array.isArray(lastData?.imageTypes) ? lastData.imageTypes : [];
    if (!types.length) types = await getJSONWrapped('imageTypes').catch(() => []);
    await populateTypesSelect(types);
  } catch(e) { console.warn('fetchAndPopulateTypes error', e); }
}
async function fetchAndPopulateCatalogs() {
  try {
    let cats = Array.isArray(lastData?.releaseCatalogs) ? lastData.releaseCatalogs : [];
    if (!cats.length) cats = await getJSONWrapped('releaseCatalogs').catch(() => []);
    await populateCatalogsSelect(cats);
  } catch(e) { console.warn('fetchAndPopulateCatalogs error', e); }
}

// ===== Queue build (filters + ratings Rule #1) =====
function baseArray(data) {
  return Array.isArray(data?.newGraphics) ? data.newGraphics.slice() : [];
}
function buildFilteredList(data) {
  let list = baseArray(data).map(mapGraphic);

  // Dropdown filters
  list = list.filter(g => {
    if (sessionFlaggedContentIds.has(normalizeFilterValue(g.id))) return false;
    if (!matchesSelectedType(g, selectedType)) return false;
    if (selectedBookGroup && (!g.bookReviewAttributes?.chapbookContestWinner || (selectedContestYear && String(g.bookReviewAttributes.chapbookContestYear) !== selectedContestYear))) return false;
    if (selectedCatalog && canonicalCatalogFilterValue(g.releaseCatalog) !== selectedCatalog) return false;
    if (filterByAuthor && selectedAuthor && !valuesMatch(g.author, selectedAuthor)) return false;
    if (filterByBook && selectedBook && !valuesMatch(g.book, selectedBook)) return false;
    if (selectedEvent && !valuesMatch(g.sourceEvent, selectedEvent) && !valuesMatch(g.sourceEventLabel, selectedEvent)) return false;
    if (normalizeFilterValue(selectedType) === 'fp') {
      const maxCharacters = selectedMaxCharacters === '' ? null : Number(selectedMaxCharacters);
      const maxLines = selectedMaxLines === '' ? null : Number(selectedMaxLines);
      if (Number.isFinite(maxCharacters) && poemCharacterCount(g, selectedLengthIncludesMetadata) > maxCharacters) return false;
      if (Number.isFinite(maxLines) && poemLineCount(g, selectedLengthIncludesMetadata) > maxLines) return false;
    }
    return true;
  });

  const pinnedEmbedId = selectedItemId || embedLockedItemId;
  if (IS_EMBED_UI && selectedItemId && pinnedEmbedId) {
    list = list.filter((g) => valuesMatch(g.id, pinnedEmbedId));
  }

  if (selectedItemId && !routeItemConsumed && selectedItemRecord && !list.some((g) => valuesMatch(g.id, selectedItemId))) {
    list.unshift(selectedItemRecord);
  } else if (IS_EMBED_UI && embedLockedItemId && selectedItemRecord && !list.some((g) => valuesMatch(g.id, embedLockedItemId))) {
    list.unshift(selectedItemRecord);
  }

  const pinSelectedItem = (items) => {
    if (!selectedItemId || routeItemConsumed) return items;
    const targetIdx = items.findIndex((g) => valuesMatch(g.id, selectedItemId));
    if (targetIdx <= 0) return items;
    const next = items.slice();
    const [target] = next.splice(targetIdx, 1);
    next.unshift(target);
    return next;
  };

  if (selectedQueueMode === 'import-order') return pinSelectedItem(list);
  if (selectedQueueMode === 'zero-votes') {
    return pinSelectedItem(list.slice().sort((a, b) => (ratingMetaOf(a).total || 0) - (ratingMetaOf(b).total || 0)));
  }
  if (selectedQueueMode === 'needs-attention') {
    return pinSelectedItem(list.slice().sort((a, b) => {
      const ma = ratingMetaOf(a);
      const mb = ratingMetaOf(b);
      const scoreA = (ma.total ? 0 : 3) + (a.releaseCatalog ? 0 : 2) + (a.mediaUrl || a.imageType === 'EXC' || a.imageType === 'FP' || a.imageType === 'FPI' ? 0 : 2);
      const scoreB = (mb.total ? 0 : 3) + (b.releaseCatalog ? 0 : 2) + (b.mediaUrl || b.imageType === 'EXC' || b.imageType === 'FP' || b.imageType === 'FPI' ? 0 : 2);
      return scoreB - scoreA;
    }));
  }

  // Explicit filter views are usually admin/team review passes; preserve the server order
  // so newly repaired/imported sets do not get buried by random community interleaving.
  const isOwnAuthorReview = (authorPreviewMode && !!selectedAuthor &&
    (currentUserIsAdmin() || currentAccount?.roles?.includes('team'))) ||
    (!authorPreviewMode && currentAccount?.roles?.includes('author') &&
    !!ownAuthorName && filterByAuthor && valuesMatch(selectedAuthor, ownAuthorName));
  if (isOwnAuthorReview) {
    const visualRank = (item) => {
      const type = String(item?.imageType || '').toUpperCase();
      if (['QI', 'INT'].includes(type)) return 0;
      if (type === 'FPI') return 1;
      if (item?.mediaUrl && !['YT', 'VV', 'VIDEO', 'HV'].includes(type) &&
          !isVideoUrl(item.mediaUrl) && !isYouTubeUrl(item.mediaUrl)) return 1;
      return 2;
    };
    return pinSelectedItem(list.slice().sort((a, b) => visualRank(a) - visualRank(b)));
  }
  if (hasActiveFeedFilters()) return pinSelectedItem(list);

  const currentUser = firebase.auth().currentUser;
  const anonymousVisitor = !currentUser || currentUser.isAnonymous;
  // The server curates the signed-out welcome lane, including its visual-first mix.
  if (anonymousVisitor && activeWelcomeLane) return pinSelectedItem(list);

  // Guide the feed toward community-loved work while keeping room for exploration.
  const suppressMutedInitially = sessionVotes < 5;
  return pinSelectedItem(orderByCommunityPreference(list, {
    includeMuted: !suppressMutedInitially,
    preferVisual: anonymousVisitor,
  }));
}

// ===== First card first (mobile) =====
// On the mobile viewer, background downloads wait until the first card's media
// has settled, so they cannot compete with it on a slow connection. Other
// viewers run the work immediately, exactly as before.
const FIRST_CARD_MAX_WAIT_MS = 15000;
let firstCardSettled = false;
const firstCardWaiters = [];
function markFirstCardSettled() {
  if (firstCardSettled) return;
  firstCardSettled = true;
  LoadTiming.mark('firstCardSettled');
  firstCardWaiters.splice(0).forEach((fn) => fn());
}
function afterFirstCard(fn) {
  if (!IS_MOBILE_UI || IS_EMBED_UI || firstCardSettled) { fn(); return; }
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    try { fn(); } catch (err) { console.warn('[PP] deferred startup work failed', err); }
  };
  firstCardWaiters.push(once);
  setTimeout(once, FIRST_CARD_MAX_WAIT_MS);
}
function preloadAround(start) {
  safePreload(start);
  afterFirstCard(() => { for (let k = 1; k <= PRELOAD_AHEAD; k++) safePreload(idx + k); });
}

// ===== Preload =====
function preloadAsset(src, type) {
  if (!src) return Promise.resolve();
  if (preloadCache.has(src)) return preloadCache.get(src);
  let p;
  if (type === 'YT' || isYouTubeUrl(src)) {
    p = Promise.resolve();
  } else if (type === 'VV' || isVideoUrl(src)) {
    p = new Promise((resolve) => {
      const v = document.createElement('video'); v.preload='auto'; v.src=src; v.muted=true; v.load();
      const done = () => { cleanup(); resolve(); };
      const fail = () => { cleanup(); resolve(); };
      const cleanup = () => { v.removeEventListener('canplaythrough', done); v.removeEventListener('error', fail); };
      v.addEventListener('canplaythrough', done, { once:true }); v.addEventListener('error', fail, { once:true });
    });
  } else {
    p = new Promise((resolve) => { const img = new Image(); img.onload=() => resolve(); img.onerror=() => resolve(); img.src=src; });
  }
  preloadCache.set(src, p); return p;
}
function displayMediaUrl(item) {
  if (!IS_EMBED_UI && !item.assetSet?.length &&
      ['QI', 'INT', 'FPI'].includes(item.imageType) &&
      /^https:\/\//i.test(item.displayPreviewUrl || '')) {
    return item.displayPreviewUrl;
  }
  return item.mediaUrl;
}

function safePreload(i) {
  const item = queue[i];
  if (item) return preloadAsset(displayMediaUrl(item), item.imageType);
}

function renderWhenReady(i) {
  const item = queue[i];
  if (!item) return;
  const pending = preloadCache.get(displayMediaUrl(item)) || Promise.resolve();
  return pending.finally(() => renderCurrent(item));
}

// ===== Viewport fit (dynamic media height) =====
function setViewportVars() {
  const vh = window.innerHeight * 0.01;
  document.documentElement.style.setProperty('--vh', `${vh}px`);
}
function adjustViewportFit() {
  const vh = window.innerHeight;
  const teamPanel = document.getElementById('team-review-filters');
  const ids = teamPanel && !teamPanel.hidden ? ['team-review-filters', 'page-title'] : ['type-filter-container','fp-length-filter-container','catalog-filter-container','book-filter-container','queue-mode-container','page-title'];
  const headerNodes = !IS_MOBILE_UI && !IS_EMBED_UI
    ? [document.querySelector('.top-bar')]
    : [document.getElementById('user-status'), document.getElementById('author-review-guide')];
  const mediaWrap = document.getElementById('media-wrap');
  const nodes = [
    ...headerNodes.filter(Boolean),
    ...ids.map(id => document.getElementById(id)).filter(Boolean),
    document.querySelector('.button-container'),
    document.getElementById('error'),
    document.getElementById('message')
  ].filter(Boolean);

  let occupied = 0;
  nodes.forEach(el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const margins = parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
    occupied += (r.height + margins);
  });

  if (mediaWrap) {
    Array.from(mediaWrap.children).forEach((child) => {
      if (child.classList?.contains('media-box')) return;
      const r = child.getBoundingClientRect();
      const cs = getComputedStyle(child);
      const margins = parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
      occupied += (r.height + margins);
    });
  }

  const buffer = 14;
  let maxH = Math.max(160, vh - occupied - buffer);
  if (IS_MOBILE_UI) {
    const mediaTop = mediaWrap?.querySelector('.media-box')?.getBoundingClientRect().top;
    const controlsTop = document.querySelector('.sticky-controls')?.getBoundingClientRect().top;
    if (Number.isFinite(mediaTop) && Number.isFinite(controlsTop)) {
      maxH = Math.max(160, Math.min(maxH, controlsTop - mediaTop - 12));
    }
  }
  document.documentElement.style.setProperty('--media-max-h', `${Math.floor(maxH)}px`);
  const poemShell = document.querySelector('.full-poem-scroll-shell');
  if (poemShell) requestAnimationFrame(() => setupFullPoemAutoScroll_(poemShell));
}

function getEmptyFilterMessage() {
  if (eventReadingMode) return queue.length
    ? `You’ve read all ${queue.length} graphics in this contest collection.`
    : 'No graphics are available in this contest collection yet.';
  if (lockedLane) {
    if (filterByAuthor && selectedAuthor) return 'No items appeared in this author view right now. You can try the full author queue or reload.';
    if (filterByBook && selectedBook) return 'You’ve reached the end of this book-only set. You can browse all poems below.';
    return 'You’ve reached the end of this set. You can browse all poems below.';
  }
  if (hasActiveFeedFilters()) {
    return 'No more items are available in this filter right now. Try again or change filters.';
  }
  const remaining = Number(lastData?.remainingImagesCount);
  if (Number.isFinite(remaining) && remaining > 0) {
    return `The feed reports ${remaining} unrated items for this account, but none appeared. Please retry.`;
  }
  if (Number.isFinite(remaining) && remaining === 0) {
    return 'The feed reports no unrated items for this account right now.';
  }
  return 'No new items were returned right now. Please retry.';
}

async function refillCurrentViewWithRetry() {
  let data;
  if (!IS_MOBILE_UI && !IS_EMBED_UI && currentItem && !queue.length &&
      !activeWelcomeLane && !hasActiveFeedFilters()) {
    const startingItem = currentItem;
    const startingData = lastData;
    const identity = getFeedIdentityKey();
    data = await withTimeout_(fetchFullFeedData(), 12000, '[PP] full feed refill').catch(() => null);
    // Account or filter changes can replace the queue while this request is pending.
    if (currentItem !== startingItem || lastData !== startingData ||
        identity !== getFeedIdentityKey() || hasActiveFeedFilters()) return;
  }
  if (!Array.isArray(data?.newGraphics)) {
    data = await fetchBestBatchForCurrentView().catch(() => null);
  }
  if (data) initQueueFromData(data);
  if (currentItem || !hasActiveFeedFilters()) return;
  await new Promise((resolve) => setTimeout(resolve, 450));
  data = await fetchBestBatchForCurrentView().catch(() => null);
  if (data) initQueueFromData(data);
}

function renderEmptyFilterState(message = getEmptyFilterMessage(), retry = false, afterFlag = false) {
  idx = -1;
  currentItem = null;
  window.currentItem = null;
  const gal = $('#gallery');
  if (gal) {
    gal.innerHTML = retry
      ? '<p>Poetry, Please could not load the feed. Please try again.</p><button id="btn-feed-retry" type="button">Retry</button>'
      : afterFlag
      ? `<p>${message}</p><button id="btn-feed-retry" type="button">Retry this queue</button>`
      : lockedLane
      ? `<div style="text-align:center;max-width:520px;margin:32px auto;">
          <p style="font-size:22px;font-weight:700;margin:0 0 10px;">${message}</p>
          <p style="margin:0 0 18px;color:#6c6558;">Want to keep going?</p>
          <button id="btn-show-more-poems" type="button" style="font-size:18px;font-weight:700;padding:12px 18px;border-radius:14px;border:1px solid #d9cfbe;background:#dceff1;color:#345f64;cursor:pointer;">${eventReadingMode ? 'Continue reading' : 'Show me more poems!'}</button>
        </div>`
      : `<p>${message}</p><button id="btn-feed-retry" type="button">Retry</button>`;
    const showMore = $('#btn-show-more-poems');
    if (showMore) showMore.addEventListener('click', exitLockedLane);
    const retryButton = $('#btn-feed-retry');
    if (retryButton) retryButton.addEventListener('click', ppAutoloadFirstItem);
  }
  const authorQueueUrl = new URL(window.location.href);
  authorQueueUrl.searchParams.delete('book');
  authorQueueUrl.searchParams.delete('type');
  authorQueueUrl.searchParams.delete('catalog');
  const showAuthorQueue = !retry && lockedLane && filterByAuthor && selectedAuthor && filterByBook && selectedBook;
  const addAuthorQueueButton = (container) => {
    if (!showAuthorQueue || !container) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Review all ' + selectedAuthor + ' items';
    button.style.cssText = 'min-height:44px;padding:10px 18px;border-radius:12px;border:1px solid #9dbfc0;background:#dceff1;color:#345f64;font-weight:700;cursor:pointer;';
    button.addEventListener('click', () => window.location.assign(authorQueueUrl.href));
    container.appendChild(button);
  };
  addAuthorQueueButton(gal?.querySelector('div') || gal);
  const addGraphicsQueueLink = (container) => {
    if (!afterFlag || !container) return;
    const url = new URL(window.location.href);
    ['item', 'book', 'catalog', 'event', 'maxChars', 'maxLines', 'includeLengthMetadata'].forEach((key) => url.searchParams.delete(key));
    url.searchParams.set('type', 'PROMO');
    // Keep the author scope, including staff author previews.
    if (filterByAuthor && selectedAuthor) url.searchParams.set('author', selectedAuthor);
    const link = document.createElement('a');
    link.href = url.href;
    link.textContent = 'Review more graphics';
    link.style.cssText = 'display:inline-block;min-height:44px;padding:12px 18px;box-sizing:border-box;border-radius:12px;background:#dceff1;color:#345f64;font-weight:700;';
    container.appendChild(link);
  };
  addGraphicsQueueLink(gal);
  const mediaWrap = ensureMediaWrap();
  mediaWrap.querySelectorAll('.meta-row').forEach((n) => n.remove());
  const mediaBox = mediaWrap.querySelector('.media-box');
  if (mediaBox) mediaBox.remove();
  if (IS_MOBILE_UI) {
    const statusBox = document.createElement('div');
    statusBox.className = 'media-box';
    statusBox.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:50vh;padding:32px;text-align:center;color:#fff;';
    const statusText = document.createElement('p');
    statusText.textContent = retry ? 'Poetry, Please could not load the feed. Please try again.' : message;
    statusBox.appendChild(statusText);
    {
      const action = document.createElement('button');
      action.type = 'button';
      action.textContent = afterFlag ? 'Retry this queue' : lockedLane && !retry ? (eventReadingMode ? 'Continue reading' : 'Show me more poems!') : 'Retry';
      action.style.cssText = 'min-height:44px;padding:10px 18px;border-radius:12px;border:0;background:#fff;color:#222;font-weight:700;pointer-events:auto;cursor:pointer;';
      action.addEventListener('click', lockedLane && !retry && !afterFlag ? exitLockedLane : ppAutoloadFirstItem);
      statusBox.appendChild(action);
    }
    addAuthorQueueButton(statusBox);
    addGraphicsQueueLink(statusBox);
    mediaWrap.appendChild(statusBox);
  }
  const back = $('#btn-go-back');
  if (back) back.disabled = historyStack.length === 0;
  if (eventReadingMode && $('#load-button')) $('#load-button').disabled = true;
  setVoteButtonsDisabled(true);
  renderMetaRows(null);
  renderCounter();
  setViewportVars();
  adjustViewportFit();
  window.dispatchEvent(new CustomEvent('pp:state', { detail: { item: null } }));
  LoaderController.clearInline();
  LoaderController.markScreenReady();
  if (currentUserIsAdmin() && document.getElementById('pp-feed-signals-modal')?.style.display === 'flex') {
    renderFeedSignalsModal();
  }
}

// ===== Init / rebuild =====
function initQueueFromData(data) {
  LoadTiming.mark('queueInit', `${Array.isArray(data?.newGraphics) ? data.newGraphics.length : 0} items`);
  lastData = data;
  updateAuthorPromoControls();
  activeWelcomeLane = data?.feedMode === 'welcome';
  if (activeWelcomeLane) {
    flashMessage(`Welcome favorites · rate ${data.calibrationTarget || WELCOME_CALIBRATION_VOTES} to calibrate your feed.`);
  }
  if (data?.ratingsSummary) {
    ratingsMap = data.ratingsSummary || {};
  }
  queue = buildFilteredList(data);
  if (!queue.length) {
    renderEmptyFilterState();
    return;
  }
  if (selectedItemId) {
    const targetIdx = queue.findIndex(g => valuesMatch(g.id, selectedItemId));
    if (targetIdx > 0) {
      const [target] = queue.splice(targetIdx, 1);
      queue.unshift(target);
    }
  }
  // Start book embeds with the server-selected lead; random entry would bypass
  // the visual-first pool order.
  idx = 0;
  historyStack.length = 0;
  preloadAround(idx);
  renderWhenReady(idx);
}

function getPreferredCurrentItemId() {
  return currentItem?.id || queue?.[idx]?.id || selectedItemId || embedLockedItemId || null;
}

function rebuildQueueAfterFilter() {
  if (!lastData) return;
  const keepId = getPreferredCurrentItemId();
  queue = buildFilteredList(lastData);
  if (!queue.length) {
    renderEmptyFilterState();
    return;
  }
  const pos = keepId ? queue.findIndex(g => g.id === keepId) : -1;
  idx = pos >= 0 ? pos : 0;
  preloadAround(idx);
  renderWhenReady(idx);
}

async function refreshAfterFlaggedContent(flaggedItemId) {
  const normalizedId = normalizeFilterValue(flaggedItemId);
  sessionFlaggedContentIds.add(normalizedId);
  if (normalizeFilterValue(selectedItemId) === normalizedId || normalizeFilterValue(selectedItemRecord?.id) === normalizedId) {
    selectedItemId = '';
    selectedItemRecord = null;
    routeItemConsumed = true;
    writeRouteState();
  }
  if (normalizeFilterValue(embedLockedItemId) === normalizedId) embedLockedItemId = '';
  for (let i = historyStack.length - 1; i >= 0; i--) {
    if (normalizeFilterValue(historyStack[i]?.id) === normalizedId) historyStack.splice(i, 1);
  }
  queue = queue.filter((entry) => normalizeFilterValue(entry?.id) !== normalizedId);
  if (lastData) {
    const strip = (items) => (Array.isArray(items) ? items.filter((entry) => {
      const rawId = entry?.imageId ?? entry?.id ?? entry?.contentId ?? entry?.uid ?? '';
      return normalizeFilterValue(rawId) !== normalizedId;
    }) : items);
    lastData = {
      ...lastData,
      newGraphics: strip(lastData.newGraphics),
      allGraphics: strip(lastData.allGraphics),
    };
  }

  const data = await fetchBestBatchForCurrentView().catch(() => null);
  if (data) initQueueFromData(data);
  // If the flagged item was last, do not fall back to an earlier reviewed item.
  else if (idx >= queue.length) queue = [];

  if (!queue.length) {
    renderEmptyFilterState(data
      ? 'Flag saved. You’ve reached the end of this review queue.'
      : 'Flag saved. We could not load the next item. Retry this queue or review more graphics.', false, true);
    return;
  }

  if (data) return;
  if (idx < 0) idx = 0;
  renderWhenReady(idx);
}

function removeItemFromQueueById(itemId) {
  const normalizedId = normalizeFilterValue(itemId);
  if (!normalizedId || !Array.isArray(queue) || !queue.length) return;
  const removalIndex = queue.findIndex((entry) => normalizeFilterValue(entry?.id) === normalizedId);
  if (removalIndex < 0) return;
  queue.splice(removalIndex, 1);
  if (removalIndex <= idx) idx -= 1;
  if (idx < -1) idx = -1;
}

function applyOptimisticVoteToRatings(itemId, voteType) {
  const key = normalizeFilterValue(itemId);
  if (!key) return;
  const next = {
    ...(ratingsMap[key] || { score: 0, total: 0, rating: 1, likes: 0, dislikes: 0, meh: 0, movedMe: 0 }),
  };
  next.total = Number(next.total || 0) + 1;
  if (voteType === 'like') next.likes = Number(next.likes || 0) + 1;
  if (voteType === 'dislike') next.dislikes = Number(next.dislikes || 0) + 1;
  if (voteType === 'meh') next.meh = Number(next.meh || 0) + 1;
  if (voteType === 'moved me') next.movedMe = Number(next.movedMe || 0) + 1;
  next.score = Number(next.likes || 0) + (Number(next.movedMe || 0) * 2) - Number(next.dislikes || 0);
  next.rating = next.total ? (next.score / next.total) : 1;
  ratingsMap[key] = next;
}

async function flagCurrentContent() {
  if (!currentItem?.id) return;
  if (!userCanFlagContent()) {
    alert('Only author, team, and admin accounts can flag content.');
    return;
  }

  const note = window.prompt('What is wrong with this content? Please add a short note for review.');
  if (note === null) return;
  const trimmed = String(note || '').trim();
  if (!trimmed) {
    alert('Please include a short note so the team knows what needs attention.');
    return;
  }

  try {
    const flaggedItemId = currentItem.id;
    await submitContentFlagWrapped(flaggedItemId, trimmed);
    flashMessage('Flagged for review. We removed it from the regular feed for now.');
    if (window.PP?.toggleInfo) window.PP.toggleInfo(false);
    await refreshAfterFlaggedContent(flaggedItemId);
  } catch (err) {
    console.error('Flag content failed', err);
    alert(err?.message || 'Could not flag this content right now.');
  }
}

// ===== Rendering =====
function ensureMediaWrap() {
  let mediaWrap = $('#media-wrap');
  if (!mediaWrap) { mediaWrap = document.createElement('div'); mediaWrap.id='media-wrap'; const gal=$('#gallery'); (gal?.parentElement||document.body).insertBefore(mediaWrap, gal||null); }
  return mediaWrap;
}
function placeRowsAroundMedia(mediaWrap, box){
  const voteRow = $('#vote-row'); if (voteRow) mediaWrap.insertBefore(voteRow, box);
  const progress = $('#review-progress'); if (progress && voteRow) mediaWrap.insertBefore(progress, voteRow);
  const under   = $('#under-controls'); if (under) mediaWrap.appendChild(under);
}
function renderRelatedItemLinks(item) {
  const existing = document.getElementById('related-item-links');
  if (existing?.dataset.itemId === item?.id) return;
  existing?.remove();
  if (!item?.id || IS_EMBED_UI) return;
  const host = IS_MOBILE_UI
    ? document.querySelector('#pp-info .pp-info__actions')
    : document.getElementById('under-controls');
  if (!host) return;
  import('/poem-links.js').then(({ createPoemLinks }) => {
    if (currentItem?.id !== item.id || !host.isConnected) return;
    if (document.getElementById('related-item-links')?.dataset.itemId === item.id) return;
    // Desktop stays in the desktop view instead of jumping over to Swipe.
    const related = createPoemLinks(item.id, undefined,
      IS_MOBILE_UI ? undefined : id => '/app?' + new URLSearchParams({ item: id }));
    related.element.id = 'related-item-links';
    related.element.dataset.itemId = item.id;
    related.element.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;width:100%;padding:8px 0;';
    host.append(related.element);
    related.load().then(() => {
      related.element.querySelectorAll('a').forEach(link => {
        link.style.cssText = 'display:inline-flex;align-items:center;min-height:44px;padding:8px 12px;border:1px solid currentColor;border-radius:12px;color:inherit;text-decoration:none;font:inherit;';
      });
      requestAnimationFrame(adjustViewportFit);
    });
  }).catch(error => console.warn('Related item links could not load', error));
}

function isPromptPoemSet(item) {
  return item.assetSet?.some(card => card.role === 'prompt')
    && item.assetSet.some(card => card.role === 'poem');
}

function renderMetaRows(item) {
  const mediaWrap = ensureMediaWrap();
  mediaWrap.querySelectorAll('.meta-row').forEach(n=>n.remove());
  if (!item) { document.getElementById('related-item-links')?.remove(); return; }

  const promptPoemSet = isPromptPoemSet(item);
  const row = (text, checkboxId, checked, label, onToggle) => {
    const r = document.createElement('div'); r.className='meta-row';
    const p = document.createElement('p'); p.textContent = text || ''; r.appendChild(p);
    if (checkboxId) { const wrap=document.createElement('div'); const cb=document.createElement('input'); cb.type='checkbox'; cb.id=checkboxId; cb.checked=!!checked; cb.disabled=!!lockedLane; cb.onchange=onToggle;
      const lb=document.createElement('label'); lb.htmlFor=checkboxId; lb.textContent=label; wrap.append(cb,lb); r.appendChild(wrap); }
    return r;
  };
  const actionRow = (buttonLabel, onClick) => {
    const r = document.createElement('div');
    r.className = 'meta-row';
    const wrap = document.createElement('div');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = buttonLabel;
    button.style.padding = '8px 12px';
    button.style.borderRadius = '12px';
    button.style.border = '1px solid #e9d2d2';
    button.style.background = '#fff6f5';
    button.style.color = '#8b3d37';
    button.style.fontWeight = '600';
    button.style.cursor = 'pointer';
    button.onclick = onClick;
    wrap.appendChild(button);
    r.appendChild(wrap);
    return r;
  };

    // --- MOBILE: do not render inline meta; update bottom sheet instead ---
  if (window.__PP_FORCE_MOBILE || (document.body && document.body.dataset.ui === 'mobile')) {
    if (window.PP && typeof window.PP.updateInfo === 'function') {
      window.PP.updateInfo(promptPoemSet ? { ...item, title: 'Prompt and poem', author: '' } : item);
    }
    const badge = document.getElementById('mobile-counts');
    if (badge) badge.style.display = 'none';
    return; // prevent the three mediaWrap.prepend(...) lines from running
  }
  if (IS_EMBED_UI) {
    mediaWrap.prepend(row(promptPoemSet ? 'Prompt and poem' : `Title: ${item.title || ''}`));
    if (bookRelationOf(item) !== 'none') mediaWrap.prepend(row(bookLabel(item, promptPoemSet)));
    if (!promptPoemSet) mediaWrap.prepend(row(`Author: ${item.author || ''}`));
    return;
  }

  // Excerpt titles appear with their source caption inside the card.
  if (promptPoemSet) mediaWrap.prepend(row('Prompt and poem'));
  else if (item.imageType !== 'EXC') mediaWrap.prepend(row(`Title: ${item.title || ''}`));
  if (item.book && bookRelationOf(item) !== 'none') mediaWrap.prepend(row(
    bookLabel(item, promptPoemSet),
    'bookCheckbox',
    filterByBook && valuesMatch(selectedBook, item.book),
    'More from this book',
    () => setBookFilter(!(filterByBook && valuesMatch(selectedBook, item.book)), item.book)
  ));
  if (!promptPoemSet) mediaWrap.prepend(row(
    `Author: ${item.author || ''}`,
    'authorCheckbox',
    filterByAuthor && valuesMatch(selectedAuthor, item.author),
    'More from this author',
    () => setAuthorFilter(!(filterByAuthor && valuesMatch(selectedAuthor, item.author)), item.author)
  ));
  if (userCanFlagContent()) {
    mediaWrap.prepend(actionRow('Flag issue with this content', () => flagCurrentContent()));
  }
}
function renderCounter() {
  if (IS_EMBED_UI) return;
  const all = Array.isArray(lastData?.allGraphics) ? lastData.allGraphics.map(mapGraphic) : [];
  let domainAll = all.filter(g => {
    if (!matchesSelectedType(g, selectedType)) return false;
    if (selectedBookGroup && (!g.bookReviewAttributes?.chapbookContestWinner || (selectedContestYear && String(g.bookReviewAttributes.chapbookContestYear) !== selectedContestYear))) return false;
    if (selectedCatalog && canonicalCatalogFilterValue(g.releaseCatalog) !== selectedCatalog) return false;
    if (filterByAuthor && selectedAuthor && !valuesMatch(g.author, selectedAuthor)) return false;
    if (filterByBook   && selectedBook && !valuesMatch(g.book, selectedBook)) return false;
    if (selectedEvent && !valuesMatch(g.sourceEvent, selectedEvent) && !valuesMatch(g.sourceEventLabel, selectedEvent)) return false;
    return true;
  });
  const totalInDomain = domainAll.length;
  const totalImages = Number(lastData?.totalImages || all.length || 0);
  const votedOverall = Number(lastData?.votedImagesCount || 0);
  const remainingOverall = Number(lastData?.remainingImagesCount || 0);
  const serverDomainTotal = Number(lastData?.domainTotalImages || 0);
  const serverDomainVoted = Number(lastData?.domainVotedImagesCount || 0);
  const serverDomainRemaining = Number(lastData?.domainRemainingImagesCount || 0);
  const hasServerDomainCounts = hasActiveFeedFilters()
    && Number.isFinite(serverDomainTotal)
    && serverDomainTotal > 0
    && Number.isFinite(serverDomainRemaining);
  const domainRemaining = queue.length;
  let displayTotal = totalInDomain;
  let votedInDomain = Math.max(totalInDomain - domainRemaining, 0);
  let displayRemaining = domainRemaining;

  if (hasServerDomainCounts) {
    displayTotal = serverDomainTotal;
    votedInDomain = Number.isFinite(serverDomainVoted)
      ? serverDomainVoted
      : Math.max(serverDomainTotal - serverDomainRemaining, 0);
    displayRemaining = serverDomainRemaining;
  }

  if (!hasActiveFeedFilters()) {
    displayTotal = totalImages;
    votedInDomain = votedOverall;
    displayRemaining = remainingOverall;
  }

  let counter = $('#domain-counter');
  if (!counter) {
    counter = document.createElement('div'); counter.id='domain-counter'; counter.className='vote-counter';
    const bar = $('#counters-bar'); if (bar) { const span = document.createElement('span'); span.appendChild(counter); bar.appendChild(span); }
  }
  if (counter) {
    counter.textContent = `Voted on ${votedInDomain} of ${displayTotal} — ${displayRemaining} remaining.`;
  }

  // Position of the item on screen within the current lane. The queue holds the items still
  // to review, so the current one is the (already voted + index) th of the lane's total.
  //
  // Only shown for a filtered lane, which is the case this exists for: an author reviewing
  // their own book sees "Item 3 of 25". Unfiltered, the denominator is the whole corpus,
  // where measured live it reads "Item 2418 of 27944", which tells a reviewer nothing and
  // reads as discouraging. The server's overall voted and remaining counts also do not
  // reconcile with totalImages (27944 against 2417 + 25698), so that denominator is not
  // sound enough to show anyone. Inside a lane the counts come from the lane itself, or
  // from the server's domain counts when it supplies them.
  const progress = $('#review-progress');
  if (progress) {
    const position = votedInDomain + Math.max(idx, 0) + 1;
    const showProgress = !IS_EMBED_UI
      && hasActiveFeedFilters()
      && displayTotal > 0
      && idx >= 0
      && position <= displayTotal;
    progress.hidden = !showProgress;
    if (showProgress) {
      progress.textContent = displayRemaining > 0
        ? `Item ${position} of ${displayTotal} · ${displayRemaining} left to review`
        : `Item ${position} of ${displayTotal} · last one`;
    }
  }
  refreshCountsModalIfOpen();
}
function resetVoteButtons(){
  [['btn-like','Like'],['btn-dislike','Dislike'],['btn-moved','Moved Me'],['btn-meh','Meh']].forEach(([id,txt])=>{
    const b=$('#'+id); if (b){ b.disabled=false; b.classList.remove('voted'); b.textContent=txt; }
  });
  [['btn-mobile-moved', 'Moved Me — favorite'], ['btn-mobile-meh', 'Meh — no strong preference'],
    ['btn-mobile-like', 'Like — use this item'], ['btn-mobile-dislike', 'Dislike — do not use this item']].forEach(([id, label]) => {
    const button = document.getElementById(id);
    if (button) { button.setAttribute('aria-label', label); button.title = label; }
  });
}
function renderItemMedia(item) {
  LoadTiming.mark('mediaRenderStart', item?.imageType || '');
  const mediaWrap = ensureMediaWrap();
  if (mediaWrap?.dataset) mediaWrap.dataset.kind = '';
  const oldBox = mediaWrap.querySelector('.media-box'); if (oldBox) oldBox.remove();
  mediaWrap.querySelector('.asset-download-row')?.remove();
  mediaWrap.querySelector('.original-graphic-link')?.remove();
  const box = document.createElement('div'); box.className='media-box'; mediaWrap.appendChild(box);

  let img = null, v = null;

  if (item?.imageType === 'EXC' || item?.imageType === 'FP') {
    if (mediaWrap?.dataset) mediaWrap.dataset.kind = 'text';
    box.classList.add('text-media-box');
    if (item?.imageType === 'FP' && (item?.title || item?.author)) {
      const heading = document.createElement('div');
      heading.className = 'text-media-heading';
      if (item.title) {
        const title = document.createElement('span');
        title.className = 'text-media-heading-title';
        title.textContent = item.title;
        heading.appendChild(title);
      }
      if (item.author) {
        const author = document.createElement('span');
        author.className = 'text-media-heading-author';
        author.textContent = item.author;
        heading.appendChild(author);
      }
      box.appendChild(heading);
    }
    const textDiv = document.createElement('div');
    textDiv.className = item?.imageType === 'FP' ? 'excerpt-text full-poem-scroll-shell' : 'excerpt-text excerpt-card';
    const textContent = document.createElement('div');
    textContent.className = item?.imageType === 'FP' ? 'full-poem-scroll-content' : '';
    if (!IS_MOBILE_UI && item?.imageType === 'FP' && item?.title) {
      const title = document.createElement('div');
      title.className = 'full-poem-title';
      title.textContent = item.title;
      textContent.appendChild(title);
    }
    const p = document.createElement('p');
    p.className = item?.imageType === 'FP' ? 'full-poem-body' : '';
    String(item?.excerpt || '').replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
      const span = document.createElement('span');
      span.className = 'poem-logical-line';
      span.textContent = line || '\u00a0';
      p.appendChild(span);
    });
    textContent.appendChild(p);
    if (item?.imageType === 'EXC' && (IS_MOBILE_UI || !IS_EMBED_UI) && (item?.title || item?.author)) {
      const caption = document.createElement('div');
      caption.className = 'excerpt-source-caption';
      const source = document.createElement('span');
      source.className = 'excerpt-source-caption-title';
      source.textContent = item.title ? `Excerpt from “${item.title}”` : 'Excerpt';
      caption.appendChild(source);
      if (item.author) {
        const author = document.createElement('span');
        author.className = 'excerpt-source-caption-author';
        author.textContent = item.author;
        caption.appendChild(author);
      }
      textContent.appendChild(caption);
    }
    textDiv.appendChild(textContent);
    box.appendChild(textDiv);
    if (item?.imageType === 'FP') {
      const controls = document.createElement('div');
      controls.className = 'full-poem-scroll-controls';
      const modeButton = document.createElement('button');
      modeButton.type = 'button';
      modeButton.className = 'full-poem-scroll-mode';
      modeButton.textContent = 'Auto-scroll: On';
      modeButton.setAttribute('aria-pressed', 'true');
      const moreButton = document.createElement('button');
      moreButton.type = 'button';
      moreButton.className = 'full-poem-more-button';
      moreButton.textContent = '↓';
      moreButton.title = 'More poem below';
      moreButton.setAttribute('aria-label', 'Scroll farther down the poem');
      controls.append(modeButton, moreButton);
      box.appendChild(controls);
    }
  } else if (item?.mediaUrl && (item.imageType === 'YT' || isYouTubeUrl(item.mediaUrl))) {
    if (mediaWrap?.dataset) mediaWrap.dataset.kind = 'video';
    box.classList.add('video-media-box');
    const embed = youtubeEmbedUrl(item.mediaUrl);
    if (embed) {
      const shell = document.createElement('div');
      shell.className = 'video-frame-shell';
      const frame = document.createElement('iframe');
      frame.src = embed;
      frame.title = item?.title || 'YouTube video';
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      shell.appendChild(frame);
      box.appendChild(shell);
    } else {
      const p = document.createElement('p');
      p.textContent = 'This YouTube item could not be embedded.';
      box.appendChild(p);
    }
  } else if (item?.mediaUrl && (item.imageType === 'VV' || isVideoUrl(item.mediaUrl))) {
    if (mediaWrap?.dataset) mediaWrap.dataset.kind = 'video';
    box.classList.add('video-media-box');
    const shell = document.createElement('div');
    shell.className = 'video-frame-shell';
    if (isPortraitVideoItem(item)) shell.classList.add('is-portrait');
    if (isGoogleDriveFileUrl(item.mediaUrl)) {
      const frame = document.createElement('iframe');
      frame.src = googleDrivePreviewUrl(item.mediaUrl);
      frame.title = item?.title || 'Drive video preview';
      frame.allow = 'autoplay; fullscreen';
      frame.allowFullscreen = true;
      shell.appendChild(frame);
      box.appendChild(shell);
    } else {
      v = document.createElement('video');
      v.src = item.mediaUrl;
      v.controls = true;
      shell.appendChild(v);
      box.appendChild(shell);
    }
 } else if (item?.mediaUrl) {
  if (mediaWrap?.dataset) mediaWrap.dataset.kind = 'image';
  if (item.imageType === 'INT') box.classList.add('int-media-box');
  img = document.createElement('img');
  const displayUrl = displayMediaUrl(item);
  const hasPreview = displayUrl !== item.mediaUrl;
  if (hasPreview) {
    img.addEventListener('error', () => { img.src = item.mediaUrl; }, { once: true });
  }
  img.src = displayUrl;
  img.alt = item?.id || '';
  img.style.maxWidth = '100%';
  img.style.height = 'auto';

  box.appendChild(img);
  if (hasPreview && IS_MOBILE_UI) {
    // Phones show the light preview; the original loads only when zooming in.
    img.addEventListener('touchstart', (e) => {
      if (e.touches?.length !== 2 || img.dataset.fullRequested) return;
      img.dataset.fullRequested = '1';
      const full = new Image();
      full.onload = () => { if (img.isConnected) img.src = item.mediaUrl; };
      full.src = item.mediaUrl;
    }, { passive: true });
  } else if (hasPreview) {
    const originalLink = document.createElement('a');
    originalLink.className = 'original-graphic-link';
    originalLink.href = item.mediaUrl;
    originalLink.target = '_blank';
    originalLink.rel = 'noopener noreferrer';
    originalLink.textContent = 'Open full resolution';
    mediaWrap.appendChild(originalLink);
  }
  if (item.imageType === 'INT' && (item.title || item.author || item.book)) {
    const caption = document.createElement('div');
    caption.className = 'int-source-caption';
    if (item.title) {
      const title = document.createElement('span');
      title.className = 'int-source-caption-title';
      title.textContent = item.title;
      caption.appendChild(title);
    }
    if (item.author) {
      const author = document.createElement('span');
      author.textContent = item.author;
      caption.appendChild(author);
    }
    if (item.book) {
      const book = document.createElement('span');
      book.className = 'int-source-book';
      book.textContent = item.book;
      caption.appendChild(book);
    }
    box.appendChild(caption);
  }

  attachPinchZoomToImage_(img);
  if (item.assetSet?.length > 1) {
    import('./graphic-asset-set.js').then(({ graphicCards, mountGraphicCardControls }) => {
      if (!box.isConnected) return;
      mountGraphicCardControls(box, graphicCards(item.assetSet), (asset, index) => {
        img.style.transform = '';
        img.src = asset.assetPreviewUrl || asset.assetUrl;
        const label = isPromptPoemSet(item) ? 'Prompt and poem' : item.title || 'Graphic';
        img.alt = `${label} — card ${index + 1}`;
      });
    }).catch(error => console.warn('Graphic card controls could not load', error));
  }
}
 else { const p=document.createElement('p'); p.textContent='No media available for this item.'; box.appendChild(p); }

  if (userCanDownloadAuthorAsset(item)) {
    const row = document.createElement('div');
    row.className = 'asset-download-row button-row';
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'Download this author image');
    button.title = 'Download image';
    const mobileUi = window.__PP_FORCE_MOBILE || document.body?.dataset.ui === 'mobile';
    if (mobileUi) {
      box.style.position = 'relative';
      row.style.cssText = 'position:absolute;top:12px;right:12px;z-index:2;width:44px;height:44px;margin:0;';
      button.style.cssText = 'display:grid;place-items:center;width:44px;height:44px;padding:0;border:1px solid #ddd;border-radius:50%;background:rgba(255,255,255,.94);color:#111;box-shadow:0 2px 8px rgba(0,0,0,.2);touch-action:manipulation;cursor:pointer;';
      button.innerHTML = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/></svg>';
    } else {
      row.style.margin = '8px auto';
      button.textContent = 'Download image';
    }
    button.addEventListener('click', () => downloadAuthorAsset(item));
    row.appendChild(button);
    (mobileUi ? box : mediaWrap).appendChild(row);
  }

  placeRowsAroundMedia(mediaWrap, box);

  // Trigger viewport fit now and when media is ready
  requestAnimationFrame(() => { setViewportVars(); adjustViewportFit(); });
  requestAnimationFrame(() => postEmbedSize());
  if (item?.imageType === 'FP') {
    requestAnimationFrame(() => setupFullPoemAutoScroll_(box.querySelector('.full-poem-scroll-shell')));
    setTimeout(() => setupFullPoemAutoScroll_(box.querySelector('.full-poem-scroll-shell')), 300);
  }
  if (img) img.addEventListener('load', () => {
    LoadTiming.mark('firstMediaLoaded', 'image');
    markFirstCardSettled();
    requestAnimationFrame(adjustViewportFit);
  }, { once: true });
  if (v) {
    const recalc = () => {
      LoadTiming.mark('firstMediaLoaded', 'video');
      markFirstCardSettled();
      requestAnimationFrame(adjustViewportFit);
    };
    v.addEventListener('loadedmetadata', recalc, { once: true });
    v.addEventListener('canplay',        recalc, { once: true });
  }
  if (img) img.addEventListener('error', markFirstCardSettled, { once: true });
  if (!img && !v) markFirstCardSettled();
}
function renderCurrent(item) {
  if (sessionFlaggedContentIds.has(normalizeFilterValue(item?.id))) return;
  LoadTiming.mark('firstItemRender', item?.id || '');
  resetVoteButtons();
  currentItem = item;
  refreshItemFeedSignals(currentItem);
  window.currentItem = currentItem; // <-- make it available to mobile.html
  if (IS_EMBED_UI && selectedItemId && currentItem?.id && !embedLockedItemId) {
    embedLockedItemId = currentItem.id;
    selectedItemRecord = currentItem;
  }
  if (selectedItemId && !routeItemConsumed && valuesMatch(currentItem?.id, selectedItemId)) {
    routeItemConsumed = true;
  }

  servedCounter = (servedCounter || 0) + 1;
  renderMetaRows(item);
  renderItemMedia(item);
  renderRelatedItemLinks(item);
  const nextLabel = eventReadingMode ? 'Next graphic' : 'Poetry, Please';
  const loadButton = $('#load-button');
  if (loadButton) { loadButton.textContent = nextLabel; loadButton.disabled = false; }
  const bookButton = $('#btn-to-book');
  if (bookButton) bookButton.style.display = item.bookUrl ? '' : 'none';
  if (eventReadingMode) {
    let label = document.getElementById('event-reading-context');
    if (!label) {
      label = document.createElement('p');
      label.id = 'event-reading-context';
      label.style.cssText = 'text-align:center;font:600 14px/1.35 system-ui;margin:8px 0;';
      const target = IS_MOBILE_UI ? document.querySelector('.wrap > header') : document.getElementById('poetry-screen');
      if (IS_MOBILE_UI && target) {
        target.style.flexWrap = 'wrap';
        label.style.flexBasis = '100%';
        target.append(label);
      } else target?.prepend(label);
    }
    label.textContent = `${selectedEvent} · ${idx + 1} of ${queue.length}`;
  } else document.getElementById('event-reading-context')?.remove();

  const back = $('#btn-go-back');
  if (back) back.disabled = IS_EMBED_UI ? true : historyStack.length === 0;

  const toBook = $('#btn-to-book');
  if (toBook)
    toBook.onclick = () => ppOpenBook(currentItem);
  const toWorkshops = $('#btn-to-workshops');
  if (toWorkshops) {
    toWorkshops.style.display = (IS_EMBED_UI && isWorkshopItem(currentItem)) ? '' : 'none';
    toWorkshops.onclick = () => {
      window.open('https://buttonpoetry.com/products/workshops/', '_blank', 'noopener,noreferrer');
    };
  }
  const toApp = $('#btn-open-app');
  if (toApp) {
    toApp.onclick = () => {
      const params = new URLSearchParams();
      if (IS_EMBED_UI && filterByBook && selectedBook) {
        params.set('book', selectedBook);
        params.set('locked', '1');
      } else {
        if (currentItem?.id) params.set('item', currentItem.id);
        if (selectedType || currentItem?.imageType) params.set('type', selectedType || currentItem.imageType);
        if (selectedCatalog) params.set('catalog', selectedCatalog);
        if (filterByAuthor && selectedAuthor) params.set('author', selectedAuthor);
        if (filterByBook && selectedBook) params.set('book', selectedBook);
        if (selectedEvent) params.set('event', selectedEvent);
      }
      window.open(`/app${params.toString() ? `?${params.toString()}` : ''}`, '_blank', 'noopener,noreferrer');
    };
  }

  const gal = $('#gallery');
  if (gal)
    gal.innerHTML = item
      ? ``
      : `<p>No new items.</p>`;

  renderCounter();

  setViewportVars();
  adjustViewportFit();

  // ✅ Notify mobile shell *with* the item payload
  window.dispatchEvent(new CustomEvent('pp:state', { detail: { item: currentItem } }));
  if (currentUserIsAdmin() && document.getElementById('pp-feed-signals-modal')?.style.display === 'flex') {
    renderFeedSignalsModal();
  }
  LoaderController.clearInline();
  LoaderController.markScreenReady();
  if (IS_EMBED_UI && !selectedItemId && queue.length > 1) {
    if (embedRotationTimer) clearTimeout(embedRotationTimer);
    embedRotationTimer = window.setTimeout(() => {
      idx = (idx + 1) % queue.length;
      renderWhenReady(idx);
    }, EMBED_ROTATION_MS);
  }
}

// ===== Heuristic next index chooser =====
function chooseNextIndex() {
  // After a dislike, pick highest-rated unseen next
  if ((lastVoteType || '').toLowerCase() === 'dislike') {
    let bestIdx = -1, bestScore = -Infinity;
    for (let j = idx + 1; j < queue.length; j++) {
      const score = communityAffinityOf(queue[j]);
      if (score > bestScore) { bestScore = score; bestIdx = j; }
    }
    if (bestIdx !== -1) return bestIdx;
  }

  // Keep muted / meh-heavy content in circulation, but only occasionally.
  const explorationWindow = (sessionVotes > 6) && (servedCounter % 6 === 0);
  if (explorationWindow) {
    for (let j = idx + 1; j < queue.length; j++) if (isMutedCandidate(queue[j])) return j;
  }

  // Default: next in sequence
  return (idx + 1 < queue.length) ? idx + 1 : -1;
}

// ===== Voting / Navigation =====
async function advanceEventReading() {
  if (idx + 1 < queue.length) {
    idx += 1;
    safePreload(idx + PRELOAD_AHEAD);
    await renderWhenReady(idx);
  } else renderEmptyFilterState();
}

function setVoteButtonsDisabled(disabled) {
  ['btn-like','btn-dislike','btn-moved','btn-meh'].forEach(id=>{ const b=$('#'+id); if (b) b.disabled=disabled; });
}
function flashMessage(text) {
  const el = $('#message'); if (!el) return; el.classList.add('toast'); el.textContent = text || ''; setTimeout(()=>{ if (el.textContent === text) el.textContent=''; }, 1500);
}

// === IMPORTANT: submitVote for email or anonId, with anon auth token ===
async function submitVote(item, value){
  if (!item?.id) return;
  if (isStaffAuthorPreview()) return;

  let user = firebase.auth().currentUser;
  // If not signed in, sign in anonymously so the API gets a valid ID token
  if (!user) {
    try {
      await firebase.auth().signInAnonymously();
      user = firebase.auth().currentUser;
    } catch (e) {
      console.warn('Anonymous sign-in failed:', e);
    }
  }

  // Pick the identifier we store in Firestore (email if available, else anonId counter)
  let userId;
  if (user && user.email) {
    userId = user.email;              // <- stored key for authed users
    } else {
    userId = await getOrCreateAnonId();   // <- stored key for anon users
  }
  
  // Write the vote (ID token is handled by api() automatically via currentUser)
  return submitVoteWrapped(item.id, value, userId);
}


async function onVoteAny(value /* 'like'|'dislike'|'meh'|'moved me' */){
  if (IS_EMBED_UI) return;
  if (!currentItem || isTransitioning) return;
  isTransitioning = true;
  const votedItem = currentItem;
  const wasUnreviewed = queue.some((entry) => normalizeFilterValue(entry?.id) === normalizeFilterValue(votedItem.id));
  historyStack.push(currentItem);

  // optimistic UI
  setVoteButtonsDisabled(true);
  const clickedId = (value === 'like') ? 'btn-like' : (value === 'dislike') ? 'btn-dislike' : (value === 'moved me') ? 'btn-moved' : 'btn-meh';
  const clicked = $('#'+clickedId); if (clicked){ clicked.classList.add('voted'); clicked.textContent = `Voted ${value}`; }
  flashMessage(isStaffAuthorPreview()
    ? `Staff preview: your ${value} vote is not saved. The author's own votes are.`
    : `Your ${value} vote has been recorded.`);

  try {
    await submitVote(currentItem, value);
    window.ppTrack?.('vote', {
      vote_value: String(value).replace(' ', '_'),
      content_type: String(votedItem.imageType || '').toUpperCase(),
      item_id: String(votedItem.id),
      author: String(votedItem.author || ''),
      book: String(votedItem.book || votedItem.bookTitle || ''),
    });
    const promoType = String(votedItem.imageType || '').toUpperCase();
    if (wasUnreviewed && PROMO_TYPES.includes(promoType) && lastData?.promoLaneCounts) {
      for (const type of [promoType, 'PROMO']) {
        const count = lastData.promoLaneCounts[type];
        if (count) count.reviewed = Math.min(Number(count.reviewed || 0) + 1, Number(count.total || 0));
      }
      updateAuthorPromoControls();
    }
    applyOptimisticVoteToRatings(currentItem.id, value);
    refreshItemFeedSignals(currentItem);
    if (value === 'like')     updateCounters({ like: 1 });
    if (value === 'dislike')  updateCounters({ dislike: 1 });
    if (value === 'moved me') updateCounters({ moved: 1 });
    if (value === 'meh')      updateCounters({ meh: 1 });
  } catch(e) { console.warn('vote error', e); }
  finally {
    if (eventReadingMode) {
      await advanceEventReading();
      if (currentItem) setVoteButtonsDisabled(false);
      isTransitioning = false;
      return;
    }
    removeItemFromQueueById(currentItem?.id);
    lastVoteType = (value || '').toLowerCase();
    sessionVotes = (sessionVotes || 0) + 1;
    if (activeWelcomeLane && sessionVotes >= WELCOME_CALIBRATION_VOTES) {
      safeLocalStorageSet('pp_welcome_calibrated', '1');
      activeWelcomeLane = false;
      flashMessage('Calibration complete. Opening the full Poetry, Please feed.');
      await refillCurrentViewWithRetry();
      setVoteButtonsDisabled(false);
      isTransitioning = false;
      return;
    }
    if (lastVoteType === 'meh' || lastVoteType === 'dislike') sessionNegatives = (sessionNegatives || 0) + 1;

    const nextIndex = chooseNextIndex();
    if (nextIndex !== -1) {
      idx = nextIndex;
      safePreload(idx + PRELOAD_AHEAD);
      renderWhenReady(idx);
      hydrateWhenQueueRunsLow();
    } else {
      await refillCurrentViewWithRetry();
    }
    setVoteButtonsDisabled(false);
    isTransitioning = false;
  }
}
async function onSkip(){
  if (IS_EMBED_UI) return;
  if (eventReadingMode && !currentItem) return;
  if (isTransitioning) return;
  if (!currentItem) {
    await refillCurrentViewWithRetry();
    return;
  }
  if (eventReadingMode) {
    isTransitioning = true;
    historyStack.push(currentItem);
    try { await advanceEventReading(); }
    finally { isTransitioning = false; }
    return;
  }
  isTransitioning = true;
  historyStack.push(currentItem);
  // Staff, staff author preview, and authors in their own lane skip without a vote
  // (decision 11 Dec 2026: authors are protected from the skip Meh too).
  // Public readers keep the skip-as-Meh behavior.
  const teamSkip = currentUserIsTeamOrAdmin() || isStaffAuthorPreview() || isInOwnAuthorLane();
  setVoteButtonsDisabled(true);
  flashMessage(teamSkip ? 'Skipped without recording a vote.' : 'Skipped');
  try {
    if (!teamSkip) await submitVote(currentItem, 'meh');
    if (!teamSkip) {
      applyOptimisticVoteToRatings(currentItem.id, 'meh');
      refreshItemFeedSignals(currentItem);
    }
    updateCounters({ skip: 1 });
  }
  catch(e) { console.warn('skip vote error', e); }
  finally {
    removeItemFromQueueById(currentItem?.id);
    const nextIndex = chooseNextIndex();
    if (nextIndex !== -1) { idx = nextIndex; safePreload(idx + PRELOAD_AHEAD); renderWhenReady(idx); hydrateWhenQueueRunsLow(); }
    else { await refillCurrentViewWithRetry(); }
    setVoteButtonsDisabled(false); isTransitioning = false;
  }
}
function onGoBack(){
  if (!historyStack.length || isTransitioning) return;
  const prev = historyStack.pop();
  const pos = prev?.id ? queue.findIndex(g => g.id === prev.id) : -1;
  if (pos >= 0) idx = pos;
  renderCurrent(prev);
}

// ===== AUTOLOAD FIRST ITEM =====
const FIRST_RENDER_GRACE_MS = 12000;
let firstRenderRetried = false;
let __pp_initialLoad = false;
let __pp_initialLoadSeq = 0;
// Account lookups the auth listener is still waiting on before it starts the first load.
let accountBootstrapsPending = 0;
const MOBILE_FAILSAFE_MAX_WAIT_MS = 6000;

// Simple promise timeout helper
function withTimeout_(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    )
  ]);
}

async function resolveInitialDeepLink() {
  if (!selectedItemId) return true;
  if (selectedItemRecord) return true;

  try {
    const result = await withTimeout_(
      fetchContentByIdWrapped(selectedItemId),
      12000,
      '[PP] deep link lookup'
    );
    if (result?.item) {
      selectedItemRecord = mapGraphic(result.item);
      return !!selectedItemRecord?.id;
    }
  } catch (err) {
    console.warn('[PP] deep link item lookup failed', err);
    if (!String(err?.message || '').includes('failed: 404')) {
      renderEmptyFilterState('This graphic could not load. Please try again.');
      return false;
    }
  }

  routeItemUnavailable = true;
  lockedLane = true;
  renderEmptyFilterState('This linked item is no longer available.');
  return false;
}

async function ppAutoloadFirstItem() {
  if (__pp_initialLoad || currentItem || routeItemUnavailable) return;

  LoadTiming.mark('autoloadStart');
  console.debug('[PP] autoload: starting');

  __pp_initialLoad = true;
  const loadSeq = ++__pp_initialLoadSeq;
  let firstRenderRequested = false;

  try {
    if (selectedItemId) {
      const resolved = await resolveInitialDeepLink();
      if (!resolved || loadSeq !== __pp_initialLoadSeq) return;

      queue = [selectedItemRecord];
      idx = 0;
      historyStack.length = 0;
      safePreload(0);
      renderWhenReady(0);
      firstRenderRequested = true;
      return;
    }

    for (let attempt = 1; attempt <= 3; attempt++) {
      console.debug(`[PP] autoload attempt ${attempt}/3`);

      const data = await withTimeout_(
        fetchBestBatchForCurrentView(),
        12000,
        '[PP] fetchBestBatchForCurrentView'
      ).catch((e) => {
        console.warn('[PP] autoload fetch error:', e);
        return null;
      });

      if (data && Array.isArray(data.newGraphics)) {
        LoadTiming.mark('bootstrapDataReady', `${data.newGraphics.length} items`);
        if (loadSeq !== __pp_initialLoadSeq || currentItem) {
          LoadTiming.mark('autoloadStale', `seq ${loadSeq}`);
          console.debug('[PP] autoload: ignoring stale startup data');
          return;
        }
        console.debug('[PP] autoload: got data, initializing queue');
        initQueueFromData(data);

        if (!currentItem && (!Array.isArray(queue) || !queue.length)) {
          console.warn('[PP] autoload: initQueueFromData ran but no currentItem; unlocking');
          if (loadSeq === __pp_initialLoadSeq) __pp_initialLoad = false;
        } else {
          firstRenderRequested = true;
        }
        return;
      }

      console.warn('[PP] autoload: no usable data this attempt');
      await new Promise(r => setTimeout(r, 600));
    }

    console.warn('[PP] autoload: no usable data after retries');
    if (loadSeq === __pp_initialLoadSeq && !currentItem) renderEmptyFilterState(undefined, true);
  } catch (e) {
    console.warn('[PP] autoload: fatal error', e);
    if (loadSeq === __pp_initialLoadSeq && !currentItem) renderEmptyFilterState(undefined, true);
  } finally {
    if (loadSeq === __pp_initialLoadSeq && !currentItem && !routeItemUnavailable) {
      if (firstRenderRequested) {
        // The first card is chosen and only waiting on its media. Keep the
        // load marked as running so the mobile failsafe and the loader cap do
        // not start a second copy of it; retry once if the card never arrives.
        setTimeout(() => {
          if (loadSeq !== __pp_initialLoadSeq || currentItem) return;
          __pp_initialLoad = false;
          if (firstRenderRetried) return;
          firstRenderRetried = true;
          LoadTiming.mark('firstRenderRetry');
          ppAutoloadFirstItem();
        }, FIRST_RENDER_GRACE_MS);
      } else {
        __pp_initialLoad = false;
      }
    }
    if (loadSeq === __pp_initialLoadSeq && !currentItem) LoaderController.markScreenReady();
  }
}





// A small, non-voting tour for an author's own locked queue and admin Author View.
const AuthorQueueTour = (() => {
  const steps = [
    {
      title: 'Your book on Poetry Please',
      copy: 'Start with the quote images (and photos of the book, if it has any), then review excerpts for your book.',
      target: () => document.getElementById('author-review-guide') || document.getElementById('author-content-badge') || document.getElementById('user-status') || document.getElementById('mobile-login-status') || document.getElementById('media-wrap'),
    },
    {
      title: 'Choose the graphics we use',
      copy: 'Like means you want us to use it; Moved Me marks a favorite for prominent positions and more places; Meh means no strong preference; Dislike means do not run it again.',
      target: () => document.getElementById('author-qi-preset') || document.getElementById('media-wrap'),
    },
    {
      title: 'Choose excerpts for marketing',
      copy: 'Vote on the excerpts you would most like us to use when we promote your book.',
      target: () => document.getElementById('mobile-side-votes') || document.getElementById('vote-row') || document.getElementById('media-wrap'),
    },
    {
      title: 'Something wrong?',
      copy: 'If a graphic uses an early draft or has a mistake, use Flag issue with this content on that item (on a phone, tap the i button first) and tell us what is wrong. Our team will fix it or make a new one.',
      target: () => document.getElementById('media-wrap'),
    },
  ];
  let step = 0;
  let open = false;
  let help = null;
  let blocker = null;
  let spotlight = null;
  let card = null;

  function audience() {
    const user = getVisibleUser();
    if (!user || IS_EMBED_UI || !lockedLane || readAuthorInviteToken()) return null;
    if (authorPreviewMode) {
      if (!selectedAuthor || !(currentUserIsAdmin() || currentAccount?.roles?.includes('team'))) return null;
      return 'pp_author_tour_v6_' + user.uid + '_preview_' + encodeURIComponent(String(selectedAuthor).toLowerCase());
    }
    const roles = currentAccount?.roles || [];
    if (!roles.includes('author') || roles.includes('team') || roles.includes('admin') ||
        !ownAuthorName || !valuesMatch(selectedAuthor, ownAuthorName)) return null;
    return 'pp_author_tour_v6_' + user.uid + '_own';
  }

  function ensureStyle() {
    if (document.getElementById('pp-author-tour-style')) return;
    const style = document.createElement('style');
    style.id = 'pp-author-tour-style';
    style.textContent = '#pp-author-tour-help{position:fixed;left:16px;bottom:max(16px,env(safe-area-inset-bottom));z-index:20000;border:1px solid #9dbfc0;border-radius:999px;background:#fffdf8;color:#2f5d62;padding:10px 15px;font:700 14px system-ui;box-shadow:0 4px 20px #0002;cursor:pointer}#pp-author-tour-blocker{position:fixed;inset:0;z-index:21000}#pp-author-tour-spotlight{position:fixed;z-index:21001;border:3px solid #fffdf8;border-radius:14px;box-shadow:0 0 0 9999px #17130fc2,0 0 0 5px #2f5d62;pointer-events:none}#pp-author-tour-card{position:fixed;z-index:21002;width:min(360px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;border:1px solid #dad0c1;border-radius:18px;background:#fffdf8;color:#1d1a16;padding:18px;font:16px/1.45 system-ui;box-shadow:0 20px 50px #0005}#pp-author-tour-card h2{font:700 21px/1.2 system-ui;margin:6px 0 8px}#pp-author-tour-card p{margin:0 0 15px}#pp-author-tour-card .pp-tour-progress{color:#6b6458;font-size:13px}#pp-author-tour-card .pp-tour-actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}#pp-author-tour-card button{min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid #2f5d62;background:#2f5d62;color:#fff;font:700 14px system-ui;cursor:pointer}#pp-author-tour-card button[data-tour-action="skip"],#pp-author-tour-card button[data-tour-action="back"]{background:#fff;color:#2f5d62}#pp-author-tour-card button:disabled{opacity:.4;cursor:default}';
    document.head.appendChild(style);
  }

  function close(completed) {
    if (completed) {
      const key = audience();
      if (key) safeLocalStorageSet(key, 'done');
    }
    open = false;
    blocker?.remove();
    spotlight?.remove();
    card?.remove();
    blocker = spotlight = card = null;
    help?.focus();
  }

  function render() {
    if (!open || !card || !spotlight) return;
    const current = steps[step];
    card.querySelector('.pp-tour-progress').textContent = 'Step ' + (step + 1) + ' of ' + steps.length;
    card.querySelector('h2').textContent = current.title;
    card.querySelector('p').textContent = current.copy;
    card.querySelector('[data-tour-action="back"]').disabled = step === 0;
    card.querySelector('[data-tour-action="next"]').textContent = step === steps.length - 1 ? 'Start reviewing' : 'Next';
    const target = current.target();
    const rect = target?.getBoundingClientRect();
    if (!rect) {
      spotlight.style.display = 'none';
      card.style.left = '12px';
      card.style.top = '12px';
      return;
    }
    spotlight.style.display = '';
    const left = Math.max(4, Math.min(rect.left - 4, window.innerWidth - 20));
    const top = Math.max(4, Math.min(rect.top - 4, window.innerHeight - 20));
    spotlight.style.left = left + 'px';
    spotlight.style.top = top + 'px';
    spotlight.style.width = Math.max(16, Math.min(rect.width + 8, window.innerWidth - left - 4)) + 'px';
    spotlight.style.height = Math.max(16, Math.min(rect.height + 8, window.innerHeight - top - 4)) + 'px';
    const cardWidth = card.offsetWidth;
    const cardHeight = card.offsetHeight;
    card.style.left = Math.max(12, Math.min(rect.left, window.innerWidth - cardWidth - 12)) + 'px';
    card.style.top = (rect.bottom + cardHeight + 12 <= window.innerHeight
      ? rect.bottom + 12
      : Math.max(12, rect.top - cardHeight - 12)) + 'px';
  }

  function start() {
    if (open || !audience()) return;
    ensureStyle();
    step = 0;
    open = true;
    blocker = document.createElement('div');
    blocker.id = 'pp-author-tour-blocker';
    spotlight = document.createElement('div');
    spotlight.id = 'pp-author-tour-spotlight';
    spotlight.setAttribute('aria-hidden', 'true');
    card = document.createElement('section');
    card.id = 'pp-author-tour-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Author review tour');
    card.innerHTML = '<div class="pp-tour-progress"></div><h2></h2><p></p><div class="pp-tour-actions"><button type="button" data-tour-action="skip">Skip</button><button type="button" data-tour-action="back">Back</button><button type="button" data-tour-action="next">Next</button></div>';
    card.querySelector('[data-tour-action="skip"]').addEventListener('click', () => close(true));
    card.querySelector('[data-tour-action="back"]').addEventListener('click', () => {
      if (step > 0) { step -= 1; render(); }
    });
    card.querySelector('[data-tour-action="next"]').addEventListener('click', () => {
      if (step === steps.length - 1) { close(true); return; }
      step += 1;
      render();
    });
    document.body.append(blocker, spotlight, card);
    render();
    card.querySelector('[data-tour-action="next"]').focus();
  }

  function maybeStart() {
    const key = audience();
    if (!key) {
      if (open) close(false);
      help?.remove();
      help = null;
      return;
    }
    ensureStyle();
    if (!help) {
      help = document.createElement('button');
      help.id = 'pp-author-tour-help';
      help.type = 'button';
      help.textContent = 'Replay tour';
      help.setAttribute('aria-label', 'Replay author review tour');
      help.addEventListener('click', start);
      document.body.appendChild(help);
    }
    if (IS_MOBILE_UI) {
      const guideBody = document.getElementById('author-review-guide-body');
      if (guideBody && help.parentElement !== guideBody) {
        help.style.cssText = 'position:static;margin-top:10px;box-shadow:none;';
        guideBody.appendChild(help);
      }
    }
    if (safeLocalStorageGet(key) !== 'done') start();
  }

  window.addEventListener('resize', render, { passive: true });
  window.addEventListener('scroll', render, { passive: true });
  window.addEventListener('keydown', (event) => {
    if (open && event.key === 'Escape') close(true);
  });
  window.addEventListener('pp:state', () => window.setTimeout(maybeStart, 80));
  return { maybeStart };
})();

// ===== Auth listener =====
firebase.auth().onAuthStateChanged(async (user) => {
  window.__pp_authCallbackStarted = true;
  window.__pp_authResolved = true;
  const visibleUser = user && !user.isAnonymous ? user : null;
  if (visibleUser) hideWelcomeChoice();
  const loginEl  = document.getElementById('login-screen');
  const registrationEl = document.getElementById('registration-screen');
  const poetryEl = document.getElementById('poetry-screen');
  if (loginEl && poetryEl) {
    // Keep the app available even when signed out; auth is optional.
    show(loginEl, false);
    if (registrationEl) show(registrationEl, false);
    show(poetryEl, true);
  }

  LoaderController.markAuthResolved();
  if (!currentItem) LoaderController.showInline();
  LoaderController.markScreenReady();

  if (IS_EMBED_UI) {
    updateUserStatusUI();
    window.dispatchEvent(new CustomEvent('pp:state', { detail: { item: currentItem } }));
    ppAutoloadFirstItem();
    return;
  }

  if (visibleUser) {
    mergeAnonymousVotesIntoAccount().catch((err) => {
      console.warn('Deferred anonymous vote merge failed', err);
    });
  }

  accountBootstrapsPending += 1;
  try {
    await refreshCurrentAccount();
    await prepareOwnAuthorLane(visibleUser);
  } catch (err) {
    console.warn('Author account bootstrap failed', err);
  } finally {
    accountBootstrapsPending -= 1;
  }

  const nextFeedIdentityKey = getFeedIdentityKey();
  if (lastFeedIdentityKey !== nextFeedIdentityKey) {
    lastFeedIdentityKey = nextFeedIdentityKey;
    if (!selectedItemId && (!currentItem || visibleUser)) resetFeedForIdentityChange();
    else LoadTiming.mark('identityReady', selectedItemId ? 'kept direct-linked item' : 'kept rendered item');
  }

  updateUserStatusUI();
  if (currentItem) renderMetaRows(currentItem);
  AuthorQueueTour.maybeStart();
  dispatchEvent(new CustomEvent('pp:state'));
  ppAutoloadFirstItem();
  if (!visibleUser) {
    if (readAuthorInviteToken()) showLoginScreen();
    else scheduleWelcomeChoice();
  }

  if (visibleUser) {
    redeemAuthorInviteIfPresent().catch((err) => {
      console.warn('author invite redemption deferred failure', err);
    });
  }
});


// ===== DOM Ready =====
window.addEventListener('DOMContentLoaded', () => {
  LoaderController.markDomReady();
  window.setTimeout(() => {
    // If Firebase auth never fires, keep Poetry Please usable instead of
    // stranding returning visitors on the primary loading screen.
    if (window.__pp_authCallbackStarted) return;
    LoaderController.markAuthResolved();
    window.__pp_authResolved = true;
    LoaderController.markScreenReady();
    if (!currentItem) LoaderController.showInline();
    if (typeof ppAutoloadFirstItem === 'function' && !currentItem) ppAutoloadFirstItem();
    scheduleWelcomeChoice();
  }, 3500);

  // Default to the app shell immediately; auth should never gate reading.
  show(document.getElementById('login-screen'), false);
  show(document.getElementById('registration-screen'), false);
  show(document.getElementById('poetry-screen'), true);

  // Wire login UI if present (works for both desktop & mobile)
  on(document.getElementById('login-google'), 'click', signInWithGoogle);
  on(document.getElementById('email-login-form'), 'submit', handleEmailLogin);
  on(document.getElementById('forgot-password'), 'click', handlePasswordReset);
  on(document.getElementById('registration-form'), 'submit', handleRegistration);
  on(document.getElementById('show-registration'), 'click', showRegistrationForm);
  on(document.getElementById('show-login'), 'click', showLoginScreen);
  on(document.getElementById('continue-without-login'), 'click', showAppScreen);
  on(document.getElementById('btn-mobile-moved'),  'click', () => onVoteAny('moved me'));
  on(document.getElementById('btn-mobile-meh'),    'click', () => onVoteAny('meh'));
  on(document.getElementById('btn-mobile-like'),   'click', () => onVoteAny('like'));
  on(document.getElementById('btn-mobile-dislike'), 'click', () => onVoteAny('dislike'));


  // Desktop-only extras
  if (!IS_MOBILE_UI) {
    on(document.getElementById('load-button'), 'click', onSkip);
    if (!IS_EMBED_UI) {
      const filterSlot = document.getElementById('filters');
      const eventFilter = document.getElementById('event-filter-container');
      if (filterSlot && eventFilter && !document.getElementById('team-review-filters')) filterSlot.appendChild(eventFilter);
    }
  }

  updateUserStatusUI();
  LoaderController.maybeHidePrimary();
  if (!currentItem) LoaderController.showInline();

  // Viewport listeners
  setViewportVars();
  adjustViewportFit();
  window.addEventListener('resize', () => { setViewportVars(); adjustViewportFit(); postEmbedSize(); });
  window.addEventListener('orientationchange', () => { setViewportVars(); setTimeout(() => { adjustViewportFit(); postEmbedSize(); }, 100); });
});

// ===== Scaffold UI (vote row, under-controls, counters) =====
// Skip injecting the desktop scaffold on mobile UI
(function ensureScaffold() {
  if (IS_MOBILE_UI) return;

  let mediaWrap = $('#media-wrap');
  if (!mediaWrap) { mediaWrap=document.createElement('div'); mediaWrap.id='media-wrap'; const gal=$('#gallery'); (gal?.parentElement||document.body).insertBefore(mediaWrap, gal||null); }

  if (IS_EMBED_UI) {
    if (!$('#under-controls')) {
      const row = document.createElement('div'); row.id='under-controls'; row.className='button-row';
      const openApp = document.createElement('button'); openApp.id='btn-open-app'; openApp.textContent='Show me more poems!';
      row.append(openApp); mediaWrap.appendChild(row);
    }
    return;
  }

  // REVIEW PROGRESS (above the vote row)
  // Authors reviewing a book had no way to tell how far through they were. The existing
  // #domain-counter is an internal staff counter that lives inside #counters-bar, which is
  // display:none since the counters moved into the admin modal, so nothing answered "where
  // am I" for a reviewer. This is a separate, author-facing element.
  if (!$('#review-progress')) {
    const progress = document.createElement('div');
    progress.id = 'review-progress';
    progress.className = 'review-progress';
    progress.setAttribute('aria-live', 'polite');
    progress.hidden = true;
    mediaWrap.appendChild(progress);
  }

  // VOTE ROW (above media)
  if (!$('#vote-row')) {
    const row = document.createElement('div'); row.id='vote-row'; row.className='button-row';
    const mk = (id, txt, val) => { const b=document.createElement('button'); b.id=id; b.textContent=txt; b.className='vote-btn'; b.addEventListener('click', () => onVoteAny(val)); return b; };
    row.append(mk('btn-like','Like','like'), mk('btn-dislike','Dislike','dislike'), mk('btn-moved','Moved Me','moved me'), mk('btn-meh','Meh','meh'));
    mediaWrap.appendChild(row);
  }

  // UNDER-IMAGE CONTROLS (below media)
  if (!$('#under-controls')) {
    const row = document.createElement('div'); row.id='under-controls'; row.className='button-row';
    const back = document.createElement('button'); back.id='btn-go-back'; back.textContent='Go Back'; back.disabled=true; back.addEventListener('click', onGoBack);
    const toBook = document.createElement('button'); toBook.id='btn-to-book'; toBook.textContent='Take me to the book';
    row.append(back, toBook); mediaWrap.appendChild(row);
  }

  // COUNTERS BAR
  if (!$('#counters-bar')) {
    const bar = document.createElement('div'); bar.id='counters-bar';
    bar.innerHTML = `
      <span>Likes: <strong id="count-like">0</strong></span>
      <span>Dislikes: <strong id="count-dislike">0</strong></span>
      <span>Moved Me: <strong id="count-moved">0</strong></span>
      <span>Meh: <strong id="count-meh">0</strong></span>
      <span>Skips: <strong id="count-skip">0</strong></span>
    `;
    document.body.appendChild(bar);
  }
})();

// ===== Mobile shim (window.PP) + state events =====
(function(){
  const getNum = id => +(document.getElementById(id)?.textContent || 0);
  function readCounts(){ return {
    likes:getNum('count-like'), dislikes:getNum('count-dislike'),
    moved:getNum('count-moved'), meh:getNum('count-meh'), skips:getNum('count-skip')
  };}

  function emitState(){
  try {
    const detail = {
      user: firebase.auth().currentUser || null,
      item: currentItem || null,                 // <-- add this
      currentId: currentItem?.id ?? null,
      ...readCounts()
    };
    window.dispatchEvent(new CustomEvent('pp:state', { detail }));
  } catch(_) {}
}


  // API for mobile.html
  window.PP = Object.assign({}, window.PP, {
    isEventReading: ()=>eventReadingMode,
    canGoBack: ()=>historyStack.length > 0,
    vote: (v)=>onVoteAny(v),
    skip: ()=>onSkip(),
    goBack: ()=>onGoBack(),
    openBook: ()=>{ if (currentItem?.bookUrl) window.open(currentItem.bookUrl, '_blank','noopener,noreferrer'); },
    getState: ()=>({
  user: firebase.auth().currentUser || null,
  item: currentItem || null,                    // <-- add this
  currentId: currentItem?.id ?? null,
  ...readCounts()
})

  });

  // Keep mobile UI synced
  const _updateCounters = updateCounters; updateCounters = (d)=>{ _updateCounters(d); emitState(); };
  const _renderCurrent  = renderCurrent;  renderCurrent  = (i)=>{ _renderCurrent(i);  emitState(); };

  firebase.auth().onAuthStateChanged(()=>emitState());

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', ()=>setTimeout(emitState,0), { once:true });
  } else setTimeout(emitState,0);

  // Failsafe: if mobile shell loads and nothing rendered, auto-start once
  // While the auth listener is still looking up the account it will start the
  // first load itself, for the right identity and lane. Starting one here too
  // made a second feed request and replaced the card that had just appeared.
  // The failsafe still fires if that lookup has not finished after 6 seconds.
  if (IS_MOBILE_UI) {
    const failsafeArmedAt = Date.now();
    const failsafeStart = () => {
      // A feed answer that has already arrived, even an empty one, needs no second request.
      if (currentItem || __pp_initialLoad || lastData) return;
      if (accountBootstrapsPending > 0 && Date.now() - failsafeArmedAt < MOBILE_FAILSAFE_MAX_WAIT_MS) {
        setTimeout(failsafeStart, 250);
        return;
      }
      try { ppAutoloadFirstItem(); } catch (_) {}
    };
    setTimeout(failsafeStart, 1200);
  }

})();
