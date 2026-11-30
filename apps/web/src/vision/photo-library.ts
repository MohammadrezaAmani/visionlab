import type { PhotoProfile, SemanticEngine } from './photo-semantics.ts';
import { visualDistance } from './photo-metadata.ts';
import {
  safePhotoPath,
  tagLabels,
  photoSidecars,
  type PhotoEntry,
  type PhotoFile,
  type PhotoResult,
  type CompletePhoto,
} from './photo-catalog.ts';
export type PhotoSettings = {
  model: string;
  backend: 'auto' | 'CPU' | 'GPU';
  confidence: number;
  classificationConfidence: number;
  edge: number;
  classification: boolean;
  faces: boolean;
  profile?: PhotoProfile;
  semanticEngine?: SemanticEngine;
  ocrLanguages?: string[];
  ram?: boolean;
};
export type CatalogSource = { path: string; bytes: number; modified: number };
export type PhotoLibrary = {
  id: string;
  name: string;
  created: number;
  updated: number;
  settings: PhotoSettings;
  sources: CatalogSource[];
};
export function createLibrary(
  entries: readonly PhotoEntry<PhotoFile>[],
  settings: PhotoSettings,
): PhotoLibrary {
  if (!entries.length) throw new Error('No photos');
  const now = Date.now();
  const first = entries[0]!.path;
  return {
    id: crypto.randomUUID(),
    name: first.includes('/') ? first.split('/')[0]! : first,
    created: now,
    updated: now,
    settings: { ...settings },
    sources: entries.map((e) => ({
      path: e.path,
      bytes: e.file.size,
      modified: e.file.lastModified,
    })),
  };
}
export async function photoDigest(file: Blob, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const data = await file.arrayBuffer();
  signal?.throwIfAborted();
  const digest = await crypto.subtle.digest('SHA-256', data);
  signal?.throwIfAborted();
  return Array.from(new Uint8Array(digest), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');
}
export function duplicateGroups(rows: readonly PhotoResult[]) {
  const map = new Map<string, string[]>();
  for (const r of rows) {
    if (r.status !== 'complete' || !r.sha256) continue;
    const group = map.get(r.sha256) ?? [];
    group.push(r.path);
    map.set(r.sha256, group);
  }
  return [...map.values()].filter((g) => g.length > 1);
}
/** Reattach by exact path and file metadata; completed items additionally require content identity. */
export async function reattachPhotos(
  library: PhotoLibrary,
  rows: readonly PhotoResult[],
  entries: readonly PhotoEntry[],
  signal: AbortSignal,
) {
  const sources = new Map(library.sources.map((s) => [s.path, s])),
    results = new Map(rows.map((r) => [r.path, r]));
  const accepted: PhotoEntry[] = [],
    rejected: string[] = [];
  for (const e of entries) {
    signal.throwIfAborted();
    const source = sources.get(e.path),
      row = results.get(e.path);
    if (
      !source ||
      source.bytes !== e.file.size ||
      source.modified !== e.file.lastModified
    ) {
      rejected.push(e.path);
      continue;
    }
    if (
      row?.status === 'complete' &&
      (!row.sha256 || (await photoDigest(e.file, signal)) !== row.sha256)
    ) {
      rejected.push(e.path);
      continue;
    }
    accepted.push(e);
  }
  return { accepted, rejected };
}
export function pendingPhotos(
  library: PhotoLibrary,
  rows: readonly PhotoResult[],
  entries: readonly PhotoEntry[],
) {
  // Descriptors are intentionally not persisted; do not combine anonymous face group IDs across separate runs.
  if (library.settings.faces) return [];
  const done = new Set(
    rows.filter((r) => r.status === 'complete').map((r) => r.path),
  );
  const sources = new Set(library.sources.map((s) => s.path));
  return entries.filter((e) => sources.has(e.path) && !done.has(e.path));
}
export function primaryTag(row: CompletePhoto) {
  const manual = row.tags.find((t) => t.source === 'manual');
  return (
    manual?.label ??
    row.tags.find((t) => t.source === 'semantic' && t.group === 'type')
      ?.label ??
    [...row.tags]
      .filter((t) => t.score !== null)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0]?.label ??
    'untagged'
  );
}
// Stable portable names, including Windows reserved names and case-insensitive filesystems.
export function portableName(input: string) {
  let name = input
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim();
  if (!name || name === '.' || name === '..') name = 'untitled';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))
    name = '_' + name;
  return (
    Array.from(name)
      .slice(0, 80)
      .join('')
      .replace(/[. ]+$/g, '') || 'untitled'
  );
}
export type CopyItem = {
  path: string;
  destination: string;
  sha256: string;
  tags: string[];
  file: File;
  sidecar?: string;
};
export type PhotoSort =
  'tag' | 'tag-all' | 'folder' | 'date' | 'camera' | 'semantic';
export function planPhotoCopies(
  rows: readonly PhotoResult[],
  entries: readonly PhotoEntry[],
  by: PhotoSort = 'tag',
  includeSidecars = false,
) {
  const files = new Map(entries.map((e) => [e.path, e.file]));
  const items: CopyItem[] = [],
    missing: string[] = [];
  const categories = new Map<string, string>(),
    used = new Map<string, Set<string>>([['', new Set(['catalog.json'])]]);
  // Resolve each directory segment within its parent; preserve hierarchy without case collisions.
  function directory(parts: string[]) {
    let original = '',
      parent = '';
    for (const part of parts) {
      original = original ? `${original}/${part}` : part;
      let dir = categories.get(original);
      if (!dir) {
        const names = used.get(parent) ?? new Set<string>();
        used.set(parent, names);
        const base = portableName(part);
        let segment = base,
          i = 1;
        while (names.has(segment.toLowerCase())) segment = `${base}-${++i}`;
        names.add(segment.toLowerCase());
        dir = parent ? `${parent}/${segment}` : segment;
        categories.set(original, dir);
      }
      parent = dir;
    }
    return parent;
  }
  for (const row of rows) {
    if (row.status !== 'complete') continue;
    const file = files.get(row.path);
    if (
      !file ||
      !row.sha256 ||
      file.size !== row.bytes ||
      file.lastModified !== row.modified ||
      !safePhotoPath(row.path)
    ) {
      missing.push(row.path);
      continue;
    }
    const paths =
      by === 'semantic'
        ? [
            [
              row.semantic?.kind ?? 'unknown',
              row.semantic?.evidence[0]?.label ?? 'uncategorized',
            ],
          ]
        : by === 'folder'
          ? [row.path.split('/').slice(0, -1)]
          : by === 'tag-all'
            ? (tagLabels(row.tags).length
                ? tagLabels(row.tags)
                : ['untagged']
              ).map((t) => [t])
            : [
                [
                  by === 'tag'
                    ? primaryTag(row)
                    : by === 'date'
                      ? (row.metadata?.capturedAt?.slice(0, 7) ??
                        'unknown-date')
                      : (row.metadata?.camera ?? 'unknown-camera'),
                ],
              ];
    const basename = file.name,
      dot = basename.lastIndexOf('.'),
      extension =
        dot > 0 && /^\.[a-z0-9]{1,10}$/i.test(basename.slice(dot))
          ? basename.slice(dot)
          : '',
      stem = portableName(extension ? basename.slice(0, dot) : basename);
    for (const parts of paths) {
      const dir = directory(parts.length ? parts : ['root']);
      const names = used.get(dir) ?? new Set<string>();
      used.set(dir, names);
      const prefix = String(items.length + 1).padStart(6, '0') + '-' + stem;
      let filename = prefix + extension,
        i = 1;
      while (
        names.has(filename.toLowerCase()) ||
        (includeSidecars && names.has((filename + '.xmp').toLowerCase()))
      )
        filename = `${prefix}-${++i}${extension}`;
      names.add(filename.toLowerCase());
      if (includeSidecars) names.add((filename + '.xmp').toLowerCase());
      const destination = `${dir}/${filename}`;
      const sidecar = includeSidecars
        ? photoSidecars([{ ...row, path: destination }])[destination + '.xmp']
        : undefined;
      items.push({
        path: row.path,
        destination,
        sha256: row.sha256,
        tags: tagLabels(row.tags),
        file,
        ...(sidecar !== undefined ? { sidecar } : {}),
      });
    }
  }
  return { items, missing };
}
export async function copyPhotos(
  items: readonly CopyItem[],
  write: (path: string, blob: Blob, signal: AbortSignal) => Promise<void>,
  signal: AbortSignal,
  onProgress: (n: number) => void,
) {
  const completed: {
      path: string;
      destination: string;
      sha256: string;
      tags: string[];
    }[] = [],
    failed: { path: string; error: string }[] = [],
    sidecarFailures: { path: string; error: string }[] = [];
  for (const item of items) {
    signal.throwIfAborted();
    try {
      if ((await photoDigest(item.file, signal)) !== item.sha256)
        throw Error('File content changed');
      await write(item.destination, item.file, signal);
      completed.push({
        path: item.path,
        destination: item.destination,
        sha256: item.sha256,
        tags: item.tags,
      });
      if (item.sidecar !== undefined) {
        try {
          await write(
            item.destination + '.xmp',
            new Blob([item.sidecar], { type: 'application/rdf+xml' }),
            signal,
          );
        } catch (e) {
          signal.throwIfAborted();
          sidecarFailures.push({
            path: item.destination + '.xmp',
            error: e instanceof Error ? e.message : String(e),
          });
        }
      }
    } catch (e) {
      signal.throwIfAborted();
      failed.push({
        path: item.path,
        error: e instanceof Error ? e.message : String(e),
      });
    }
    onProgress(completed.length + failed.length);
  }
  signal.throwIfAborted();
  await write(
    'catalog.json',
    new Blob(
      [
        JSON.stringify(
          { version: 1, completed, failed, sidecarFailures },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
    signal,
  );
  return { completed, failed, sidecarFailures };
}

/** Visual similarity is a review hint, not an exact duplicate decision. */
export function similarPhotoPaths(
  rows: readonly PhotoResult[],
  reference: CompletePhoto,
  maximum = 6,
) {
  if (!reference.visualHash) return [];
  const aspect = reference.width / reference.height;
  return rows.flatMap((r) =>
    r.status === 'complete' &&
    r.path !== reference.path &&
    r.visualHash &&
    Math.abs(Math.log(r.width / r.height / aspect)) <= 0.12 &&
    visualDistance(reference.visualHash!, r.visualHash) <= maximum
      ? [r.path]
      : [],
  );
}
