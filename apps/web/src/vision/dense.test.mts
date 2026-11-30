import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  planTiles,
  planScan,
  projectTile,
  mergeTiles,
  detectTiles,
  canUseWholeImage,
  restoreTileSize,
  tileInputSize,
  planRecoveryViews,
  restoreRecoveryView,
  type RecoveryView,
} from './dense.ts';
import type { Detection, FrameResult } from './model.ts';
const d = (
  x: number,
  y: number,
  w = 20,
  h = 20,
  label = 'sheep',
  score = 0.8,
): Detection => ({ id: '1', label, score, box: { x, y, width: w, height: h } });
test('native square, wide, portrait and tiny images are fully covered without out of bounds crops', () => {
  for (const [w, h] of [
    [500, 500],
    [4000, 100],
    [100, 4000],
    [2, 3],
    [641, 419],
  ] as const) {
    const tiles = planTiles(w, h, 5);
    assert.ok(tiles.length <= 36);
    for (const a of tiles)
      assert.ok(
        a.x >= 0 && a.y >= 0 && a.x + a.width <= w && a.y + a.height <= h,
      );
    for (let y = 0; y < h; y += Math.max(1, Math.floor(h / 19)))
      for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 19)))
        assert.ok(
          tiles.some(
            (a) =>
              x >= a.x && x < a.x + a.width && y >= a.y && y < a.y + a.height,
          ),
        );
  }
  assert.deepEqual(planTiles(100, 200, 1), [
    { x: 0, y: 0, width: 100, height: 200 },
  ]);
  assert.throws(() => planTiles(10, 10, 0));
});
test('maps tile coordinates independently of preview size and retains distinct neighbors', () => {
  const a = projectTile(
    [d(80, 40), d(110, 40)],
    { x: 0, y: 0, width: 150, height: 150 },
    0,
    300,
    300,
    600,
    300,
  );
  const b = projectTile(
    [d(10, 40), d(40, 40), d(10, 40, 20, 20, 'dog')],
    { x: 70, y: 0, width: 150, height: 150 },
    1,
    300,
    300,
    600,
    300,
  );
  const merged = mergeTiles([...a, ...b]);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged[0]?.box, { x: 160, y: 40, width: 40, height: 20 });
  assert.equal(new Set(merged.map((x) => x.id)).size, 3);
});
test('prefers complete detection to overlapping clipped detection, not distinct small neighbors', () => {
  const a = projectTile(
    [d(80, 10, 20, 20)],
    { x: 0, y: 0, width: 100, height: 100 },
    0,
    200,
    100,
    200,
    100,
  );
  const b = projectTile(
    [d(20, 10, 25, 20), d(46, 10, 20, 20)],
    { x: 60, y: 0, width: 100, height: 100 },
    1,
    200,
    100,
    200,
    100,
  );
  const result = mergeTiles([...a, ...b]);
  assert.equal(result.length, 2);
  assert.equal(result[0]?.box.width, 25);
});
test('runs every tile sequentially, aggregates timings, and returns only merged final detections', async () => {
  let calls = 0;
  const progress: number[] = [];
  const result = await detectTiles({
    width: 500,
    height: 500,
    outputWidth: 250,
    outputHeight: 250,
    grid: 5,
    isCancelled: () => false,
    onProgress: (n) => progress.push(n),
    detect: async (tile) => {
      calls++;
      return {
        width: tile.width,
        height: tile.height,
        detections: [d(10, 10, 8, 8)],
        inferenceMs: 2,
        backend: 'CPU',
        execution: 'worker',
      } satisfies FrameResult;
    },
  });
  assert.equal(calls, 25);
  assert.equal(result.detections.length, 25);
  assert.equal(result.inferenceMs, 50);
  assert.deepEqual(
    progress,
    Array.from({ length: 26 }, (_, i) => i),
  );
  assert.equal(result.width, 250);
});
test('cancellation stops before another crop and rejects partial analysis', async () => {
  let calls = 0;
  await assert.rejects(
    detectTiles({
      width: 500,
      height: 500,
      outputWidth: 250,
      outputHeight: 250,
      grid: 5,
      isCancelled: () => calls > 0,
      onProgress: () => {},
      detect: async (tile) => {
        calls++;
        return {
          width: tile.width,
          height: tile.height,
          detections: [],
          inferenceMs: 2,
          backend: 'CPU',
          execution: 'worker',
        };
      },
    }),
    { name: 'AbortError' },
  );
  assert.equal(calls, 1);
});
test('counter removes conflicting labels only for near-identical boxes; detection keeps classes and nearby objects', () => {
  const a = projectTile(
    [
      d(20, 20, 20, 20, 'sheep', 0.8),
      d(21, 20, 20, 20, 'dog', 0.7),
      d(33, 20, 20, 20, 'dog', 0.9),
    ],
    { x: 0, y: 0, width: 100, height: 100 },
    0,
    100,
    100,
    100,
    100,
  );
  assert.equal(mergeTiles(a).length, 3);
  const merged = mergeTiles(a, true);
  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((x) => x.label),
    ['dog', 'sheep'],
  );
});
test('lower confidence intact box cannot suppress a stronger crop-edge detection', () => {
  const tile = { x: 0, y: 0, width: 100, height: 100 };
  const a = projectTile(
    [d(80, 10, 20, 20, 'sheep', 0.9)],
    tile,
    0,
    200,
    100,
    200,
    100,
  );
  const b = projectTile(
    [d(20, 10, 20, 20, 'sheep', 0.1)],
    { ...tile, x: 60 },
    1,
    200,
    100,
    200,
    100,
  );
  assert.equal(mergeTiles([...a, ...b])[0]?.score, 0.9);
});
test('cap tile transfer at model input size, restore coordinates before global projection', () => {
  const tile = { x: 100, y: 200, width: 2000, height: 1000 };
  assert.deepEqual(tileInputSize(tile, 640), { width: 640, height: 320 });
  const result = restoreTileSize(
    {
      width: 640,
      height: 320,
      detections: [d(32, 64, 32, 32)],
      inferenceMs: 1,
      backend: 'CPU',
      execution: 'worker',
    },
    tile,
  );
  assert.equal(result.width, 2000);
  assert.deepEqual(result.detections[0]?.box, {
    x: 100,
    y: 200,
    width: 100,
    height: 100,
  });
  assert.deepEqual(tileInputSize({ x: 0, y: 0, width: 80, height: 60 }, 640), {
    width: 80,
    height: 60,
  });
});

test('multiscale plan keeps global context, medium slices and fine slices without repeating tiny crops', () => {
  assert.deepEqual(planScan(500, 500, 1), [
    { x: 0, y: 0, width: 500, height: 500 },
  ]);
  const tiles = planScan(500, 500, 3);
  assert.equal(tiles.length, 14);
  assert.deepEqual(tiles[0], { x: 0, y: 0, width: 500, height: 500 });
  assert.equal(
    tiles.filter((t) => t.width === 286 && t.height === 286).length,
    4,
  );
  assert.equal(
    tiles.filter((t) => t.width === 200 && t.height === 200).length,
    9,
  );
  const tiny = planScan(1, 1, 8);
  assert.equal(tiny.length, 1);
});
test('multiscale inference recovers a large object missed by fine crops and merges duplicates', async () => {
  const result = await detectTiles({
    width: 500,
    height: 500,
    outputWidth: 500,
    outputHeight: 500,
    grid: 3,
    multiScale: true,
    isCancelled: () => false,
    onProgress: () => {},
    detect: async (tile) => {
      const world = [
        d(100, 100, 30, 30, 'sheep', 0.7),
        ...(tile.width === 500 ? [d(210, 400, 50, 70, 'sheep', 0.6)] : []),
      ];
      const detections = world
        .filter(
          (r) =>
            r.box.x >= tile.x &&
            r.box.y >= tile.y &&
            r.box.x + r.box.width <= tile.x + tile.width &&
            r.box.y + r.box.height <= tile.y + tile.height,
        )
        .map((r) => ({
          ...r,
          box: { ...r.box, x: r.box.x - tile.x, y: r.box.y - tile.y },
        }));
      return {
        width: tile.width,
        height: tile.height,
        detections,
        inferenceMs: 1,
        backend: 'GPU',
        execution: 'worker',
      };
    },
  });
  assert.equal(result.tiles, 14);
  assert.equal(result.inferenceMs, 14);
  assert.equal(result.detections.length, 2);
  assert.ok(result.detections.some((r) => r.box.y === 400));
});
test('rounded cross-scale boxes merge when centers agree, nearby distinct objects remain', () => {
  const a = { ...d(100, 100, 40, 40), tile: 0, clipped: false };
  const b = { ...d(90, 90, 60, 60, 'sheep', 0.7), tile: 1, clipped: false };
  const c = { ...d(121, 100, 40, 40, 'sheep', 0.65), tile: 2, clipped: false };
  assert.equal(mergeTiles([a, b, c]).length, 2);
});

test('counter suppresses a centered cross-class duplicate and an off-center cut fragment of a complete object', () => {
  const complete = {
    ...d(100, 100, 80, 80, 'sports ball', 0.85),
    tile: 0,
    clipped: false,
  };
  const duplicate = {
    ...d(107, 108, 68, 65, 'cake', 0.7),
    tile: 1,
    clipped: false,
  };
  const fragment = {
    ...d(100, 100, 32, 70, 'donut', 0.72),
    tile: 2,
    clipped: true,
  };
  const neighbor = {
    ...d(174, 100, 80, 80, 'sports ball', 0.8),
    tile: 2,
    clipped: false,
  };
  const result = mergeTiles([complete, duplicate, fragment, neighbor], true);
  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map((r) => r.label),
    ['sports ball', 'sports ball'],
  );
  assert.equal(
    mergeTiles([complete, duplicate, fragment, neighbor], false).length,
    4,
  );
});
test('counter does not count a weak enclosing proposal over several separately detected objects', () => {
  const whole = {
    ...d(0, 0, 300, 300, 'banana', 0.12),
    tile: 0,
    clipped: false,
  };
  const objects = [
    d(30, 40, 45, 40, 'sheep', 0.35),
    d(100, 100, 40, 45, 'sheep', 0.6),
    d(200, 180, 40, 40, 'sheep', 0.4),
  ].map((r, i) => ({ ...r, tile: i + 1, clipped: false }));
  assert.equal(mergeTiles([whole, ...objects], true).length, 3);
  assert.equal(mergeTiles([whole, ...objects], false).length, 4);
  assert.equal(mergeTiles([whole, objects[0]!], true).length, 2);
  assert.equal(
    mergeTiles([{ ...whole, score: 0.95 }, ...objects], true).length,
    4,
  );
});
test('counter preserves close distinct objects, nested objects of different sizes and unmatched cut detections', () => {
  const a = { ...d(0, 0, 80, 80, 'vase', 0.8), tile: 0, clipped: false };
  const b = { ...d(48, 0, 80, 80, 'vase', 0.75), tile: 1, clipped: false };
  const c = { ...d(33, 33, 10, 10, 'spoon', 0.7), tile: 2, clipped: false };
  const cut = { ...d(140, 10, 15, 20, 'vase', 0.5), tile: 3, clipped: true };
  assert.equal(mergeTiles([a, b, c, cut], true).length, 4);
});
test('same-class centered duplicates inside a single tile are reconciled in counter only', () => {
  const a = { ...d(100, 100, 80, 80, 'vase', 0.8), tile: 0, clipped: false };
  const b = { ...d(110, 110, 60, 60, 'vase', 0.6), tile: 0, clipped: false };
  assert.equal(mergeTiles([a, b], true).length, 1);
  assert.equal(mergeTiles([a, b], false).length, 2);
});

test('counter integration: tiled predictions with overlapping parts and competing labels yield one result per instance', async () => {
  // Synthetic detector-output fixture only, not a benchmark of real neural inference.
  const world = [
    d(72, 72, 40, 40, 'sports ball', 0.9),
    d(122, 72, 40, 40, 'sports ball', 0.85),
    d(172, 72, 40, 40, 'sports ball', 0.8),
  ];
  const result = await detectTiles({
    width: 300,
    height: 200,
    outputWidth: 600,
    outputHeight: 400,
    grid: 3,
    multiScale: true,
    classAgnostic: true,
    isCancelled: () => false,
    onProgress: () => {},
    detect: async (tile) => {
      const detections: Detection[] = [];
      for (const r of world) {
        const b = r.box,
          x = Math.max(b.x, tile.x),
          y = Math.max(b.y, tile.y),
          right = Math.min(b.x + b.width, tile.x + tile.width),
          bottom = Math.min(b.y + b.height, tile.y + tile.height);
        if (right - x < 10 || bottom - y < 10) continue;
        const full = right - x === b.width && bottom - y === b.height;
        detections.push({
          ...r,
          label: full ? r.label : 'cake',
          score: full ? r.score : 0.25,
          box: {
            x: x - tile.x,
            y: y - tile.y,
            width: right - x,
            height: bottom - y,
          },
        });
        if (full && tile.width < 300)
          detections.push({
            ...r,
            label: 'donut',
            score: 0.35,
            box: {
              x: x - tile.x + 5,
              y: y - tile.y + 5,
              width: 30,
              height: 30,
            },
          });
      }
      if (tile.width === 300) detections.push(d(0, 0, 300, 200, 'apple', 0.1));
      return {
        width: tile.width,
        height: tile.height,
        detections,
        inferenceMs: 1,
        backend: 'CPU',
        execution: 'worker',
      };
    },
  });
  assert.equal(result.detections.length, 3);
  assert.ok(result.detections.every((r) => r.label === 'sports ball'));
  assert.equal(result.width, 600);
});

test('counter rejects a thin slice-only bridge across two independently visible objects', () => {
  const frame = { x: 0, y: 0, width: 320, height: 240 };
  const anchors = projectTile(
    [
      d(50, 50, 80, 80, 'sports ball', 0.84),
      d(126, 50, 80, 80, 'sports ball', 0.8),
    ],
    frame,
    0,
    320,
    240,
    320,
    240,
    true,
  );
  // A crop straddles two neighboring balls; the model returns their touching sides as one narrow object.
  const bridge = projectTile(
    [d(0, 50, 38, 76, 'sports ball', 0.42)],
    { x: 111, y: 0, width: 160, height: 160 },
    1,
    320,
    240,
    320,
    240,
    true,
  );
  assert.equal(mergeTiles([...anchors, ...bridge], true).length, 2);
  assert.equal(mergeTiles([...anchors, ...bridge], false).length, 3);
});
test('counter keeps independently supported small overlapping objects and unsupported isolated crops', () => {
  const frame = { x: 0, y: 0, width: 320, height: 240 };
  const anchors = projectTile(
    [
      d(50, 50, 80, 80, 'sports ball', 0.84),
      d(126, 50, 80, 80, 'sports ball', 0.8),
      d(111, 50, 38, 76, 'sports ball', 0.55),
    ],
    frame,
    0,
    320,
    240,
    320,
    240,
    true,
  );
  const crop = projectTile(
    [
      d(0, 50, 38, 76, 'sports ball', 0.42),
      d(130, 100, 20, 20, 'sports ball', 0.45),
    ],
    { x: 111, y: 0, width: 160, height: 160 },
    1,
    320,
    240,
    320,
    240,
    true,
  );
  assert.equal(mergeTiles([...anchors, ...crop], true).length, 4);
});
test('counter keeps a different-class overlapping object, and does not discard an intact equal-size neighbor', () => {
  const frame = { x: 0, y: 0, width: 320, height: 240 };
  const anchors = projectTile(
    [
      d(50, 50, 80, 80, 'sports ball', 0.84),
      d(126, 50, 80, 80, 'sports ball', 0.8),
    ],
    frame,
    0,
    320,
    240,
    320,
    240,
    true,
  );
  const crop = projectTile(
    [
      d(0, 50, 38, 76, 'tennis racket', 0.42),
      d(40, 100, 80, 80, 'sports ball', 0.45),
    ],
    { x: 111, y: 0, width: 180, height: 220 },
    1,
    320,
    240,
    320,
    240,
    true,
  );
  assert.equal(mergeTiles([...anchors, ...crop], true).length, 4);
});
test('counter prefers intact whole-image evidence over a stronger incomplete slice of the same instance', () => {
  const a = projectTile(
    [d(50, 50, 80, 80, 'sports ball', 0.65)],
    { x: 0, y: 0, width: 320, height: 240 },
    0,
    320,
    240,
    320,
    240,
    true,
  );
  const b = projectTile(
    [d(0, 50, 39, 80, 'sports ball', 0.82)],
    { x: 91, y: 0, width: 160, height: 160 },
    1,
    320,
    240,
    320,
    240,
    true,
  );
  const result = mergeTiles([...a, ...b], true);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0]?.box, a[0]?.box);
});

test('counter scan retains raw projected proposals and their source tiles for local JSON diagnostics', async () => {
  const result = await detectTiles({
    width: 320,
    height: 240,
    outputWidth: 640,
    outputHeight: 480,
    grid: 3,
    multiScale: true,
    classAgnostic: true,
    isCancelled: () => false,
    onProgress: () => {},
    detect: async (tile) => ({
      width: tile.width,
      height: tile.height,
      detections:
        tile.width === 320
          ? [
              d(50, 50, 80, 80, 'sports ball', 0.84),
              d(126, 50, 80, 80, 'sports ball', 0.8),
            ]
          : [],
      inferenceMs: 1,
      backend: 'CPU',
      execution: 'worker',
    }),
  });
  assert.equal(result.detections.length, 2);
  const scan = result.counterScan!;
  assert.equal(scan.sourceWidth, 320);
  assert.equal(scan.sourceHeight, 240);
  assert.equal(scan.tiles.length, result.tiles);
  assert.equal(scan.proposals.length, 2);
  assert.ok(
    scan.proposals.every((r) => r.whole && !r.nearSeam && r.tile === 0),
  );
  assert.deepEqual(scan.proposals[0]?.box, {
    x: 100,
    y: 100,
    width: 160,
    height: 160,
  });
  assert.ok(!('whole' in result.detections[0]!));
});

// Synthetic proposal fixtures, not neural-inference benchmarks. Use a variable scene
// size and object count to test the scan selection contract rather than a magic total.
function uniformScene(count: number, size: number) {
  return Array.from({ length: count }, (_, i) =>
    d(
      20 + (i % 5) * 90,
      20 + Math.floor(i / 5) * 90,
      size,
      size,
      'sports ball',
      0.8,
    ),
  );
}
test('adaptive sizing uses model input pixels and rejects small, mixed, weak or sparse evidence', () => {
  const large = uniformScene(19, 80);
  assert.equal(canUseWholeImage(large, 500, 500, 448, 0.25), true);
  assert.equal(
    canUseWholeImage(
      large.map((r) => ({
        ...r,
        box: {
          x: r.box.x * 2,
          y: r.box.y * 2,
          width: r.box.width * 2,
          height: r.box.height * 2,
        },
      })),
      1000,
      1000,
      448,
      0.25,
    ),
    true,
  );
  assert.equal(
    canUseWholeImage(uniformScene(19, 20), 500, 500, 448, 0.25),
    false,
  );
  assert.equal(
    canUseWholeImage(
      [...large, d(450, 450, 10, 10, 'sheep', 0.6)],
      500,
      500,
      448,
      0.25,
    ),
    false,
  );
  assert.equal(
    canUseWholeImage(
      [...large, d(450, 450, 10, 10, 'sheep', 0.2)],
      500,
      500,
      448,
      0.25,
    ),
    false,
  );
  assert.equal(
    canUseWholeImage(
      large.map((r) => ({ ...r, score: 0.28 })),
      500,
      500,
      448,
      0.25,
    ),
    false,
  );
  assert.equal(canUseWholeImage(large.slice(0, 3), 500, 500, 448, 0.25), false);
  assert.equal(canUseWholeImage([], 500, 500, 448, 0.25), false);
});
test('adaptive runner stops after a well-resolved whole frame and reports only executed tiles', async () => {
  for (const count of [7, 19, 24]) {
    let calls = 0;
    const progress: number[][] = [];
    const result = await detectTiles({
      width: 500,
      height: 500,
      outputWidth: 250,
      outputHeight: 250,
      grid: 3,
      multiScale: true,
      classAgnostic: true,
      adaptive: { inputEdge: 448, threshold: 0.25 },
      isCancelled: () => false,
      onProgress: (n, total) => progress.push([n, total]),
      detect: async (tile) => {
        calls++;
        return {
          width: tile.width,
          height: tile.height,
          detections: uniformScene(count, 80),
          inferenceMs: 2,
          backend: 'CPU',
          execution: 'worker',
        };
      },
    });
    assert.equal(calls, 1);
    assert.equal(result.detections.length, count);
    assert.equal(result.tiles, 1);
    assert.equal(result.counterScan?.decision, 'whole');
    assert.equal(result.counterScan?.tiles.length, 1);
    assert.deepEqual(progress, [
      [0, 1],
      [1, 1],
    ]);
  }
});
test('adaptive runner scans all scales for small or absent objects, and explicit modes stay explicit', async () => {
  for (const adaptive of [undefined, { inputEdge: 448, threshold: 0.25 }]) {
    let calls = 0;
    const result = await detectTiles({
      width: 500,
      height: 500,
      outputWidth: 500,
      outputHeight: 500,
      grid: 3,
      multiScale: true,
      classAgnostic: true,
      adaptive,
      isCancelled: () => false,
      onProgress: () => {},
      detect: async (tile) => {
        calls++;
        return {
          width: tile.width,
          height: tile.height,
          detections: tile.width === 500 ? uniformScene(7, 20) : [],
          inferenceMs: 1,
          backend: 'CPU',
          execution: 'worker',
        };
      },
    });
    assert.equal(calls, 14);
    assert.equal(
      result.counterScan?.decision,
      adaptive ? 'multiscale' : 'explicit',
    );
    assert.equal(result.tiles, 14);
    assert.equal(result.detections.length, 7);
  }
});
test('adaptive runner does not publish results when cancelled after the full pass', async () => {
  let calls = 0;
  await assert.rejects(
    detectTiles({
      width: 500,
      height: 500,
      outputWidth: 500,
      outputHeight: 500,
      grid: 3,
      multiScale: true,
      classAgnostic: true,
      adaptive: { inputEdge: 448, threshold: 0.25 },
      isCancelled: () => calls > 0,
      onProgress: () => {},
      detect: async (tile) => {
        calls++;
        return {
          width: tile.width,
          height: tile.height,
          detections: uniformScene(19, 80),
          inferenceMs: 1,
          backend: 'CPU',
          execution: 'worker',
        };
      },
    }),
    { name: 'AbortError' },
  );
  assert.equal(calls, 1);
});

// Geometry-only detector fixtures. The production runtime supplies neural predictions.
test('padded recovery scans all four image edges, not only the top or left', () => {
  for (const [w, h] of [
    [641, 419],
    [419, 641],
    [1, 1],
    [2000, 200],
    [200, 2000],
  ] as const) {
    const views = planRecoveryViews(w, h, 4);
    for (const [x, y] of [
      [0, 0],
      [w - 1, 0],
      [0, h - 1],
      [w - 1, h - 1],
    ] as const) {
      const v = views.find(
        (v) =>
          x >= v.tile.x &&
          x < v.tile.x + v.tile.width &&
          y >= v.tile.y &&
          y < v.tile.y + v.tile.height,
      )!;
      assert.ok(v);
      assert.ok(x === 0 ? v.left > 0 : v.right > 0);
      assert.ok(y === 0 ? v.top > 0 : v.bottom > 0);
    }
    assert.ok(
      views.every(
        (v) =>
          v.tile.x >= 0 &&
          v.tile.y >= 0 &&
          v.tile.x + v.tile.width <= w &&
          v.tile.y + v.tile.height <= h,
      ),
    );
  }
});
test('recovery inverts rotation and independent input scaling, clips outer edges and rejects padding-only boxes', () => {
  const view = planRecoveryViews(900, 700, 3).at(-1)!;
  const expected = d(view.tile.width - 32, view.tile.height - 40, 32, 40);
  const raw = toRotatedFixture(expected, view, 320, 240);
  const result = restoreRecoveryView(
    {
      width: 320,
      height: 240,
      detections: [raw, d(0, 0, 1, 1)],
      inferenceMs: 2,
      backend: 'CPU',
      execution: 'worker',
    },
    view,
  );
  assert.equal(result.detections.length, 1);
  for (const k of ['x', 'y', 'width', 'height'] as const)
    assert.ok(
      Math.abs(result.detections[0]!.box[k] - expected.box[k]) < 1e-7,
      k,
    );
});
function toRotatedFixture(
  row: Detection,
  v: RecoveryView,
  w: number,
  h: number,
): Detection {
  const b = row.box;
  return {
    ...row,
    box: {
      x: ((v.width - v.left - b.x - b.width) * w) / v.width,
      y: ((v.height - v.top - b.y - b.height) * h) / v.height,
      width: (b.width * w) / v.width,
      height: (b.height * h) / v.height,
    },
  };
}
test('recovery uses the actual alternate views, restores lower/corner detections and retains earlier detections without double-counting', async () => {
  const world = [
    d(20, 20, 22, 22),
    d(480, 30, 20, 20),
    d(2, 475, 22, 22),
    d(477, 478, 23, 22),
    d(230, 465, 23, 25),
  ];
  let recoveryCalls = 0;
  const progress: number[][] = [];
  const run = await detectTiles({
    width: 500,
    height: 500,
    outputWidth: 300,
    outputHeight: 300,
    grid: 3,
    multiScale: true,
    classAgnostic: true,
    recovery: { inputEdge: 640, threshold: 0.25 },
    isCancelled: () => false,
    onProgress: (n, total) => progress.push([n, total]),
    detect: async (tile, view) => {
      if (view) recoveryCalls++;
      const detections = (view ? world : world.slice(0, 2))
        .filter(
          (r) =>
            r.box.x >= tile.x &&
            r.box.y >= tile.y &&
            r.box.x + r.box.width <= tile.x + tile.width &&
            r.box.y + r.box.height <= tile.y + tile.height,
        )
        .map((r) => ({
          ...r,
          box: { ...r.box, x: r.box.x - tile.x, y: r.box.y - tile.y },
        }));
      // Mirrors the real caller's contract: result is restored before projection.
      if (view)
        return restoreRecoveryView(
          {
            width: 320,
            height: 240,
            detections: detections.map((r) =>
              toRotatedFixture(r, view, 320, 240),
            ),
            inferenceMs: 2,
            backend: 'CPU',
            execution: 'worker',
          },
          view,
        );
      return {
        width: tile.width,
        height: tile.height,
        detections,
        inferenceMs: 1,
        backend: 'CPU',
        execution: 'worker',
      };
    },
  });
  assert.ok(recoveryCalls > 0);
  assert.equal(run.detections.length, world.length);
  assert.equal(run.counterScan?.recoveryPasses?.length, recoveryCalls);
  assert.equal(run.tiles, 14 + recoveryCalls);
  assert.equal(run.inferenceMs, 14 + 2 * recoveryCalls);
  assert.deepEqual(progress.at(-1), [run.tiles, run.tiles]);
  assert.ok(
    run.detections.some(
      (r) => r.box.x + r.box.width > 299.9 && r.box.y + r.box.height > 299.9,
    ),
  );
  assert.ok(run.detections.some((r) => r.box.x < 2 && r.box.y > 280));
});
test('no recovery cost for explicit whole-image scan or well-resolved large objects', async () => {
  for (const grid of [1, 3]) {
    let recoveryCalls = 0;
    const result = await detectTiles({
      width: 500,
      height: 500,
      outputWidth: 500,
      outputHeight: 500,
      grid,
      multiScale: true,
      classAgnostic: true,
      recovery: { inputEdge: 640, threshold: 0.25 },
      isCancelled: () => false,
      onProgress: () => {},
      detect: async (tile, view) => {
        if (view) recoveryCalls++;
        return {
          width: tile.width,
          height: tile.height,
          detections: tile.width === 500 ? uniformScene(19, 80) : [],
          inferenceMs: 1,
          backend: 'CPU',
          execution: 'worker',
        };
      },
    });
    assert.equal(recoveryCalls, 0);
    assert.equal(result.detections.length, 19);
  }
});

// Regression fixtures for elongated objects observed at several scales. These are
// synthetic boxes, not predictions measured on the user's original photograph.
test('counter suppresses internal same-class part when a complete vase is independently observed', () => {
  const frame = { x: 0, y: 0, width: 600, height: 600 };
  const a = projectTile(
    [d(80, 100, 90, 200, 'vase', 0.88)],
    frame,
    0,
    600,
    600,
    600,
    600,
    true,
  );
  const tile = { x: 40, y: 60, width: 300, height: 320 };
  const b = projectTile(
    [d(40, 40, 90, 200, 'vase', 0.85)],
    tile,
    1,
    600,
    600,
    600,
    600,
    true,
  );
  const c = projectTile(
    [d(40, 155, 90, 85, 'vase', 0.65)],
    tile,
    2,
    600,
    600,
    600,
    600,
    true,
  );
  assert.equal(c[0]?.nearSeam, false);
  assert.equal(mergeTiles([...a, ...b, ...c], true).length, 1);
  assert.equal(mergeTiles([...a, ...b, ...c], false).length, 2);
});
test('counter can reconcile partial regional proposals without whole-image detections', () => {
  const a = { ...d(80, 100, 90, 200, 'vase', 0.88), tile: 1, clipped: false };
  const b = { ...d(82, 102, 88, 196, 'vase', 0.82), tile: 2, clipped: false };
  const part = { ...d(85, 100, 76, 100, 'vase', 0.6), tile: 3, clipped: false };
  const independent = {
    ...d(165, 180, 35, 90, 'vase', 0.55),
    tile: 3,
    clipped: false,
  };
  const result = mergeTiles([a, b, part, independent], true);
  assert.equal(result.length, 2);
  assert.ok(result.some((r) => r.box.x === 165));
});
test('counter keeps independently observed nested or adjacent objects, including different classes', () => {
  const full = {
    ...d(80, 100, 90, 200, 'vase', 0.88),
    tile: 0,
    clipped: false,
    whole: true,
  };
  const small = {
    ...d(87, 180, 65, 90, 'vase', 0.65),
    tile: 1,
    clipped: false,
  };
  const confirmation = { ...small, tile: 2, score: 0.62 };
  const other = { ...small, label: 'spoon', tile: 3, score: 0.64 };
  const adjacent = {
    ...d(152, 180, 35, 90, 'vase', 0.6),
    tile: 4,
    clipped: false,
  };
  assert.equal(
    mergeTiles([full, small, confirmation, adjacent], true).length,
    3,
  );
  assert.equal(mergeTiles([full, other, adjacent], true).length, 3);
});
