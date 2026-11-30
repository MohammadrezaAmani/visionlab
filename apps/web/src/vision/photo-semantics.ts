import type { PhotoModelId } from './photo-models.mjs';
import type { CompletePhoto, PhotoTag } from './photo-catalog.ts';
export const semanticVersion = 'siglip2-base-p16-224-q8-v1';
export const tinySemanticVersion = 'tinyclip-8m-16-text-3m-q8-v1';
export type SemanticEngine = 'tiny' | 'siglip';
export function semanticEngine(
  profile: PhotoProfile,
  stored?: SemanticEngine,
): SemanticEngine {
  return stored ?? (profile === 'deep' ? 'siglip' : 'tiny');
}
export function requiredSemanticModels(
  profile: PhotoProfile,
  ram: boolean,
  engine = semanticEngine(profile),
): PhotoModelId[] {
  if (profile === 'legacy') return [];
  const ids: PhotoModelId[] = [engine === 'tiny' ? 'tiny' : 'semantic'];
  if (profile === 'deep') ids.push('ocr', 'caption');
  if (profile !== 'fast' && ram) ids.push('ram');
  return ids;
}
export function savedSemanticEngine(stored?: SemanticEngine): SemanticEngine {
  return stored ?? 'siglip';
}
export function engineVersion(engine: SemanticEngine) {
  return engine === 'tiny' ? tinySemanticVersion : semanticVersion;
}
export function versionEngine(version: string): SemanticEngine | undefined {
  return version === tinySemanticVersion
    ? 'tiny'
    : version === semanticVersion
      ? 'siglip'
      : undefined;
}
export const kinds = [
  'photograph',
  'screenshot',
  'document',
  'illustration',
  'animation',
  'diagram',
  'digital-art',
  'meme',
  'presentation',
  'chart',
  'unknown',
] as const;
export type ImageKind = (typeof kinds)[number];
export type PhotoProfile = 'legacy' | 'fast' | 'balanced' | 'deep';
export type SemanticEvidence = {
  label: string;
  similarity: number;
  group: string;
};
export type PhotoSemantics = {
  version: string;
  kind: ImageKind;
  automaticKind?: ImageKind;
  kindSource?: 'model' | 'review' | 'example';
  similarity: number | null;
  margin: number | null;
  embedding: number[];
  evidence: SemanticEvidence[];
  caption?: string;
  ocr?: { text: string; confidence: number; languages: string[] };
  warnings: string[];
};
export const kindPrompts: readonly [ImageKind, string][] = [
  ['photograph', 'a real photograph of a physical scene taken with a camera'],
  ['screenshot', 'a screenshot of a computer or mobile application interface'],
  ['document', 'a scanned or photographed page of a text document'],
  ['illustration', 'a hand drawn illustration or painting'],
  ['animation', 'a frame of an anime or cartoon'],
  ['diagram', 'a technical diagram or flowchart'],
  ['digital-art', 'a computer generated digital artwork or 3d render'],
  ['meme', 'an internet meme with humorous text and picture'],
  ['presentation', 'a presentation slide with text and graphics'],
  ['chart', 'a statistical data chart or graph'],
];
// Contrast each subgroup against plausible alternatives, rather than treating a nearest class as fact.
export const semanticGroups: readonly {
  group: string;
  kinds: readonly ImageKind[];
  labels: readonly [string, string][];
  other: string;
}[] = [
  {
    group: 'scene',
    kinds: ['photograph'],
    labels: [
      ['landscape', 'a landscape of mountains or countryside'],
      ['beach', 'a beach or ocean shore'],
      ['city', 'an urban street or city skyline'],
      ['forest', 'a forest with trees'],
      ['interior', 'an indoor room'],
      ['portrait', 'a portrait photo of a person'],
      ['animals', 'a photo of animals'],
      ['food', 'a photo of food or a meal'],
      ['vehicles', 'a photo of vehicles'],
      ['sports', 'a photo of a sporting activity'],
      ['architecture', 'a photo of a building or architecture'],
    ],
    other: 'a photograph of another subject',
  },
  {
    group: 'setting',
    kinds: ['photograph'],
    labels: [
      ['outdoors', 'a photo taken outdoors'],
      ['indoors', 'a photo taken indoors'],
    ],
    other: 'a photograph with no identifiable setting',
  },
  {
    group: 'interface',
    kinds: ['screenshot'],
    labels: [
      [
        'source code',
        'a screenshot of a source code editor with programming code',
      ],
      ['terminal', 'a screenshot of a terminal or command line'],
      ['website', 'a screenshot of a website in a browser'],
      ['settings', 'a screenshot of system or application settings'],
      ['messaging', 'a screenshot of a messaging or chat application'],
      [
        'spreadsheet',
        'a screenshot of spreadsheet software with rows and columns',
      ],
      ['dashboard', 'a screenshot of an analytics dashboard'],
      ['game', 'a screenshot of a video game'],
      ['map', 'a screenshot of a map or navigation application'],
      ['social media', 'a screenshot of a social media feed'],
      ['email', 'a screenshot of an email application'],
      [
        'error message',
        'a screenshot of a software error dialog or stack trace',
      ],
    ],
    other: 'a screenshot of another application',
  },
  {
    group: 'document',
    kinds: ['document'],
    labels: [
      ['invoice', 'a document showing an invoice or bill'],
      ['receipt', 'a paper receipt'],
      ['contract', 'a legal contract document'],
      ['letter', 'a letter or written correspondence'],
      ['book page', 'a page of a book'],
      ['form', 'a document with fields to fill in'],
      ['certificate', 'a certificate or diploma'],
    ],
    other: 'another kind of document',
  },
  {
    group: 'subject',
    kinds: ['illustration', 'animation', 'digital-art'],
    labels: [
      ['character', 'an illustration of a character'],
      ['landscape', 'an illustrated landscape'],
      ['abstract', 'abstract artwork'],
      ['comic', 'a comic book panel'],
      ['logo', 'a graphic logo or symbol'],
    ],
    other: 'another subject of artwork',
  },
  {
    group: 'graphic',
    kinds: ['diagram', 'chart', 'presentation'],
    labels: [
      ['flowchart', 'a flowchart of steps or processes'],
      ['bar chart', 'a bar chart'],
      ['line chart', 'a line chart'],
      ['pie chart', 'a pie chart'],
      ['technical drawing', 'a technical engineering drawing'],
      ['infographic', 'an infographic with explanatory visuals'],
    ],
    other: 'another kind of graphic',
  },
];
export const semanticPrompts = [
  ...new Set([
    ...kindPrompts.map(([, p]) => p),
    ...semanticGroups.flatMap((g) => [...g.labels.map(([, p]) => p), g.other]),
  ]),
];
export function normalizeEmbedding(values: ArrayLike<number>): number[] {
  const arr = Array.from(values);
  if (!arr.length || !arr.every(Number.isFinite))
    throw Error('Invalid embedding');
  const norm = Math.sqrt(arr.reduce((sum, v) => sum + v * v, 0));
  if (!Number.isFinite(norm) || norm === 0) throw Error('Empty embedding');
  return arr.map((v) => v / norm);
}
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length || !a.length) return null;
  let sum = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!,
      y = b[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    sum += x * y;
    aa += x * x;
    bb += y * y;
  }
  return aa && bb ? Math.max(-1, Math.min(1, sum / Math.sqrt(aa * bb))) : null;
}
export type ReviewedExample = { kind: ImageKind; embedding: number[] };
export function reviewedExamples(
  rows: readonly CompletePhoto[],
  version = semanticVersion,
): ReviewedExample[] {
  return rows.flatMap((r) =>
    r.semantic?.version === version &&
    r.semantic.kindSource === 'review' &&
    r.semantic.kind !== 'unknown'
      ? [{ kind: r.semantic.kind, embedding: r.semantic.embedding }]
      : [],
  );
}
// Only two independently corrected, close exemplars of the same type can override a model decision.
export function exampleKind(
  embedding: number[],
  examples: readonly ReviewedExample[],
): ImageKind | undefined {
  const scores = examples
    .flatMap((e) => {
      const similarity = cosine(embedding, e.embedding);
      return similarity === null ? [] : [{ kind: e.kind, similarity }];
    })
    .sort((a, b) => b.similarity - a.similarity);
  const best = scores[0];
  if (
    !best ||
    best.similarity < 0.95 ||
    scores.filter((s) => s.kind === best.kind && s.similarity >= 0.95).length <
      2 ||
    scores.some(
      (s) => s.kind !== best.kind && best.similarity - s.similarity < 0.05,
    )
  )
    return undefined;
  return best.kind;
}
export function correctPhotoKind(
  row: CompletePhoto,
  kind: ImageKind,
): CompletePhoto {
  if (!row.semantic || !kinds.includes(kind)) return row;
  const old = row.semantic;
  const semantic: PhotoSemantics = {
    ...old,
    automaticKind: old.automaticKind ?? old.kind,
    kind,
    kindSource: 'review',
    evidence: kind === old.kind ? old.evidence : [],
  };
  const tags = row.tags.filter(
    (t) => t.source === 'manual' || (kind === old.kind && t.group !== 'type'),
  );
  if (kind !== 'unknown')
    tags.unshift({ label: kind, source: 'manual', score: null, group: 'type' });
  return {
    ...row,
    semantic,
    tags: tags.filter((t, i) => !(i > 0 && t.group === 'type')),
  };
}
export function semanticClassification(
  embedding: number[],
  prompts: ReadonlyMap<string, number[]>,
  examples: readonly ReviewedExample[] = [],
  version = semanticVersion,
): PhotoSemantics {
  const score = (p: string) => {
    const v = prompts.get(p),
      s = v ? cosine(embedding, v) : null;
    if (s === null) throw Error('Missing or incompatible semantic prompt');
    return s;
  };
  const ranked = kindPrompts
    .map(([kind, p]) => ({ kind, similarity: score(p) }))
    .sort((a, b) => b.similarity - a.similarity);
  const best = ranked[0]!,
    margin = best.similarity - ranked[1]!.similarity;
  // These are review heuristics on cosine, not calibrated probabilities.
  const automaticKind =
    best.similarity >= 0.1 && margin >= 0.025 ? best.kind : 'unknown';
  const reviewed = exampleKind(embedding, examples);
  const kind = reviewed ?? automaticKind;
  const evidence: SemanticEvidence[] = [];
  for (const group of semanticGroups) {
    if (!group.kinds.includes(kind)) continue;
    const other = score(group.other),
      labels = group.labels
        .map(([label, p]) => ({
          label,
          similarity: score(p),
          group: group.group,
        }))
        .sort((a, b) => b.similarity - a.similarity);
    const top = labels[0];
    if (
      top &&
      top.similarity >= 0.1 &&
      top.similarity - other >= 0.025 &&
      top.similarity - (labels[1]?.similarity ?? other) >= 0.015
    )
      evidence.push(top);
  }
  return {
    version,
    kind,
    automaticKind,
    kindSource: reviewed ? 'example' : 'model',
    similarity: reviewed ? null : best.similarity,
    margin,
    embedding,
    evidence,
    warnings: [],
  };
}
export function physicalPhoto(kind: ImageKind) {
  return kind === 'photograph';
}
export function needsOCR(kind: ImageKind, profile: PhotoProfile) {
  return (
    profile === 'deep' ||
    (profile === 'balanced' &&
      [
        'screenshot',
        'document',
        'diagram',
        'chart',
        'presentation',
        'meme',
        'unknown',
      ].includes(kind))
  );
}
export function ocrTags(semantic: PhotoSemantics): PhotoTag[] {
  const ocr = semantic.ocr;
  if (
    !ocr ||
    ocr.confidence < 55 ||
    ![
      'screenshot',
      'document',
      'presentation',
      'chart',
      'diagram',
      'unknown',
    ].includes(semantic.kind)
  )
    return [];
  const text = ocr.text;
  const patterns: readonly [string, RegExp][] = [
    [
      'programming error',
      /\b(?:Traceback \(most recent call last\)|TypeError:|SyntaxError:|ReferenceError:|Exception in thread)\b/i,
    ],
    [
      'software development',
      /\b(?:git (?:commit|push|apply)|bun run|npm install|pip install)\b/i,
    ],
    [
      'website audit',
      /\bLighthouse\b[\s\S]*\b(?:Performance|SEO|Accessibility)\b/i,
    ],
    ['database query', /\bSELECT\b[\s\S]*\bFROM\b/i],
    ['invoice', /\binvoice\b[\s\S]*\b(?:total|amount due)\b/i],
    ['network error', /\b(?:HTTP\s+[45]\d\d|ERR_CONNECTION_\w+)\b/i],
  ];
  return patterns
    .filter(([, p]) => p.test(text))
    .map(([label]) => ({ label, source: 'ocr', score: null }));
}
export function semanticTags(
  semantic: PhotoSemantics,
  physical: readonly PhotoTag[] = [],
): PhotoTag[] {
  const out: PhotoTag[] = [];
  if (semantic.kind !== 'unknown')
    out.push({
      label: semantic.kind,
      source: 'semantic',
      score: null,
      ...(semantic.similarity !== null
        ? { similarity: semantic.similarity }
        : {}),
      group: 'type',
    });
  for (const v of semantic.evidence)
    out.push({
      label: v.label,
      source: 'semantic',
      score: null,
      similarity: v.similarity,
      group: v.group,
    });
  out.push(...ocrTags(semantic));
  if (physicalPhoto(semantic.kind)) {
    const ram = new Set(
      physical
        .filter((t) => t.source === 'ram')
        .map((t) => t.label.toLowerCase()),
    );
    out.push(
      ...physical.filter(
        (t) =>
          t.source !== 'object' ||
          ram.has(t.label.toLowerCase()) ||
          (t.score ?? 0) >= 0.7,
      ),
    );
  }
  return out;
}
export function semanticRank(
  rows: readonly CompletePhoto[],
  query: readonly number[],
  version = semanticVersion,
) {
  return rows
    .flatMap((row) => {
      if (row.semantic?.version !== version) return [];
      const score = cosine(row.semantic.embedding, query);
      return score === null ? [] : [{ path: row.path, score }];
    })
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}
