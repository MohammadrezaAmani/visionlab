import test from 'node:test';
import assert from 'node:assert/strict';
import {
  semanticClassification,
  semanticPrompts,
  kindPrompts,
  semanticTags,
  needsOCR,
  semanticRank,
  semanticVersion,
  normalizeEmbedding,
  cosine,
} from './photo-semantics.ts';
import type { CompletePhoto } from './photo-catalog.ts';
function prompts(kind: string) {
  return new Map(
    semanticPrompts.map((p) => [
      p,
      kindPrompts.find(([k]) => k === kind)?.[1] === p ? [1, 0] : [0, 1],
    ]),
  );
}
test('screenshot type routes away from physical labels and preserves grounded OCR evidence', () => {
  const s = semanticClassification([1, 0], prompts('screenshot'));
  assert.equal(s.kind, 'screenshot');
  s.ocr = {
    text: 'Lighthouse Performance SEO',
    confidence: 90,
    languages: ['eng'],
  };
  const tags = semanticTags(s, [
    { label: 'laptop', score: 0.99, source: 'object' },
  ]);
  assert.ok(tags.some((t) => t.label === 'website audit'));
  assert.ok(!tags.some((t) => t.label === 'laptop'));
  assert.equal(tags[0]?.score, null);
  assert.equal(needsOCR(s.kind, 'balanced'), true);
});
test('ambiguous type is unknown rather than forced, weak OCR does not become tags', () => {
  const s = semanticClassification(
    [1, 0],
    new Map(semanticPrompts.map((p) => [p, [1, 0]])),
  );
  assert.equal(s.kind, 'unknown');
  s.ocr = { text: 'invoice total', confidence: 25, languages: ['eng'] };
  assert.deepEqual(semanticTags(s), []);
});
test('photographs may retain physical labels, fast mode does not run OCR', () => {
  const s = semanticClassification([1, 0], prompts('photograph'));
  assert.ok(
    semanticTags(s, [{ label: 'laptop', source: 'object', score: 0.8 }]).some(
      (t) => t.label === 'laptop',
    ),
  );
  assert.equal(needsOCR(s.kind, 'fast'), false);
});
test('normalized cosine ranking rejects incompatible embedding version and dimension', () => {
  const make = (path: string, embedding: number[], version = semanticVersion) =>
    ({ path, semantic: { embedding, version } }) as CompletePhoto;
  assert.deepEqual(
    semanticRank(
      [
        make('b', [0, 1]),
        make('a', [1, 0]),
        make('old', [1, 0], 'old'),
        make('bad', [1]),
      ],
      [1, 0],
    ).map((x) => x.path),
    ['a', 'b'],
  );
  assert.deepEqual(normalizeEmbedding([3, 4]), [0.6, 0.8]);
  assert.equal(cosine([1], [0]), null);
});

test('physical tags require strong detector evidence or independent RAM support', () => {
  const s = semanticClassification([1, 0], prompts('photograph'));
  const tags = semanticTags(s, [
    { label: 'laptop', source: 'object', score: 0.35 },
    { label: 'dog', source: 'object', score: 0.9 },
    { label: 'tree', source: 'ram', score: 0.86 },
    { label: 'tree', source: 'object', score: 0.4 },
  ]);
  assert.ok(!tags.some((t) => t.label === 'laptop'));
  assert.ok(tags.some((t) => t.label === 'dog'));
  assert.equal(tags.filter((t) => t.label === 'tree').length, 2);
});
test('reviewed type correction removes incompatible automatic tags and exemplars require agreement', async () => {
  const { correctPhotoKind, reviewedExamples, exampleKind } =
    await import('./photo-semantics.ts');
  const s = semanticClassification([1, 0], prompts('photograph'));
  const row = {
    path: 'a',
    semantic: s,
    tags: [
      { label: 'laptop', source: 'object', score: 0.8 },
      { label: 'keep', source: 'manual', score: null },
    ],
  } as CompletePhoto;
  const corrected = correctPhotoKind(row, 'screenshot');
  assert.equal(corrected.semantic?.automaticKind, 'photograph');
  assert.equal(corrected.semantic?.kind, 'screenshot');
  assert.deepEqual(
    corrected.tags.map((t) => t.label),
    ['screenshot', 'keep'],
  );
  const e = reviewedExamples([corrected, { ...corrected, path: 'b' }]);
  assert.equal(exampleKind([1, 0], e), 'screenshot');
  assert.equal(exampleKind([1, 0], e.slice(0, 1)), undefined);
  assert.equal(
    exampleKind([1, 0], [...e, { kind: 'document', embedding: [1, 0] }]),
    undefined,
  );
  assert.equal(
    semanticClassification([1, 0], prompts('photograph'), e).kindSource,
    'example',
  );
});

test('lightweight engine is default, OCR is optional in balanced, and persisted old catalog engines are preserved', async () => {
  const {
    semanticEngine,
    requiredSemanticModels,
    savedSemanticEngine,
    engineVersion,
    versionEngine,
    tinySemanticVersion,
  } = await import('./photo-semantics.ts');
  assert.equal(semanticEngine('fast'), 'tiny');
  assert.equal(semanticEngine('balanced'), 'tiny');
  assert.deepEqual(requiredSemanticModels('fast', true), ['tiny']);
  assert.deepEqual(requiredSemanticModels('balanced', false), ['tiny']);
  assert.deepEqual(requiredSemanticModels('balanced', true), ['tiny', 'ram']);
  assert.deepEqual(requiredSemanticModels('deep', false), [
    'semantic',
    'ocr',
    'caption',
  ]);
  assert.equal(savedSemanticEngine(), 'siglip');
  assert.equal(savedSemanticEngine('tiny'), 'tiny');
  assert.equal(versionEngine(engineVersion('tiny')), 'tiny');
  assert.equal(versionEngine('future'), undefined);
  assert.equal(tinySemanticVersion, engineVersion('tiny'));
});
test('TinyCLIP classification retains screenshot gating and search/examples cannot mix old semantic versions', async () => {
  const { tinySemanticVersion, reviewedExamples, correctPhotoKind } =
    await import('./photo-semantics.ts');
  const tiny = semanticClassification(
    [1, 0],
    prompts('screenshot'),
    [],
    tinySemanticVersion,
  );
  const old = semanticClassification([1, 0], prompts('photograph'));
  const row = (path: string, semantic: typeof tiny): CompletePhoto => ({
    path,
    semantic,
    tags: [],
    bytes: 17,
    modified: 123,
    status: 'complete',
    width: 100,
    height: 50,
    faces: [],
    model: 'lite2',
    backend: 'CPU',
    inferenceMs: 5,
  });
  assert.equal(tiny.version, tinySemanticVersion);
  assert.ok(
    !semanticTags(tiny, [
      { label: 'laptop', score: 0.99, source: 'object' },
    ]).some((t) => t.label === 'laptop'),
  );
  assert.deepEqual(
    semanticRank(
      [row('tiny', tiny), row('old', old)],
      [1, 0],
      tinySemanticVersion,
    ).map((r) => r.path),
    ['tiny'],
  );
  assert.equal(
    reviewedExamples(
      [
        correctPhotoKind(row('tiny', tiny), 'screenshot'),
        correctPhotoKind(row('old', old), 'screenshot'),
      ],
      tinySemanticVersion,
    ).length,
    1,
  );
});
