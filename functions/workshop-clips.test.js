import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  instructorKey, normalizeWorkshopMeta, normalizeWorkshopSchedule, isWorkshopClip, upcomingClass,
  publicWorkshopInfo, instructorPerformances, workshopBackfillFields, safeClassUrl, WORKSHOPS_PAGE_URL,
} from './workshop-clips.js';
import { classButtonText, classDateLabel } from '../public/poem-links.js';

const clips = JSON.parse(readFileSync(new URL('../imports/workshop-clips.json', import.meta.url), 'utf8'));

test('instructor keys ignore case, accents and punctuation', () => {
  assert.equal(instructorKey('Martín  Espada'), 'martin-espada');
  assert.equal(instructorKey('Phil SaintDenisSanchez'), 'phil-saintdenissanchez');
});

test('teaching notes keep known fields only and split tag lists', () => {
  const meta = normalizeWorkshopMeta({ instructor: 'Hailey Tran', craftTags: 'home; memory; ', sessionDate: 'May 21', extra: 'x' });
  assert.deepEqual(meta.craftTags, ['home', 'memory']);
  assert.equal(meta.sessionDate, '');
  assert.equal(meta.instructorKey, 'hailey-tran');
  assert.equal('extra' in meta, false);
  assert.equal(normalizeWorkshopMeta({}), null);
});

test('the class button only links to buttonpoetry.com over https', () => {
  assert.equal(safeClassUrl('https://buttonpoetry.com/products/workshops/x'), 'https://buttonpoetry.com/products/workshops/x');
  assert.equal(safeClassUrl('http://buttonpoetry.com/'), '');
  assert.equal(safeClassUrl('https://evil.example/buttonpoetry.com'), '');
});

test('a class that already happened is not offered', () => {
  const schedule = normalizeWorkshopSchedule([{ instructor: 'Adrienne Novy', date: '2027-01-28', title: 'Lost Weekend' }]);
  assert.equal(upcomingClass(schedule, 'adrienne-novy', '2026-12-02').title, 'Lost Weekend');
  assert.equal(upcomingClass(schedule, 'adrienne-novy', '2027-01-28').title, 'Lost Weekend');
  assert.equal(upcomingClass(schedule, 'adrienne-novy', '2027-01-29'), null);
  const info = publicWorkshopInfo({ workshop: { instructor: 'Adrienne Novy', studentCheck: 'FLAG' } }, { schedule, today: '2027-02-01' });
  assert.equal(info.nextClass, null);
  assert.equal(info.classUrl, WORKSHOPS_PAGE_URL);
  assert.equal('studentCheck' in info, false, 'internal review notes stay private');
  assert.equal(classButtonText(info), 'See upcoming Button workshops ↗');
  assert.equal(classButtonText({ ...info, nextClass: { date: '2027-01-28' } }), 'Take a class with Adrienne Novy ↗');
  assert.equal(classDateLabel('2027-01-28'), 'Thu, Jan 28');
});

test('workshop clips are recognised by type, lane or the old catalog names', () => {
  assert.equal(isWorkshopClip({ contentType: 'workshop_clip' }), true);
  assert.equal(isWorkshopClip({ sourceEvent: 'Workshop Clips' }), true);
  assert.equal(isWorkshopClip({ eventReleaseCatalog: '2025 Vertical Workshop Excerpts' }), true);
  assert.equal(isWorkshopClip({ id: 'NCM-INT-NONPROFIT-EQUITY-STATEMENT-WALKS-INTO-A-SUMMER-2020-WRITING-WORKSHOP' }), false);
});

test('performance links skip workshop clips and other poets', () => {
  const all = [
    { author: 'Neil Hilborn', imageType: 'VV', title: 'OCD', socialViews: 9 },
    { author: 'Neil Hilborn', imageType: 'YT', title: 'Joey', socialViews: 20 },
    { author: 'Neil Hilborn', imageType: 'VV', title: 'Clip', sourceEvent: 'Workshop Clips', socialViews: 99 },
    { author: 'Neil Hilborn', imageType: 'QI', title: 'Graphic', socialViews: 99 },
    { author: 'Someone Else', imageType: 'VV', title: 'Other', socialViews: 99 },
  ];
  assert.deepEqual(instructorPerformances({ author: 'Neil Hilborn' }, all).map((v) => v.title), ['Joey', 'OCD']);
});

test('a backfill only sets workshop fields', () => {
  const fields = workshopBackfillFields({ workshop: { instructor: 'Aly Acevedo' }, bookRelation: 'related', title: 'ignored' });
  assert.deepEqual(Object.keys(fields).sort(), ['bookRelation', 'contentType', 'sourceEvent', 'sourceEventLabel', 'workshop']);
  assert.throws(() => workshopBackfillFields({}), /missing_workshop_meta/);
});

test('imports/workshop-clips.json is complete and has no duplicates', () => {
  assert.equal(clips.backfill.length, 26);
  assert.equal(clips.import.items.length, 94);
  const drive = [...clips.backfill.map((c) => c.sourceDriveFileId), ...clips.import.items.map((c) => c.sourceDriveFileId)];
  assert.equal(new Set(drive).size, drive.length);
  assert.equal(drive.includes('1rRJQim9zQRdIzA8vO67M-hbbKW3w9zgT'), false, 'the likely duplicate stays out');
  for (const item of clips.import.items) {
    assert.equal(item.contentType, 'workshop_clip');
    assert.equal(item.sourceEvent, 'Workshop Clips');
    assert.equal(item.docId, `WORKSHOP-${item.sourceDriveFileId}`);
    assert.ok(normalizeWorkshopMeta(item.workshop)?.lessonSummary, item.docId);
    assert.ok(item.title && item.author && item.driveLink.includes(item.sourceDriveFileId));
  }
  for (const update of clips.backfill) assert.ok(workshopBackfillFields(update).workshop.lessonSummary, update.docId);
  assert.equal(Object.keys(normalizeWorkshopSchedule(clips.schedule)).length, clips.schedule.length);
});

test('poemContent returns workshop info and performances for workshop clips', () => {
  const source = readFileSync(new URL('./index.js', import.meta.url), 'utf8');
  assert.match(source, /isWorkshopClip\(item\)\s*\?\s*publicWorkshopInfo\(item/);
  assert.match(source, /performances: instructorPerformances\(item, all\)\.map\(mapToArr\)/);
});

test('teaching notes carry the catalog performer key and drop anything else', () => {
  assert.equal(normalizeWorkshopMeta({ instructor: 'Adrienne Novy', performerKey: 'bpf-00048' }).performerKey, 'BPF-00048');
  assert.equal(normalizeWorkshopMeta({ instructor: 'Adrienne Novy', performerKey: 'BPP-00048' }).performerKey, '');
  assert.equal(normalizeWorkshopMeta({ instructor: 'Adrienne Novy' }).performerKey, '');
});

test('every clip in the import file has a performer key from the catalog crosswalk', () => {
  const all = [...clips.backfill, ...clips.import.items];
  assert.equal(all.length, 120);
  for (const clip of all) assert.match(clip.workshop.performerKey, /^BPF-\d{5}$/, clip.docId);
});
