import test from 'node:test';
import assert from 'node:assert/strict';

function stylesheet(href) {
  const events = {};
  return {
    href,
    addEventListener: (name, handler) => { events[name] = handler; },
    finish: (name = 'load') => events[name]?.(),
  };
}

test('a cached shell upgrades both layout styles before rendering can continue', async () => {
  const { syncPostStyles } = await import('../public/post-cards.js');
  const links = [stylesheet('/posts.css?v=20261019a'), stylesheet('/posts-continuous.css?v=20261019a')];
  let ready = false;
  const pending = syncPostStyles({ baseURI: 'https://poetryplease.org/posts-continuous', querySelectorAll: () => links }).then(() => { ready = true; });
  assert.ok(links[0].href.endsWith('?v=20261026a'));
  assert.ok(links[1].href.endsWith('?v=20261020a'));
  await Promise.resolve();
  assert.equal(ready, false);
  links[0].finish();
  await Promise.resolve();
  assert.equal(ready, false);
  links[1].finish();
  await pending;
  assert.equal(ready, true);
});

test('current layouts, moon decoration, and unrelated or external styles remain untouched', async () => {
  const { syncPostStyles } = await import('../public/post-cards.js');
  const urls = ['/posts.css?v=20261026a', '/posts-moon.css?v=20261019a', '/scroll.css?v=20261019c', 'https://example.com/posts.css?v=old'];
  const links = urls.map(stylesheet);
  await syncPostStyles({ baseURI: 'https://poetryplease.org/posts-moon', querySelectorAll: () => links });
  assert.deepEqual(links.map(link => link.href), urls);
});

test('a shell already on a newer stylesheet is never downgraded', async () => {
  const { syncPostStyles } = await import('../public/post-cards.js');
  const urls = ['/posts-swipe.css?v=20991231-future', '/posts.css?v=20991231a'];
  const links = urls.map(stylesheet);
  await syncPostStyles({ baseURI: 'https://poetryplease.org/m', querySelectorAll: () => links });
  assert.deepEqual(links.map(link => link.href), urls);
});

test('the swipe shell and the renderer name the same stylesheet version', async () => {
  const fs = await import('node:fs');
  const shell = fs.readFileSync(new URL('../public/posts-swipe.html', import.meta.url), 'utf8');
  const shellVersion = shell.match(/posts-swipe\.css\?v=([^"]+)"/)[1];
  const { syncPostStyles } = await import('../public/post-cards.js');
  const links = [stylesheet('/posts-swipe.css?v=00000000-old')];
  syncPostStyles({ baseURI: 'https://poetryplease.org/m', querySelectorAll: () => links });
  assert.ok(links[0].href.endsWith('?v=' + shellVersion), links[0].href + ' vs ' + shellVersion);
});
