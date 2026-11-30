import {
  parseRemoteRecord,
  remoteEndpoint,
  type RemoteRecord,
} from './http-page-source.ts';

export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type MutationPolicy = {
  versionField: string;
  editableFields: readonly string[];
  allowDelete?: boolean;
};
export type VersionedMutation =
  | {
      requestId: string;
      id: string;
      version: string;
      operation: 'update';
      changes: Record<string, JsonValue>;
    }
  | { requestId: string; id: string; version: string; operation: 'delete' };
export type MutationResult =
  | { operation: 'update'; row: RemoteRecord }
  | { operation: 'delete'; id: string };
export class MutationFailure extends Error {
  readonly outcome: 'conflict' | 'rejected' | 'unknown';
  constructor(outcome: 'conflict' | 'rejected' | 'unknown', message: string) {
    super(message);
    this.name = 'MutationFailure';
    this.outcome = outcome;
  }
}
function safeKey(key: string) {
  return (
    !!key.trim() &&
    !['__proto__', 'constructor', 'prototype'].includes(key) &&
    !key.startsWith('__') &&
    !/[\u0000-\u001f]/.test(key)
  );
}
export function validateMutationPolicy(policy: MutationPolicy) {
  if (
    !safeKey(policy.versionField) ||
    policy.versionField === 'id' ||
    new Set(policy.editableFields).size !== policy.editableFields.length ||
    policy.editableFields.some(
      (key) => !safeKey(key) || key === 'id' || key === policy.versionField,
    ) ||
    (!policy.editableFields.length && !policy.allowDelete)
  )
    throw new Error('Invalid remote mutation policy');
  return policy;
}
export function recordVersion(
  row: RemoteRecord,
  policy: MutationPolicy,
): string {
  const value = Object.hasOwn(row, policy.versionField)
    ? row[policy.versionField]
    : undefined;
  if (typeof value !== 'string' || !value.trim())
    throw new Error('Remote record has no valid version token');
  return value;
}
export function validateJson(value: unknown): JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
    return value as JsonValue;
  if (Array.isArray(value)) return value.map(validateJson);
  if (
    value &&
    typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  )
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => {
        if (!safeKey(key)) throw new Error('Invalid JSON property');
        return [key, validateJson(child)];
      }),
    );
  throw new Error('Expected a JSON value');
}
export function makeUpdate(
  row: RemoteRecord,
  draft: Readonly<Record<string, string>>,
  policy: MutationPolicy,
  requestId: string,
): VersionedMutation {
  validateMutationPolicy(policy);
  parseRemoteRecord(row);
  const changes: Record<string, JsonValue> = {};
  for (const [field, text] of Object.entries(draft)) {
    if (!policy.editableFields.includes(field))
      throw new Error(`Field is not editable: ${field}`);
    let value: JsonValue;
    try {
      value = validateJson(JSON.parse(text));
    } catch {
      throw new Error(`Invalid JSON value: ${field}`);
    }
    if (
      !Object.hasOwn(row, field) ||
      JSON.stringify(row[field]) !== JSON.stringify(value)
    )
      changes[field] = value;
  }
  if (!Object.keys(changes).length) throw new Error('No changes to save');
  return {
    operation: 'update',
    requestId,
    id: row.id,
    version: recordVersion(row, policy),
    changes,
  };
}
export function makeDelete(
  row: RemoteRecord,
  policy: MutationPolicy,
  requestId: string,
): VersionedMutation {
  validateMutationPolicy(policy);
  parseRemoteRecord(row);
  if (!policy.allowDelete) throw new Error('Remote deletion is not enabled');
  return {
    operation: 'delete',
    requestId,
    id: row.id,
    version: recordVersion(row, policy),
  };
}
/** Only overlay the exact base revision. Never mask a newer server record. */
export function optimisticRows(
  rows: RemoteRecord[],
  mutation: VersionedMutation | undefined,
  policy: MutationPolicy,
): RemoteRecord[] {
  if (!mutation || mutation.operation !== 'update') return rows;
  return rows.map((row) =>
    row.id === mutation.id && row[policy.versionField] === mutation.version
      ? { ...row, ...mutation.changes }
      : row,
  );
}
export function createMutationClient(
  endpoint: string,
  policy: MutationPolicy,
  options: {
    fetcher?: typeof fetch;
    headers?: HeadersInit;
    credentials?: RequestCredentials;
  } = {},
) {
  const url = remoteEndpoint(endpoint);
  validateMutationPolicy(policy);
  const fetcher = options.fetcher ?? fetch;
  return async (
    mutation: VersionedMutation,
    signal: AbortSignal,
  ): Promise<MutationResult> => {
    if (
      !mutation.requestId.trim() ||
      !mutation.id.trim() ||
      !mutation.version.trim()
    )
      throw new Error('Missing mutation identity or version');
    if (mutation.operation === 'delete') {
      if (!policy.allowDelete)
        throw new Error('Remote deletion is not enabled');
    } else {
      const keys = Object.keys(mutation.changes);
      if (
        !keys.length ||
        keys.some((key) => !policy.editableFields.includes(key))
      )
        throw new Error('Invalid mutation changes');
      validateJson(mutation.changes);
    }
    signal.throwIfAborted();
    const headers = new Headers(options.headers);
    headers.set('content-type', 'application/json');
    headers.set('accept', 'application/json');
    let response: Response;
    try {
      response = await fetcher(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(mutation),
        signal,
        credentials: options.credentials ?? 'omit',
        redirect: 'error',
        cache: 'no-store',
      });
    } catch {
      throw new MutationFailure(
        'unknown',
        'Mutation outcome unknown; refresh before taking further action',
      );
    }
    if (response.status === 409 || response.status === 412)
      throw new MutationFailure(
        'conflict',
        'Record version changed; reopen the latest record',
      );
    // These statuses are contractual pre-commit rejections. Do not retry an uncertain write.
    if ([400, 401, 403, 404, 422].includes(response.status))
      throw new MutationFailure(
        'rejected',
        `Mutation rejected (HTTP ${response.status})`,
      );
    if (!response.ok)
      throw new MutationFailure(
        'unknown',
        `Mutation outcome unknown (HTTP ${response.status}); refresh before retrying`,
      );
    try {
      const result = await response.json();
      signal.throwIfAborted();
      if (
        !result ||
        result.requestId !== mutation.requestId ||
        result.operation !== mutation.operation
      )
        throw new Error('Mismatched acknowledgement');
      if (mutation.operation === 'delete') {
        if (result.id !== mutation.id || result.deleted !== true)
          throw new Error('Invalid deletion acknowledgement');
        return { operation: 'delete', id: mutation.id };
      }
      const row = parseRemoteRecord(result.row);
      if (
        row.id !== mutation.id ||
        recordVersion(row, policy) === mutation.version
      )
        throw new Error('Invalid updated record revision');
      return { operation: 'update', row };
    } catch {
      throw new MutationFailure(
        'unknown',
        'Invalid mutation acknowledgement; refresh to reconcile the server state',
      );
    }
  };
}
