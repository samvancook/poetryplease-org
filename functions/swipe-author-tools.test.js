// Author Toolkit: Swipe's author tools (public/swipe-author-tools.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

globalThis.location ??= { href: 'https://poetryplease.org/m' };
const load = () => import(pathToFileURL(path.join(__dirname, '..', 'public', 'swipe-author-tools.js')).href);

test('only graphics can be downloaded', async () => {
  const { downloadableUrl } = await load();
  const img = 'https://firebasestorage.googleapis.com/v0/b/poetry-please.firebasestorage.app/o/content-library%2Fgraphics%2Fa.jpg?alt=media';
  assert.equal(downloadableUrl({ author: 'Poet', type: 'QI', mediaUrl: img }), img);
  assert.equal(downloadableUrl({ author: 'Poet', type: 'EXC', mediaUrl: img }), '');
  assert.equal(downloadableUrl({ author: 'Poet', type: 'INT', mediaUrl: 'https://x.test/a.mp4' }), '');
  assert.equal(downloadableUrl({ author: '', type: 'QI', mediaUrl: img }), '');
  assert.equal(downloadableUrl({ author: 'Poet', type: 'QI', mediaUrl: 'javascript:alert(1)' }), '');
});

test('sign-in problems read plainly and a reset never says whether an account exists', async () => {
  const { emailSignInProblem } = await load();
  assert.match(emailSignInProblem({ code: 'auth/invalid-credential' }), /did not match/);
  assert.match(emailSignInProblem({ code: 'auth/user-not-found' }, { reset: true }), /If that email has an account/);
  assert.match(emailSignInProblem({ code: 'auth/too-many-requests' }), /wait a few minutes/);
});

test('Swipe loads the author tools outside its startup imports', () => {
  const scroll = fs.readFileSync(path.join(__dirname, '..', 'public', 'scroll.js'), 'utf8');
  assert.doesNotMatch(scroll, /^import .*swipe-author-tools/m);
  assert.match(scroll, /import\(new URL\('\.\/swipe-author-tools\.js', import\.meta\.url\)\.href\)/);
});
