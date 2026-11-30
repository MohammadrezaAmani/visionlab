import type { MergeMode } from './import-model.ts';

export type Transform =
  | { kind: 'trim' | 'lower' | 'upper' | 'digits' }
  | { kind: 'replace'; from: string; to: string }
  | { kind: 'default'; value: string };
export type TransformMap = Record<string, Transform[]>;
export function decodeTransforms(
  value: unknown,
  ids: readonly string[],
): TransformMap {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid transformations');
  return Object.fromEntries(
    Object.entries(value).map(([id, rules]) => {
      if (!ids.includes(id) || !Array.isArray(rules))
        throw new Error(`Invalid transformation column: ${id}`);
      return [
        id,
        rules.map((rule: unknown): Transform => {
          if (!rule || typeof rule !== 'object' || !('kind' in rule))
            throw new Error('Invalid transformation');
          switch (rule.kind) {
            case 'trim':
            case 'lower':
            case 'upper':
            case 'digits':
              return { kind: rule.kind };
            case 'replace':
              if (
                'from' in rule &&
                typeof rule.from === 'string' &&
                rule.from.length &&
                'to' in rule &&
                typeof rule.to === 'string'
              )
                return { kind: 'replace', from: rule.from, to: rule.to };
              break;
            case 'default':
              if ('value' in rule && typeof rule.value === 'string')
                return { kind: 'default', value: rule.value };
              break;
          }
          throw new Error('Invalid transformation parameters');
        }),
      ];
    }),
  );
}
export function transformText(
  text: string,
  rules: readonly Transform[],
): string {
  for (const rule of rules)
    switch (rule.kind) {
      case 'trim':
        text = text.trim();
        break;
      case 'lower':
        text = text.toLowerCase();
        break;
      case 'upper':
        text = text.toUpperCase();
        break;
      case 'digits':
        text = text.replace(/[۰-۹٠-٩]/g, (c) =>
          String(c.charCodeAt(0) - (c.charCodeAt(0) >= 0x6f0 ? 0x6f0 : 0x660)),
        );
        break;
      case 'replace':
        if (!rule.from)
          throw new Error('Replacement search text must not be empty');
        text = text.split(rule.from).join(rule.to);
        break;
      case 'default':
        if (text === '') text = rule.value;
        break;
    }
  return text;
}
export type ImportPreset = {
  id: string;
  name: string;
  mode: MergeMode;
  headers: Record<string, string>;
  transforms: TransformMap;
};
export function makeImportPreset(
  id: string,
  name: string,
  mode: MergeMode,
  source: readonly string[],
  mapping: Record<string, number>,
  transforms: TransformMap,
): ImportPreset {
  if (!id || !name.trim() || !Object.keys(mapping).length)
    throw new Error('Preset needs a name and mapping');
  const headers = Object.fromEntries(
    Object.entries(mapping).map(([key, index]) => {
      const header = source[index];
      if (
        header === undefined ||
        !header ||
        source.filter((h) => h === header).length !== 1
      )
        throw new Error('Preset requires unique nonempty source headers');
      return [key, header];
    }),
  );
  return {
    id,
    name: name.trim(),
    mode,
    headers,
    transforms: decodeTransforms(transforms, Object.keys(headers)),
  };
}
export function decodeImportPresets(value: unknown): ImportPreset[] {
  if (!Array.isArray(value)) throw new Error('Invalid import presets');
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== 'object')
      throw new Error('Invalid import preset');
    const p = item as Partial<ImportPreset>;
    if (
      typeof p.id !== 'string' ||
      !p.id ||
      seen.has(p.id) ||
      typeof p.name !== 'string' ||
      !p.name.trim() ||
      (p.mode !== 'append' && p.mode !== 'skip' && p.mode !== 'upsert') ||
      !p.headers ||
      typeof p.headers !== 'object' ||
      Array.isArray(p.headers) ||
      !Object.keys(p.headers).length ||
      Object.values(p.headers).some((h) => typeof h !== 'string' || !h)
    )
      throw new Error('Invalid import preset');
    seen.add(p.id);
    return {
      id: p.id,
      name: p.name,
      mode: p.mode,
      headers: { ...p.headers },
      transforms: decodeTransforms(p.transforms, Object.keys(p.headers)),
    };
  });
}
export function applyImportPreset(
  preset: ImportPreset,
  source: readonly string[],
  ids: readonly string[],
) {
  const mapping = Object.fromEntries(
    Object.entries(preset.headers).map(([id, header]) => {
      if (!ids.includes(id))
        throw new Error(`Destination column unavailable: ${id}`);
      const index = source.indexOf(header);
      if (index < 0 || source.lastIndexOf(header) !== index)
        throw new Error(`Missing or ambiguous header: ${header}`);
      return [id, index];
    }),
  );
  return {
    mapping,
    transforms: decodeTransforms(preset.transforms, Object.keys(mapping)),
    mode: preset.mode,
  };
}
/** JSON Pointer syntax preserves distinct names containing dots, slashes and tildes. Arrays remain JSON values. */
export function flattenRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const entries: [string, unknown][] = [];
  const walk = (value: unknown, path: string) => {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.getPrototypeOf(value) === Object.prototype &&
      Object.keys(value).length
    ) {
      for (const [key, child] of Object.entries(value))
        walk(child, `${path}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`);
    } else entries.push([path, value]);
  };
  for (const [key, value] of Object.entries(record))
    walk(value, `/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`);
  return Object.fromEntries(entries);
}
export function recordsAtPointer(
  value: unknown,
  pointer: string,
): Record<string, unknown>[] {
  if (pointer && !pointer.startsWith('/'))
    throw new Error('Use a JSON Pointer beginning with /');
  for (const part of pointer ? pointer.slice(1).split('/') : []) {
    if (/~(?![01])/.test(part)) throw new Error('Invalid JSON Pointer escape');
    const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key))
      throw new Error(`JSON path not found: ${key}`);
    value = (value as Record<string, unknown>)[key];
  }
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.some((row) => !row || typeof row !== 'object' || Array.isArray(row))
  )
    throw new Error('Expected an array of records');
  return value as Record<string, unknown>[];
}
export type ExportPreset = { id: string; name: string; columns: string[] };
export function validateExportColumns(
  columns: readonly string[],
  available: readonly string[],
): string[] {
  if (
    !columns.length ||
    new Set(columns).size !== columns.length ||
    columns.some((id) => !available.includes(id))
  )
    throw new Error('Invalid or unavailable export columns');
  return [...columns];
}
export function decodeExportPresets(value: unknown): ExportPreset[] {
  if (!Array.isArray(value)) throw new Error('Invalid export presets');
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== 'object')
      throw new Error('Invalid export preset');
    const p = item as Partial<ExportPreset>;
    if (
      typeof p.id !== 'string' ||
      !p.id ||
      seen.has(p.id) ||
      typeof p.name !== 'string' ||
      !p.name.trim() ||
      !Array.isArray(p.columns) ||
      p.columns.some((id) => typeof id !== 'string')
    )
      throw new Error('Invalid export preset');
    seen.add(p.id);
    return {
      id: p.id,
      name: p.name,
      columns: validateExportColumns(p.columns, p.columns),
    };
  });
}
export type ImportHistoryEntry = {
  id: string;
  at: string;
  filename: string;
  mode: MergeMode;
  submitted: number;
  status: 'committed' | 'failed';
};
export function decodeImportHistory(value: unknown): ImportHistoryEntry[] {
  if (!Array.isArray(value)) throw new Error('Invalid import history');
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!item || typeof item !== 'object')
      throw new Error('Invalid history entry');
    const e = item as Partial<ImportHistoryEntry>;
    if (
      typeof e.id !== 'string' ||
      !e.id ||
      seen.has(e.id) ||
      typeof e.at !== 'string' ||
      !Number.isFinite(Date.parse(e.at)) ||
      typeof e.filename !== 'string' ||
      !e.filename ||
      (e.mode !== 'append' && e.mode !== 'skip' && e.mode !== 'upsert') ||
      typeof e.submitted !== 'number' ||
      !Number.isSafeInteger(e.submitted) ||
      e.submitted < 0 ||
      (e.status !== 'committed' && e.status !== 'failed')
    )
      throw new Error('Invalid history entry');
    seen.add(e.id);
    return {
      id: e.id,
      at: e.at,
      filename: e.filename,
      mode: e.mode,
      submitted: e.submitted,
      status: e.status,
    };
  });
}
export function appendImportHistory(
  value: unknown,
  entry: ImportHistoryEntry,
): ImportHistoryEntry[] {
  return decodeImportHistory([...decodeImportHistory(value), entry]);
}
/** Automatic mapping must never choose one of several ambiguous headers. */
export function autoImportMapping(
  headers: readonly string[],
  columns: readonly { id: string; label: string }[],
): Record<string, number> {
  return Object.fromEntries(
    columns.flatMap((column) => {
      const byId = headers.flatMap((header, i) =>
        header === column.id ? [i] : [],
      );
      if (byId.length === 1) return [[column.id, byId[0]!]];
      if (byId.length > 1) return [];
      if (
        columns.filter((c) => c.label === column.label).length !== 1 ||
        columns.some((c) => c.id !== column.id && c.id === column.label)
      )
        return [];
      const byLabel = headers.flatMap((header, i) =>
        header === column.label ? [i] : [],
      );
      return byLabel.length === 1 ? [[column.id, byLabel[0]!]] : [];
    }),
  );
}
