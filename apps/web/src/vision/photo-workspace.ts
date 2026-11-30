import type { ImageKind } from './photo-semantics.ts';
import {
  filterCatalog,
  tagLabels,
  type CompletePhoto,
  type PhotoResult,
  type PhotoTag,
} from './photo-catalog.ts';

export const normalizedTag = (value: string) =>
  value.normalize('NFKC').trim().toLowerCase();
export type PhotoFilters = {
  query: string;
  folder: string;
  tags: readonly string[];
  tagMode: 'all' | 'any';
  group: string;
  date: string;
  camera: string;
  status: 'all' | 'complete' | 'failed' | 'untagged';
  linked: 'all' | 'linked' | 'unlinked';
  duplicatesOnly: boolean;
  similarTo: string;
  kind?: ImageKind | 'unclassified';
};
export const emptyPhotoFilters: PhotoFilters = {
  query: '',
  folder: '',
  tags: [],
  tagMode: 'all',
  group: '',
  date: '',
  camera: '',
  status: 'all',
  linked: 'all',
  duplicatesOnly: false,
  similarTo: '',
};
export type PhotoScope = 'all' | 'filtered' | 'selected';
export function insideFolder(path: string, folder: string) {
  return !folder || path.startsWith(folder + '/');
}
export function folderFacets(rows: readonly Pick<PhotoResult, 'path'>[]) {
  const counts = new Map<string, number>();
  for (const { path } of rows) {
    const parts = path.split('/');
    parts.pop();
    let prefix = '';
    for (const part of parts) {
      prefix = prefix ? `${prefix}/${part}` : part;
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([path, count]) => ({ path, count }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
export function childFolders(
  folders: readonly { path: string; count: number }[],
  parent: string,
) {
  return folders.filter((f) => {
    if (!insideFolder(f.path, parent)) return false;
    const relative = parent ? f.path.slice(parent.length + 1) : f.path;
    return !relative.includes('/');
  });
}
export function photoMetadataFacets(rows: readonly PhotoResult[]) {
  const dates = new Set<string>(),
    cameras = new Set<string>();
  for (const row of rows) {
    if (row.status !== 'complete') continue;
    const date = row.metadata?.capturedAt?.slice(0, 7),
      camera = row.metadata?.camera;
    if (date) dates.add(date);
    if (camera) cameras.add(camera);
  }
  return { dates: [...dates].sort().reverse(), cameras: [...cameras].sort() };
}
export function tagFacets(rows: readonly PhotoResult[]) {
  const counts = new Map<string, { label: string; count: number }>();
  for (const r of rows) {
    if (r.status !== 'complete') continue;
    for (const label of tagLabels(r.tags)) {
      const key = normalizedTag(label),
        previous = counts.get(key);
      if (previous) previous.count++;
      else counts.set(key, { label, count: 1 });
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  );
}
export function filterPhotoWorkspace(
  rows: readonly PhotoResult[],
  filters: PhotoFilters,
  linked: ReadonlySet<string>,
  duplicates: ReadonlySet<string>,
  similar: ReadonlySet<string>,
) {
  const tags = new Set(filters.tags.map(normalizedTag));
  return filterCatalog(rows, filters.query, '', filters.group).filter((row) => {
    if (
      filters.kind &&
      (row.status !== 'complete' ||
        (row.semantic?.kind ?? 'unclassified') !== filters.kind)
    )
      return false;
    if (
      !insideFolder(row.path, filters.folder) ||
      (filters.linked === 'linked' && !linked.has(row.path)) ||
      (filters.linked === 'unlinked' && linked.has(row.path)) ||
      (filters.duplicatesOnly && !duplicates.has(row.path)) ||
      (filters.similarTo && !similar.has(row.path))
    )
      return false;
    if (
      (filters.status === 'untagged' &&
        (row.status !== 'complete' || row.tags.length)) ||
      (filters.status !== 'all' &&
        filters.status !== 'untagged' &&
        row.status !== filters.status)
    )
      return false;
    if (
      (filters.date &&
        (row.status !== 'complete' ||
          row.metadata?.capturedAt?.slice(0, 7) !== filters.date)) ||
      (filters.camera &&
        (row.status !== 'complete' || row.metadata?.camera !== filters.camera))
    )
      return false;
    if (!tags.size) return true;
    if (row.status !== 'complete') return false;
    const have = new Set(tagLabels(row.tags).map(normalizedTag));
    return filters.tagMode === 'all'
      ? [...tags].every((tag) => have.has(tag))
      : [...tags].some((tag) => have.has(tag));
  });
}
export function scopePhotos(
  rows: readonly PhotoResult[],
  filtered: readonly PhotoResult[],
  selected: ReadonlySet<string>,
  scope: PhotoScope,
) {
  return scope === 'all'
    ? [...rows]
    : scope === 'filtered'
      ? [...filtered]
      : rows.filter((r) => selected.has(r.path));
}
export function selectVisible(
  selected: ReadonlySet<string>,
  visible: readonly PhotoResult[],
  checked: boolean,
) {
  const next = new Set(selected);
  for (const r of visible)
    if (checked) next.add(r.path);
    else next.delete(r.path);
  return next;
}
export function bulkPhotoTags(
  row: CompletePhoto,
  text: string,
  operation: 'add' | 'remove',
): CompletePhoto {
  const labels = new Map(
    text
      .split(/[,،\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => [normalizedTag(s), s]),
  );
  if (!labels.size) return row;
  if (operation === 'remove')
    return {
      ...row,
      tags: row.tags.filter((t) => !labels.has(normalizedTag(t.label))),
    };
  const tags: PhotoTag[] = [...row.tags],
    have = new Set(tags.map((t) => normalizedTag(t.label)));
  for (const [key, label] of labels)
    if (!have.has(key)) tags.push({ label, source: 'manual', score: null });
  return { ...row, tags };
}
