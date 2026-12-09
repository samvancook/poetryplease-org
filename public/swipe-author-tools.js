// Author tools on Swipe (Author Toolkit). Three pieces, none of them part of startup:
// - authorCardTools(item): "Download image" and "Flag issue" in a post's Info sheet,
//   for an author's own posts and for staff previewing an author (?authorPreview=1).
// - showAuthorGuide(): a short guide dialog for the author lane, shown once per device
//   and reopenable from the Account menu.
// - mountEmailSignIn(): email and password sign-in (and a reset link) in the Account
//   menu, next to Sign in with Google.
// The classic viewer has the same tools (renderAuthorReviewGuide, downloadAuthorAsset and
// flagCurrentContent in app.js). Keep the guide text in step with what these buttons do.

const NOT_DOWNLOADABLE = ['EXC', 'FP', 'YT', 'VV', 'VIDEO', 'HV'];
const LIBRARY_PREFIX = '/v0/b/poetry-please.firebasestorage.app/o/';
const GUIDE_SEEN_KEY = 'pp_swipe_author_guide_seen';

// The styles live here, not in posts-swipe.css: that file is cached for a year under the
// version its <link> names, so new rules there would not reach phones that already have it.
const STYLES = ''
  + '.post-author-tools { margin-top:14px; padding-top:14px; border-top:1px solid #333; }'
  + '.post-author-tools-label { margin:0 0 8px; font-size:12px; letter-spacing:.04em; text-transform:uppercase; color:#a8a8a8; }'
  + '.post-author-tools-row { display:flex; flex-wrap:wrap; gap:10px; }'
  + '.post-author-tools button { min-height:44px; padding:10px 14px; border:1px solid #555; border-radius:6px; background:transparent; color:inherit; font-size:13px; }'
  + '.post-author-flag-form { margin-top:10px; }'
  + '.post-author-flag-form label { display:block; font-size:13px; margin-bottom:8px; }'
  + '.post-author-flag-form textarea { display:block; width:100%; box-sizing:border-box; margin-top:6px; padding:8px; border:1px solid #555; border-radius:6px; background:#151515; color:inherit; font:inherit; font-size:15px; }'
  + '.post-author-tools-status { margin:8px 0 0; font-size:13px; color:#cfcfcf; }'
  + '.post-author-tools-status:empty { display:none; }'
  + '.swipe-author-guide { max-width:440px; width:calc(100% - 32px); box-sizing:border-box; padding:20px; border:1px solid #454545; border-radius:16px; background:#0d0d0d; color:#f2f2f2; font:15px/1.45 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }'
  + '.swipe-author-guide::backdrop { background:#000a; }'
  + '.swipe-author-guide h2 { margin:0 0 4px; font-size:19px; }'
  + '.swipe-author-guide-note { margin:0 0 10px; color:#a8a8a8; font-size:13px; }'
  + '.swipe-author-guide ol { margin:0 0 16px; padding-left:20px; }'
  + '.swipe-author-guide li { margin-bottom:10px; }'
  + '.swipe-author-guide a { color:#9fd3da; }'
  + '.swipe-author-guide-close { width:100%; min-height:44px; border-radius:10px; background:#fffdf8; color:#111; font-weight:600; }'
  + '.posts-swipe .swipe-email-sign-in { display:grid; gap:8px; margin:8px 0; }'
  + '.posts-swipe .swipe-email-sign-in input { width:100%; box-sizing:border-box; font-size:16px; }'
  + '.posts-swipe .account-menu .swipe-email-forgot { background:transparent; border-color:transparent; color:#9fd3da; justify-self:start; padding-left:0; }'
  + '.swipe-email-status { margin:0; font-size:13px; }'
  + '.swipe-email-status:empty { display:none; }';
(function addStyles() {
  if (typeof document === 'undefined' || document.getElementById('swipe-author-tools-styles')) return;
  const style = document.createElement('style');
  style.id = 'swipe-author-tools-styles';
  style.textContent = STYLES;
  document.head.append(style);
})();

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function downloadableUrl(item) {
  if (!item?.author || !item?.mediaUrl) return '';
  const type = String(item.type || '').toUpperCase();
  if (NOT_DOWNLOADABLE.includes(type) || /\.(mp4|webm|mov)(?:\?|$)/i.test(item.mediaUrl) ||
      /youtube\.com|youtu\.be/i.test(item.mediaUrl)) return '';
  try {
    const url = new URL(item.mediaUrl, location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

function fileName(item, type, source) {
  const base = [item.author, item.book, item.title || item.id].filter(Boolean).join(' - ')
    .replace(/[^a-z0-9._ -]+/gi, '').trim().slice(0, 120) || 'poetry-please-image';
  const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' })[type]
    || source.split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'img';
  return base + '.' + extension;
}

function clickLink(href, download) {
  const link = make('a');
  link.href = href;
  if (download) link.download = download;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.append(link);
  link.click();
  link.remove();
}

async function authorizedFetch(auth, path, init = {}) {
  const send = async (refresh) => {
    const token = await auth.currentUser?.getIdToken(refresh);
    if (!token) throw new Error('signed-out');
    return fetch('/api/' + path, { ...init, credentials: 'include',
      headers: { ...(init.headers || {}), Authorization: 'Bearer ' + token } });
  };
  let response = await send(false);
  if (response.status === 401) response = await send(true);
  return response;
}

export async function downloadImage(auth, item) {
  const source = downloadableUrl(item);
  if (!source) throw new Error('not-downloadable');
  const driveId = source.match(/^https:\/\/drive\.google\.com\/file\/d\/([^/?#]+)/i)?.[1];
  if (driveId) return clickLink('https://drive.google.com/uc?export=download&id=' + encodeURIComponent(driveId));
  const url = new URL(source);
  const library = url.hostname === 'firebasestorage.googleapis.com' && url.pathname.startsWith(LIBRARY_PREFIX);
  try {
    const response = library
      ? await authorizedFetch(auth, 'authorAssetDownload/' + encodeURIComponent(item.id))
      : await fetch(source);
    if (!response.ok) throw new Error('request-failed');
    const blob = await response.blob();
    if (!blob.size || blob.type.startsWith('text/') || blob.type === 'application/json') throw new Error('not-an-image');
    const objectUrl = URL.createObjectURL(blob);
    clickLink(objectUrl, fileName(item, blob.type, source));
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (error) {
    // Same fallback as the classic viewer: open the image so it can be saved by hand.
    clickLink(source);
  }
}

export async function flagItem(auth, item, note) {
  const response = await authorizedFetch(auth, 'contentFlags', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imageId: item.id, note }) });
  if (response.status === 409) return 'already';
  if (!response.ok) throw new Error('flag-failed');
  return 'flagged';
}

// canUse(item) decides who sees the tools (scroll.js: own author or staff preview).
export function createAuthorCardTools({ auth, canUse }) {
  return (item) => {
    if (!item?.id || item.classic || !canUse(item)) return null;
    const box = make('div', 'post-author-tools');
    box.append(make('p', 'post-author-tools-label', 'Your book'));
    const row = make('div', 'post-author-tools-row');
    const status = make('p', 'post-author-tools-status');
    status.setAttribute('role', 'status');
    if (downloadableUrl(item)) {
      const download = make('button', 'post-author-download', 'Download image');
      download.type = 'button';
      download.addEventListener('click', async () => {
        download.disabled = true;
        status.textContent = 'Preparing download…';
        try { await downloadImage(auth, item); status.textContent = ''; }
        catch { status.textContent = 'This image could not be downloaded.'; }
        finally { download.disabled = false; }
      });
      row.append(download);
    }
    const flag = make('button', 'post-author-flag', 'Flag issue');
    flag.type = 'button';
    row.append(flag);
    const form = make('form', 'post-author-flag-form');
    form.hidden = true;
    const label = make('label', '', 'What is wrong with this post?');
    const note = make('textarea');
    note.rows = 3;
    note.maxLength = 1000;
    note.required = true;
    label.append(note);
    const send = make('button', '', 'Send flag');
    send.type = 'submit';
    const cancel = make('button', '', 'Cancel');
    cancel.type = 'button';
    const buttons = make('div', 'post-author-tools-row');
    buttons.append(send, cancel);
    form.append(label, buttons);
    flag.addEventListener('click', () => { form.hidden = false; flag.hidden = true; note.focus(); });
    cancel.addEventListener('click', () => { form.hidden = true; flag.hidden = false; status.textContent = ''; });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const text = note.value.trim();
      if (!text) { status.textContent = 'Add a short note first.'; return; }
      send.disabled = true;
      status.textContent = 'Sending…';
      try {
        const result = await flagItem(auth, item, text);
        form.hidden = true;
        status.textContent = result === 'already'
          ? 'This post is already flagged. Our team will review it.'
          : 'Thanks. This post is flagged and our team will review it.';
      } catch {
        status.textContent = 'The flag did not send. Please try again.';
      } finally { send.disabled = false; }
    });
    box.append(row, form, status);
    return box;
  };
}

let guideDialog = null;
export function showAuthorGuide({ preview = false } = {}) {
  if (!guideDialog) {
    guideDialog = make('dialog', 'swipe-author-guide');
    guideDialog.setAttribute('aria-labelledby', 'swipe-author-guide-title');
    const title = make('h2', '', 'Your book on Poetry Please');
    title.id = 'swipe-author-guide-title';
    const steps = [
      ['Love your favorites.', 'Swipe up through your quote images, interior photos and excerpts. Tap Love on the ones you most want us to use when we promote your book.'],
      ['Take them with you.', 'Tap a post to open its Info, then tap Download image. Quote images and interior photos can be downloaded; excerpts cannot.'],
      ['Something wrong?', 'In the same Info, tap Flag issue and tell us what is wrong. Our team will review it.'],
    ];
    const list = make('ol');
    for (const [head, body] of steps) {
      const step = make('li');
      step.append(make('strong', '', head + ' '), body);
      list.append(step);
    }
    const editor = make('li');
    const editorLink = make('a', '', 'author page editor');
    editorLink.href = '/author/edit';
    editor.append(make('strong', '', 'Make your page yours. '), 'In your ', editorLink,
      ', add a photo, bio and links, choose your featured work, and turn on your public author page.');
    list.append(editor);
    const note = make('p', 'swipe-author-guide-note');
    const close = make('button', 'swipe-author-guide-close', 'Got it');
    close.type = 'button';
    close.addEventListener('click', () => guideDialog.close());
    guideDialog.append(title, note, list, close);
    document.body.append(guideDialog);
  }
  guideDialog.querySelector('.swipe-author-guide-note').textContent = preview
    ? 'Staff preview: this is the guide the author sees.' : 'Here is what you can do in your book lane.';
  if (!guideDialog.open) guideDialog.showModal();
}

export function maybeShowAuthorGuideOnce(options) {
  try {
    if (localStorage.getItem(GUIDE_SEEN_KEY) === '1') return;
    localStorage.setItem(GUIDE_SEEN_KEY, '1');
  } catch { /* storage blocked: still show it this once */ }
  showAuthorGuide(options);
}

export function emailSignInProblem(error, { reset = false } = {}) {
  const code = String(error?.code || '');
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].includes(code)) {
    return reset ? 'If that email has an account, a reset link is on its way. Check your spam folder too.'
      : 'That email and password did not match. Check them, or use Forgot password.';
  }
  if (code === 'auth/invalid-email') return 'That email address does not look right.';
  if (code === 'auth/too-many-requests') return 'Too many tries. Please wait a few minutes and try again.';
  if (code === 'auth/user-disabled') return 'This account is turned off. Please email our support team.';
  if (code === 'auth/network-request-failed') return 'Could not connect. Check your connection and try again.';
  return reset ? 'The reset email did not send. Please try again.' : 'Sign-in did not complete. Please try again.';
}

// Adds an email sign-in form to the Account menu, under Sign in with Google.
export function mountEmailSignIn({ auth, menu, googleButton }) {
  if (!menu || !googleButton || menu.querySelector('.swipe-email-sign-in')) return;
  const toggle = make('button', 'swipe-email-toggle', 'Sign in with email');
  toggle.type = 'button';
  const form = make('form', 'swipe-email-sign-in');
  form.hidden = true;
  const email = make('input');
  email.type = 'email'; email.autocomplete = 'email'; email.required = true; email.placeholder = 'Email';
  email.setAttribute('aria-label', 'Email');
  const password = make('input');
  password.type = 'password'; password.autocomplete = 'current-password'; password.required = true; password.placeholder = 'Password';
  password.setAttribute('aria-label', 'Password');
  const submit = make('button', '', 'Sign in');
  submit.type = 'submit';
  const forgot = make('button', 'swipe-email-forgot', 'Forgot password?');
  forgot.type = 'button';
  const status = make('p', 'swipe-email-status');
  status.setAttribute('role', 'status');
  form.append(email, password, submit, forgot, status);
  googleButton.after(toggle, form);
  toggle.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) email.focus(); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    status.textContent = 'Signing in…';
    try {
      await auth.signInWithEmailAndPassword(email.value.trim(), password.value);
      status.textContent = '';
      password.value = '';
    } catch (error) {
      console.warn('Email sign-in failed', error?.code);
      status.textContent = emailSignInProblem(error);
    } finally { submit.disabled = false; }
  });
  forgot.addEventListener('click', async () => {
    const address = email.value.trim();
    if (!address) { status.textContent = 'Type your email above, then tap Forgot password.'; email.focus(); return; }
    forgot.disabled = true;
    try {
      await auth.sendPasswordResetEmail(address);
      status.textContent = 'If that email has an account, a reset link is on its way. Check your spam folder too.';
    } catch (error) {
      console.warn('Password reset failed', error?.code);
      status.textContent = emailSignInProblem(error, { reset: true });
    } finally { forgot.disabled = false; }
  });
  auth.onAuthStateChanged((user) => {
    const signedIn = !!user?.email;
    toggle.hidden = signedIn;
    if (signedIn) form.hidden = true;
  });
}
