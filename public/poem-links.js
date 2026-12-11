import { normalizeScrollItem } from './scroll-feed-core.js';

export const readingUrl = id => '/m?' + new URLSearchParams({item:id});
export function appendPoemLinks(container, data, openRelated, urlFor = readingUrl) {
  const poem = normalizeScrollItem(data.fullPoem);
  const videos = (data.videos || []).map(normalizeScrollItem).filter(Boolean);
  const add = (item, text) => {
    const link = document.createElement('a');
    link.className = 'post-book-link';
    link.href = urlFor(item.id);
    link.textContent = text;
    if (openRelated) link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openRelated(item);
    });
    container.append(link);
  };
  if (data.workshop) {
    container.append(workshopPanel(data.workshop));
    (data.performances || []).map(normalizeScrollItem).filter(Boolean)
      .forEach(video => add(video, `Watch ${data.workshop.instructor || video.author} perform “${video.title}”`));
    return;
  }
  if (poem) add(poem, 'Read the full poem');
  videos.forEach((video, i) => add(video, videos.length === 1 ? 'Watch the video' : `Watch video ${i + 1}`));
}

// Workshop clips: the lesson, the prompt and a button to the instructor's next
// class. Styles live here because posts.css is cached for a year.
const WORKSHOP_STYLE = `
.post-workshop{flex-basis:100%;display:grid;gap:8px;text-align:left;font-size:14px;line-height:1.45}
.post-workshop h3{margin:0;font-size:13px;letter-spacing:.04em;text-transform:uppercase;opacity:.7}
.post-workshop p{margin:0}
.post-workshop .post-workshop-title{font-weight:600}
.post-workshop blockquote{margin:0;padding:8px 12px;border-left:3px solid currentColor;opacity:.9}
.post-workshop .post-class-link{justify-self:start;font-weight:600}
.post-workshop .post-class-when{font-size:12px;opacity:.75}`;
function ensureWorkshopStyle() {
  if (typeof document === 'undefined' || document.getElementById('post-workshop-style')) return;
  const style = document.createElement('style');
  style.id = 'post-workshop-style';
  style.textContent = WORKSHOP_STYLE;
  document.head.append(style);
}
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
export function classDateLabel(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
export function classButtonText(workshop = {}) {
  return workshop.nextClass ? `Take a class with ${workshop.instructor} ↗` : 'See upcoming Button workshops ↗';
}
export function workshopPanel(workshop = {}) {
  ensureWorkshopStyle();
  const panel = el('section', 'post-workshop');
  panel.setAttribute('aria-label', 'About this workshop clip');
  panel.append(el('h3', '', 'From the workshop'));
  panel.append(el('p', 'post-workshop-title', workshop.workshopTitle
    ? `${workshop.workshopTitle} with ${workshop.instructor}` : `A Button workshop with ${workshop.instructor}`));
  if (workshop.lessonSummary) panel.append(el('p', '', workshop.lessonSummary));
  if (workshop.promptText) {
    panel.append(el('h3', '', 'Try the prompt'));
    panel.append(el('blockquote', '', workshop.promptText));
  }
  const link = el('a', 'post-book-link post-class-link', classButtonText(workshop));
  link.href = workshop.classUrl || 'https://buttonpoetry.com/products/workshops/';
  link.target = '_blank'; link.rel = 'noopener';
  panel.append(link);
  if (workshop.nextClass) {
    const when = [classDateLabel(workshop.nextClass.date), workshop.nextClass.title].filter(Boolean).join(' · ');
    if (when) panel.append(el('p', 'post-class-when', `Next class: ${when}`));
  }
  return panel;
}
// urlFor: where a link opens when it isn't handled in place (default: Swipe).
export function createPoemLinks(id, openRelated, urlFor) {
  const element = document.createElement('nav');
  element.className = 'post-actions';
  element.setAttribute('aria-label', 'Related poem versions');
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  let pending = false, loaded = false;
  const load = async () => {
    if (pending || loaded) return;
    pending = true;
    status.textContent = 'Finding full poem and video…';
    element.replaceChildren(status);
    try {
      const response = await fetch('/api/poemContent?' + new URLSearchParams({id}));
      if (!response.ok) throw new Error('unavailable');
      const data = await response.json();
      element.replaceChildren();
      appendPoemLinks(element, data, openRelated, urlFor);
      loaded = true;
    } catch {
      status.textContent = 'Related versions could not load. ';
      const retry = document.createElement('button');
      retry.type = 'button'; retry.textContent = 'Retry';
      retry.addEventListener('click', load);
      element.replaceChildren(status, retry);
    } finally { pending = false; }
  };
  return {element, load};
}
