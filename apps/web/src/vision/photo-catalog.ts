import type { PhotoSemantics } from './photo-semantics.ts';
import type { PhotoMetadata } from './photo-metadata.ts';
import type { Box } from './model.ts';
import type { DetectorModel } from './model-registry.mjs';
export type PhotoFile = Pick<
  File,
  'name' | 'webkitRelativePath' | 'type' | 'size' | 'lastModified'
>;
export type PhotoEntry<T extends PhotoFile = File> = { path: string; file: T };
export type PhotoTag = {
  label: string;
  score: number | null;
  source: 'object' | 'classification' | 'manual' | 'semantic' | 'ocr' | 'ram';
  similarity?: number;
  group?: string;
};
export type PhotoFace = {
  id: string;
  group: string | null;
  score: number;
  box: Box;
}; // normalized geometry, no biometric vectors in catalog
export type PhotoResult =
  | {
      path: string;
      bytes: number;
      modified: number;
      status: 'failed';
      error: string;
    }
  | {
      path: string;
      bytes: number;
      modified: number;
      status: 'complete';
      sha256?: string;
      visualHash?: string;
      metadata?: PhotoMetadata;
      semantic?: PhotoSemantics;
      width: number;
      height: number;
      tags: PhotoTag[];
      faces: PhotoFace[];
      model: DetectorModel;
      backend: 'CPU' | 'GPU';
      inferenceMs: number;
    };
export type CompletePhoto = Extract<PhotoResult, { status: 'complete' }>;
export function safePhotoPath(path: string) {
  return (
    !!path &&
    !path.includes('\\') &&
    !path.includes('\0') &&
    !path.startsWith('/') &&
    !/^[a-z]:/i.test(path) &&
    path.split('/').every((p) => !!p && p !== '.' && p !== '..')
  );
}
export function selectPhotos<T extends PhotoFile>(
  files: readonly T[],
): PhotoEntry<T>[] {
  const entries = new Map<string, PhotoEntry<T>>();
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    if (
      !safePhotoPath(path) ||
      !(
        file.type.startsWith('image/') ||
        (!file.type &&
          /\.(jpe?g|png|webp|gif|bmp|avif|tiff?|heic|heif|ico)$/i.test(
            file.name,
          ))
      )
    )
      continue;
    if (!entries.has(path)) entries.set(path, { path, file });
  }
  return [...entries.values()].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  );
}
const key = (label: string) => label.normalize('NFKC').trim().toLowerCase();
export function photoTags(
  tags: readonly PhotoTag[],
  threshold: number,
  classificationThreshold = threshold,
): PhotoTag[] {
  if (
    ![threshold, classificationThreshold].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 1,
    )
  )
    throw new Error('Invalid tag confidence');
  const unique = new Map<string, PhotoTag>();
  for (const tag of tags) {
    const label = tag.label.trim();
    if (
      !label ||
      tag.source === 'manual' ||
      tag.score === null ||
      !Number.isFinite(tag.score) ||
      tag.score <
        (tag.source === 'classification'
          ? classificationThreshold
          : threshold) ||
      tag.score > 1
    )
      continue;
    const k = tag.source + ':' + key(label);
    if ((unique.get(k)?.score ?? -1) < tag.score)
      unique.set(k, { label, score: tag.score, source: tag.source });
  }
  return [...unique.values()].sort(
    (a, b) => (b.score ?? 0) - (a.score ?? 0) || a.label.localeCompare(b.label),
  );
}
export function tagLabels(tags: readonly PhotoTag[]) {
  const labels = new Map<string, string>();
  for (const t of tags)
    if (!labels.has(key(t.label))) labels.set(key(t.label), t.label);
  return [...labels.values()];
}
export function editPhotoTags(row: CompletePhoto, text: string): CompletePhoto {
  const labels = new Map<string, string>();
  for (const value of text.split(/[,،\n]/)) {
    const label = value.trim();
    if (label) labels.set(key(label), label);
  }
  const tags = row.tags.filter((t) => labels.has(key(t.label)));
  const have = new Set(tags.map((t) => key(t.label)));
  for (const [k, label] of labels)
    if (!have.has(k)) tags.push({ label, score: null, source: 'manual' });
  return { ...row, tags };
}
/** Deliberately conservative grouping of anonymous, in-session descriptors. Never
 * names a person or matches against external identities. Fixed exemplars prevent
 * drift through chains of near-neighbors. Only opaque group IDs leave this class. */
export class FaceGroups {
  private samples: { id: string; vector: Float32Array; lastPath: string }[] =
    [];
  private serial = 0;
  private threshold: number;
  private margin: number;
  constructor(threshold = 0.48, margin = 0.08) {
    this.threshold = threshold;
    this.margin = margin;
    if (
      !Number.isFinite(threshold) ||
      threshold <= 0 ||
      !Number.isFinite(margin) ||
      margin < 0
    )
      throw new Error('Invalid grouping threshold');
  }
  assign(path: string, vectors: readonly Float32Array[]): (string | null)[] {
    const used = new Set<string>();
    return vectors.map((vector) => {
      if (vector.length !== 128 || !vector.every(Number.isFinite)) return null;
      const matches = this.samples
        .filter((s) => s.lastPath !== path && !used.has(s.id))
        .map((s) => {
          let d = 0;
          for (let i = 0; i < 128; i++) d += (vector[i]! - s.vector[i]!) ** 2;
          return { sample: s, d: Math.sqrt(d) };
        })
        .sort((a, b) => a.d - b.d);
      const best = matches[0],
        second = matches[1];
      let id: string;
      if (
        best &&
        best.d <= this.threshold &&
        (!second || second.d - best.d >= this.margin)
      ) {
        best.sample.lastPath = path;
        id = best.sample.id;
      } else {
        id = `group-${++this.serial}`;
        this.samples.push({ id, vector: vector.slice(), lastPath: path });
      }
      used.add(id);
      return id;
    });
  }
  clear() {
    for (const s of this.samples) s.vector.fill(0);
    this.samples = [];
    this.serial = 0;
  }
}
export async function runPhotoCatalog<T extends PhotoFile>(
  entries: readonly PhotoEntry<T>[],
  signal: AbortSignal,
  process: (entry: PhotoEntry<T>) => Promise<CompletePhoto>,
  onResult: (row: PhotoResult) => unknown,
) {
  for (const entry of entries) {
    signal.throwIfAborted();
    let row: PhotoResult;
    try {
      row = await process(entry);
    } catch (e) {
      signal.throwIfAborted();
      row = {
        path: entry.path,
        bytes: entry.file.size,
        modified: entry.file.lastModified,
        status: 'failed',
        error: e instanceof Error ? e.message : String(e),
      };
    }
    signal.throwIfAborted();
    await onResult(row);
  }
}
export function filterCatalog(
  rows: readonly PhotoResult[],
  query: string,
  tag: string,
  group: string,
) {
  const q = key(query);
  return rows.filter((r) => {
    if (r.status === 'failed') return !tag && !group && key(r.path).includes(q);
    return (
      (!q ||
        [
          r.path,
          ...tagLabels(r.tags),
          ...r.faces.map((f) => f.group ?? ''),
          r.metadata?.capturedAt ?? '',
          r.metadata?.camera ?? '',
          r.metadata?.make ?? '',
          r.semantic?.kind ?? '',
          r.semantic?.caption ?? '',
          r.semantic?.ocr?.text ?? '',
        ].some((v) => key(v).includes(q))) &&
      (!tag || r.tags.some((t) => key(t.label) === key(tag))) &&
      (!group || r.faces.some((f) => f.group === group))
    );
  });
}
const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  return (
    '"' +
    (/^[=+\-@\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""') +
    '"'
  );
};
export function photoCSV(rows: readonly PhotoResult[]) {
  return [
    'path,status,bytes,last_modified,width,height,model,backend,tags,groups,error,sha256,captured_at,camera_make,camera_model,image_kind,caption,ocr_text',
    ...rows.map((r) =>
      [
        r.path,
        r.status,
        r.bytes,
        r.modified,
        ...(r.status === 'complete'
          ? [
              r.width,
              r.height,
              r.model,
              r.backend,
              tagLabels(r.tags).join('; '),
              [
                ...new Set(r.faces.flatMap((f) => (f.group ? [f.group] : []))),
              ].join('; '),
              '',
            ]
          : ['', '', '', '', '', '', r.error]),
      ]
        .concat(
          r.status === 'complete'
            ? [
                r.sha256 ?? '',
                r.metadata?.capturedAt ?? '',
                r.metadata?.make ?? '',
                r.metadata?.camera ?? '',
                r.semantic?.kind ?? '',
                r.semantic?.caption ?? '',
                r.semantic?.ocr?.text ?? '',
              ]
            : ['', '', '', '', '', '', ''],
        )
        .map(csvCell)
        .join(','),
    ),
  ].join('\r\n');
}
const xml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
export function photoSidecars(rows: readonly PhotoResult[]) {
  const files: Record<string, string> = Object.create(null);
  for (const r of rows) {
    if (r.status !== 'complete' || !safePhotoPath(r.path)) continue;
    const tags = [
      ...new Set([
        ...tagLabels(r.tags),
        ...r.faces.flatMap((f) => (f.group ? [f.group] : [])),
      ]),
    ];
    files[r.path + '.xmp'] =
      `<?xml version="1.0" encoding="UTF-8"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:subject><rdf:Bag>${tags.map((t) => `<rdf:li>${xml(t)}</rdf:li>`).join('')}</rdf:Bag></dc:subject>${r.semantic?.caption ? `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xml(r.semantic.caption)}</rdf:li></rdf:Alt></dc:description>` : ''}</rdf:Description></rdf:RDF></x:xmpmeta>\n`;
  }
  return files;
}
