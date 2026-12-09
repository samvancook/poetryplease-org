import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./index.js', import.meta.url), 'utf8');

function routeBody(path) {
  const start = source.indexOf(`app.get(getBoth("${path}")`);
  assert.ok(start >= 0, `route ${path} not found`);
  const end = source.indexOf('\napp.', start + 10);
  return source.slice(start, end);
}

for (const path of ['/authorProfiles/:slug', '/my/authorProfileEditorData', '/admin/authorReviewPreview']) {
  test(`${path} reads the shared content cache, not every collection`, () => {
    const body = routeBody(path);
    assert.match(body, /loadAuthorProfileContent\(\)/);
    assert.doesNotMatch(body, /getAllFrom\(/);
  });
}

test('the author content loader uses the cache and still drops flagged items', () => {
  const start = source.indexOf('async function loadAuthorProfileContent()');
  const body = source.slice(start, source.indexOf('\n}\n', start));
  assert.match(body, /getAllContentCached\(\)/);
  assert.match(body, /excludeFlaggedContent\(/);
  assert.doesNotMatch(body, /getAllFrom\(/);
});
