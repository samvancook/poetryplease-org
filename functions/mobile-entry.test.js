import test from 'node:test';
import assert from 'node:assert/strict';
import { classicMobileTarget, cachedMobileTarget, linkedItemPage, bookLinkLane } from '../public/mobile-entry.js';
import { originalViewerUrl } from '../public/scroll-feed-core.js';

test('normal mobile visits and campaign tracking use Swipe', () => {
  assert.equal(classicMobileTarget('/m'), '');
  assert.equal(classicMobileTarget('/m', '?utm_source=email&fbclid=example'), '');
  assert.equal(classicMobileTarget('/m', '?view=mobile'), '');
  assert.equal(classicMobileTarget('/m', '?mobile=1'), '');
});
test('cached defaults move to Swipe while specific classic links continue without interruption', () => {
  assert.equal(cachedMobileTarget('/m', '?view=mobile'), '/posts-swipe?view=mobile');
  assert.equal(cachedMobileTarget('/m', '?book=Roads&type=EXC'), '');
  assert.equal(cachedMobileTarget('/m', '?authorInvite=example-token'), '');
  assert.equal(cachedMobileTarget('/m-classic'), '');
});
test('email and text book links stay in Swipe as a book lane, Mailchimp tags included', () => {
  const mailchimp = '?book=BLACK+BOX+FLIGHT+RECORDER&utm_source=Booksellers&utm_medium=email&goal=0_2-9-4&mc_cid=927a886fa9&mc_eid=fa59019e34&view=mobile';
  assert.equal(classicMobileTarget('/m', mailchimp), '');
  assert.equal(cachedMobileTarget('/m', mailchimp), '/posts-swipe' + mailchimp);
  assert.equal(classicMobileTarget('/m', '?item=EMAI-FP-NOW-I-ONLY&book=Excuse%20Me%20As%20I%20Kiss%20The%20Sky&locked=1&utm_medium=sms'), '');
  assert.equal(classicMobileTarget('/m', '?item=ETSA-FP-FOR-KORAH&mc_cid=1&mc_eid=2'), '');
  assert.deepEqual(bookLinkLane(mailchimp), { type: 'PROMO', author: '', book: 'BLACK BOX FLIGHT RECORDER', lane: 'book' });
  assert.equal(bookLinkLane('?item=X'), null);
  assert.equal(bookLinkLane('?bookGroup=chapbook-winners&book=Glandscapes'), null);
  for (const query of ['?book=Roads&type=EXC', '?book=Roads&author=Matt%20Mason', '?book=Roads&catalog=Fall%202023&locked=1']) {
    assert.equal(classicMobileTarget('/m', query), '/m-classic' + query);
  }
});
test('single-item links target the classic variant with item and author scope intact', () => {
  const url = new URL(originalViewerUrl({ id: 'graphic & one' }, { author: 'Matt Mason', authorPreview: '1', locked: '1' }), 'https://poetryplease.org');
  assert.equal(url.pathname, '/m-classic');
  assert.equal(url.searchParams.get('item'), 'graphic & one');
  assert.equal(url.searchParams.get('author'), 'Matt Mason');
  assert.equal(url.searchParams.get('authorPreview'), '1');
});
test('book, lane, tour and invitation queries retain their exact values', () => {
  for (const query of ['?book=Roads&type=EXC', '?authorInvite=example-token', '?tour=1', '?author=Matt%20Mason&type=PROMO&locked=1', '?event=Fall&catalog=Contest&type=QI']) {
    assert.equal(classicMobileTarget('/m', query), '/m-classic' + query);
  }
});
test('canonical linked items stay in Swipe, including migration from cached mobile HTML', () => {
  assert.equal(classicMobileTarget('/m', '?item=ETSA-FP-FOR-KORAH'), '');
  assert.equal(classicMobileTarget('/m', '?item=YT-sIYLcc2Bva8&view=mobile'), '');
  assert.equal(cachedMobileTarget('/m', '?item=ETSA-FP-FOR-KORAH'), '/posts-swipe?item=ETSA-FP-FOR-KORAH');
});
test('a linked full poem loads by canonical ID alone without joining the ranked feed', async () => {
  const calls=[];
  const row=['Raych Jackson','For Korah','Even the Saints Audition','ETSA-FP-FOR-KORAH','','','','FP','Full text'];
  const page=await linkedItemPage(row[3],async id=>{calls.push(id);return {item:row};});
  assert.deepEqual(calls,[row[3]]);
  assert.deepEqual(page,{newGraphics:[row],hasMore:false,nextCursor:null});
  await assert.rejects(linkedItemPage('missing',async()=>({})),/not available/);
});
test('supported staff author-preview scope stays in Swipe; incomplete previews retain the classic route', () => {
  assert.equal(classicMobileTarget('/m', '?author=Matt%20Mason&authorPreview=1&locked=1'), '');
  assert.equal(classicMobileTarget('/m', '?authorPreview=1'), '/m-classic?authorPreview=1');
});
test('variant and desktop routes never bounce through the mobile entry router', () => {
  for (const path of ['/m-classic', '/mobile.html', '/app', '/posts-swipe']) {
    assert.equal(classicMobileTarget(path, '?book=Roads&type=EXC'), '');
  }
});

test('the workshop clips lane stays in Swipe and asks only for workshop clips', async () => {
  const { workshopLaneFilters } = await import('../public/mobile-entry.js');
  assert.equal(classicMobileTarget('/m', '?event=Workshop%20Clips'), '');
  assert.equal(classicMobileTarget('/m', '?event=Workshop%20Clips&utm_source=ig'), '');
  assert.equal(classicMobileTarget('/m', '?event=Workshop%20Clips&author=X'), '/m-classic?event=Workshop%20Clips&author=X');
  assert.equal(classicMobileTarget('/m', '?event=Other'), '/m-classic?event=Other');
  assert.deepEqual(workshopLaneFilters('?event=Workshop%20Clips'), { type: 'VV', event: 'Workshop Clips', author: '' });
  assert.equal(workshopLaneFilters('?event=Workshop%20Clips&catalog=Contest'), null);
  assert.equal(workshopLaneFilters('?event=Other'), null);
});
