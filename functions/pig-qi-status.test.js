import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createQiStatusHandler, qiTextHash } from './pig-qi-status.js';

const candidate = (text = 'First excerpt') => ({ author: 'Poet', book: 'Book', title: 'Poem', text });
const graphic = (fields = {}) => ({ id: 'g', contentId: 'g', imageId: 'QI-g', imageType: 'QI',
  author: 'Poet', book: 'Book', title: 'Poem', sourceText: 'First excerpt',
  sourceSystem: 'weaver', sourceCompletionId: 'completed-after-may',
  imageUrl: 'https://example.com/replacement.png', ...fields });
function fixture({ graphics = [], snapshot = graphics, readGraphics, readGeneration, flagged = [] } = {}) {
  let reads = 0;
  const handle = createQiStatusHandler({
    readGeneration: readGeneration || (async () => 3), readSnapshot: async () => snapshot,
    readFlaggedIds: async () => new Set(flagged),
    readGraphics: readGraphics || (async ids => { reads += ids.length; return graphics; }), now: () => 1796745600000,
  });
  const request = async candidates => {
    const result = { code: 200 };
    await handle({ body: { candidates } }, { set() {}, status(code) { result.code = code; return this; }, json(body) { result.body = body; return this; } });
    return result;
  };
  request.reads = () => reads;
  return request;
}

test('current post-May approved import matches exact text; other excerpts of that poem stay distinct', async () => {
  const request = fixture({ graphics: [graphic()] });
  const result = await request([candidate(), candidate('Different excerpt')]);
  assert.deepEqual(result.body.rows.map(r => r.status), ['confirmed_QI', 'confirmed_no_QI']);
  assert.equal(result.body.rows[0].matches[0].imageId, 'QI-g');
  assert.equal(request.reads(), 1, 'duplicate poem candidates share the raw graphic read');
});

test('replacement graphic is read fresh under the same identity; stale snapshot text is not evidence', async () => {
  const request = fixture({ snapshot: [graphic({ sourceText: 'Old excerpt', imageUrl: 'https://example.com/old.png' })],
    graphics: [graphic()] });
  const row = (await request([candidate()])).body.rows[0];
  assert.equal(row.status, 'confirmed_QI');
  assert.equal(row.matches[0].imageUrl, 'https://example.com/replacement.png');
});

test('metadata-only legacy match, missing identity and inactive assets remain unknown', async () => {
  for (const fields of [{sourceText: ''}, {approvedAt: null, sourceCompletionId: ''}, {flagged: true},
    {catalogRetired: true}, {hidden: true}, {maintenanceDuplicateOf: 'survivor'}, {mediaStatus: 'copying'}]) {
    const result = await fixture({graphics: [graphic(fields)]})([candidate()]);
    assert.equal(result.body.rows[0].status, 'unknown', JSON.stringify(fields));
  }
  assert.equal((await fixture()([{title: 'Poem'}])).body.rows[0].status, 'unknown');
  assert.equal((await fixture({graphics: [graphic({author: ''})]})([candidate()])).body.rows[0].status, 'unknown');
  assert.equal((await fixture({graphics: [graphic()], flagged: ['qi-g']})([candidate()])).body.rows[0].status, 'unknown');
});

test('normalization preserves case and punctuation of poem text; hash-only and exact excerpt ID are supported', async () => {
  assert.equal(qiTextHash('First\n excerpt'), qiTextHash('First excerpt'));
  assert.notEqual(qiTextHash('first excerpt'), qiTextHash('First excerpt'));
  assert.notEqual(qiTextHash('First excerpt!'), qiTextHash('First excerpt'));
  const request = fixture({ graphics: [graphic()], snapshot: [graphic(), {
    imageType: 'EXC', imageId: 'exact-excerpt', ...candidate(), excerpt: 'First excerpt',
  }] });
  const result = await request([{...candidate(), text: undefined, textHash: qiTextHash('First excerpt')},
    {...candidate(), text: undefined, sourceRecordId: 'exact-excerpt'}]);
  assert.deepEqual(result.body.rows.map(r=>r.status), ['confirmed_QI','confirmed_QI']);
});

test('read errors and concurrent invalidation fail visibly without negative claims', async () => {
  const failed = await fixture({ graphics: [graphic()], readGraphics: async () => { throw new Error('offline'); } })([candidate()]);
  assert.equal(failed.code, 503); assert.equal(failed.body.rows, undefined);
  let generation = 0;
  const raced = await fixture({readGeneration: async () => ++generation})([candidate()]);
  assert.equal(raced.code, 503); assert.equal(raced.body.error, 'qi_status_changed_during_read');
});

test('known absence requires a complete current snapshot; batch and document reads are bounded', async () => {
  assert.equal((await fixture()([candidate()])).body.rows[0].status, 'confirmed_no_QI');
  assert.equal((await fixture()([])).code, 400);
  assert.equal((await fixture()(Array.from({length:51},()=>candidate()))).code, 400);
  assert.equal((await fixture()([{...candidate(),textHash:'a'.repeat(64)}])).code,400);
  const request = fixture({ graphics: Array.from({length:501},(_,i)=>graphic({id:String(i),contentId:String(i)})) });
  assert.equal((await request([candidate()])).code,422);
  assert.equal(request.reads(),0);
});

test('deleted or retitled raw records cannot inherit the snapshot metadata match', async () => {
  const result = await fixture({snapshot:[graphic()],graphics:[graphic({title:'Other poem'})]})([candidate()]);
  assert.equal(result.body.rows[0].status,'unknown');
});

test('stored document identity takes priority over a legacy contentId alias', async () => {
  const g=graphic({contentId:'legacy-alias'});
  const result=await fixture({snapshot:[g],readGraphics:async ids=>{
    assert.deepEqual(ids,['g']); return [g];
  }})([candidate()]);
  assert.equal(result.body.rows[0].status,'confirmed_QI');
});

test('protected route rejects unauthenticated callers before any content read', async () => {
  const source = readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  let route, authorized = false, reads = 0;
  const context = vm.createContext({
    createQiStatusHandler, readContentCacheMetadata: async () => ({generation: 1}),
    getAllContentCached: async options => { assert.equal(options.allowStale, false); reads++; return []; },
    getFlaggedContentIds: async () => new Set(), canonicalizeContentRecord: row => row,
    db: {}, COLLECTIONS: {graphics: 'graphics'}, getBoth: path => path,
    app: {post(path, handler) { assert.equal(path, '/pig/qi-status'); route = handler; }},
    requirePigReadAccess: async (_req,res) => { if (authorized) return {}; res.status(401).json({error:'auth'}); return null; },
  });
  vm.runInContext(source.slice(source.indexOf('const pigQiStatusHandler ='),source.indexOf('app.get(getBoth("/pig/ranked-texts")')),context);
  const response = () => ({code:200,set(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
  const denied=response(); await route({body:{candidates:[candidate()]}},denied);
  assert.equal(denied.code,401); assert.equal(reads,0);
  authorized=true;
  const allowed=response(); await route({body:{candidates:[candidate()]}},allowed);
  assert.equal(allowed.body.rows[0].status,'confirmed_no_QI'); assert.equal(reads,1);
});
