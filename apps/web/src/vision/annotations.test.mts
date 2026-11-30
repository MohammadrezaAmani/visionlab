import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  annotationState,
  changeAnnotations,
  imagePoint,
  translateBox,
  boxBetween,
} from './annotations.ts';
import { datasetFiles } from './annotation-export.ts';
import { visibleDetections, csv, type Detection } from './model.ts';
const d: Detection = {
  id: '1',
  label: 'vase',
  score: 0.6,
  box: { x: 10, y: 10, width: 20, height: 30 },
};
test('edit lifecycle preserves model evidence, unique IDs, undo redo and explicit manual provenance', () => {
  const a = annotationState([d]);
  const b = changeAnnotations(
    a,
    {
      kind: 'add',
      id: '2',
      label: 'vase',
      box: { x: 50, y: 20, width: 20, height: 30 },
    },
    100,
    100,
  );
  assert.equal(visibleDetections(b.present, 0.95, '').length, 1);
  assert.equal(b.present[1]?.score, 0);
  assert.equal(b.present[1]?.origin, 'manual');
  const c = changeAnnotations(
    b,
    {
      kind: 'update',
      id: '1',
      label: 'pot',
      box: { x: 0, y: 0, width: 25, height: 25 },
    },
    100,
    100,
  );
  assert.equal(c.present[0]?.score, 0.6);
  assert.equal(c.present[0]?.origin, 'corrected');
  assert.equal(d.label, 'vase');
  const e = changeAnnotations(c, { kind: 'undo' }, 100, 100);
  assert.deepEqual(e.present, b.present);
  assert.deepEqual(
    changeAnnotations(e, { kind: 'redo' }, 100, 100).present,
    c.present,
  );
  assert.match(csv(c.present), /2,"vase",,50,20,20,30,manual/);
  assert.throws(() =>
    changeAnnotations(
      c,
      { kind: 'add', id: '1', label: 'x', box: d.box },
      100,
      100,
    ),
  );
});
test('drag coordinates map to source; invalid boxes and labels rejected; merge and deletion reversible', () => {
  assert.deepEqual(
    imagePoint(60, 35, { left: 10, top: 10, width: 100, height: 50 }, 200, 100),
    { x: 100, y: 50 },
  );
  assert.deepEqual(boxBetween({ x: 20, y: 30 }, { x: 5, y: 10 }), {
    x: 5,
    y: 10,
    width: 15,
    height: 20,
  });
  assert.deepEqual(translateBox(d.box, 100, -100, 100, 100), {
    x: 80,
    y: 0,
    width: 20,
    height: 30,
  });
  const state = annotationState([
    d,
    { ...d, id: '2', box: { x: 20, y: 10, width: 20, height: 30 } },
  ]);
  assert.throws(() =>
    changeAnnotations(
      state,
      { kind: 'update', id: '1', label: '\n' },
      100,
      100,
    ),
  );
  assert.throws(() =>
    changeAnnotations(
      state,
      { kind: 'update', id: '1', box: { x: 101, y: 0, width: 10, height: 10 } },
      100,
      100,
    ),
  );
  const merged = changeAnnotations(
    state,
    { kind: 'merge', ids: ['1', '2'], label: 'vase' },
    100,
    100,
  );
  assert.equal(merged.present.length, 1);
  assert.equal(merged.present[0]?.box.width, 30);
  assert.equal(
    changeAnnotations(merged, { kind: 'remove', ids: ['1'] }, 100, 100).present
      .length,
    0,
  );
  assert.equal(
    changeAnnotations(merged, { kind: 'undo' }, 100, 100).present.length,
    2,
  );
});
test('dataset formats use original dimensions, stable class map, escaped XML and real normalized boxes', () => {
  const rows = [{ ...d, label: 'a<&' }],
    p = { width: 100, height: 100 },
    o = { width: 200, height: 300 };
  const y = datasetFiles('yolo', rows, 'a.png', p, o);
  assert.equal(y['classes.txt'], 'a<&\n');
  assert.equal(
    y['labels/a.txt'],
    '0 0.20000000 0.25000000 0.20000000 0.30000000\n',
  );
  const c = JSON.parse(
    datasetFiles('coco', rows, 'a.png', p, o)['a.coco.json']!,
  );
  assert.deepEqual(c.annotations[0].bbox, [20, 30, 40, 90]);
  assert.equal(c.annotations[0].area, 3600);
  assert.match(
    datasetFiles('voc', rows, 'a.png', p, o)['a.xml']!,
    /a&lt;&amp;/,
  );
  const l = JSON.parse(datasetFiles('labelme', rows, 'a.png', p, o)['a.json']!);
  assert.deepEqual(l.shapes[0].points, [
    [20, 30],
    [60, 120],
  ]);
  assert.match(
    datasetFiles('svg', rows, 'a.png', p, o)['a.svg']!,
    /viewBox="0 0 200 300"/,
  );
});
