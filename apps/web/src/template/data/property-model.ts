export type PropertyDependency = { id: string; equals: unknown };
export type PropertyMetadata = {
  id: string;
  value: unknown;
  type: string;
  readOnly?: boolean;
  visibleWhen?: PropertyDependency;
  enabledWhen?: PropertyDependency;
};
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  if (a instanceof Date || b instanceof Date)
    return (
      a instanceof Date &&
      b instanceof Date &&
      Object.is(a.getTime(), b.getTime())
    );
  if (
    !Array.isArray(a) &&
    ((Object.getPrototypeOf(a) !== Object.prototype &&
      Object.getPrototypeOf(a) !== null) ||
      (Object.getPrototypeOf(b) !== Object.prototype &&
        Object.getPrototypeOf(b) !== null))
  )
    return false;
  const ak = Object.keys(a),
    bk = Object.keys(b);
  return (
    ak.length === bk.length &&
    ak.every(
      (k) =>
        Object.hasOwn(b, k) &&
        sameValue(
          (a as Record<string, unknown>)[k],
          (b as Record<string, unknown>)[k],
        ),
    )
  );
}
export function propertyState<P extends PropertyMetadata>(
  properties: readonly P[],
  id: string,
): { visible: boolean; enabled: boolean } {
  const map = new Map(properties.map((p) => [p.id, p])),
    root = map.get(id);
  if (!root) return { visible: false, enabled: false };
  function resolve(
    p: P,
    active: Set<string>,
  ): { visible: boolean; enabled: boolean } {
    if (active.has(p.id)) return { visible: false, enabled: false };
    const path = new Set(active).add(p.id);
    const check = (rule: PropertyDependency | undefined) => {
      if (!rule) return true;
      const other = map.get(rule.id);
      return (
        !!other &&
        resolve(other, path).visible &&
        sameValue(other.value, rule.equals)
      );
    };
    const visible = check(p.visibleWhen);
    return { visible, enabled: visible && !p.readOnly && check(p.enabledWhen) };
  }
  return resolve(root, new Set());
}
export function commonProperties<P extends PropertyMetadata>(
  groups: readonly (readonly P[])[],
): { property: P; mixed: boolean; readOnly: boolean; instances: P[] }[] {
  if (!groups.length) return [];
  return groups[0]!.flatMap((property) => {
    const instances = groups.map((group) =>
      group.find((p) => p.id === property.id && p.type === property.type),
    );
    if (
      instances.some((p) => !p) ||
      groups.some((group) => !propertyState(group, property.id).visible)
    )
      return [];
    const entries = instances as P[];
    return [
      {
        property,
        mixed: entries.some((p) => !sameValue(p.value, property.value)),
        readOnly: groups.some(
          (group) => !propertyState(group, property.id).enabled,
        ),
        instances: entries,
      },
    ];
  });
}
/** Prepare all updates before publishing one transaction. Never mutate a target in place. */
export function updateProperties<T, P extends PropertyMetadata>(
  objects: readonly T[],
  describe: (object: T) => readonly P[],
  id: string,
  value: unknown,
  update: (object: T, id: string, value: unknown) => T,
  validate: (property: P, value: unknown, properties: readonly P[]) => void,
): T[] {
  if (!objects.length) throw new Error('No selected objects');
  return objects.map((object) => {
    const props = describe(object),
      p = props.find((p) => p.id === id);
    if (!p || !propertyState(props, id).enabled)
      throw new Error('Property is unavailable');
    validate(p, value, props);
    return update(object, id, value);
  });
}

/** History belongs to one selection. A changed external snapshot invalidates the pending undo/redo. */
export class PropertyHistory<T> {
  private past: { before: T[]; after: T[] }[] = [];
  private future: { before: T[]; after: T[] }[] = [];
  private readonly limit: number;
  constructor(limit = 50) {
    if (!Number.isSafeInteger(limit) || limit < 1)
      throw new Error('Invalid history limit');
    this.limit = limit;
  }
  record(before: readonly T[], after: readonly T[]) {
    if (sameValue(before, after)) return;
    if (this.past.length && !sameValue(this.past.at(-1)!.after, before))
      this.past = [];
    this.past.push({
      before: structuredClone([...before]),
      after: structuredClone([...after]),
    });
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }
  can(direction: 'undo' | 'redo', current: readonly T[]) {
    const entry = (direction === 'undo' ? this.past : this.future).at(-1);
    return (
      !!entry &&
      sameValue(direction === 'undo' ? entry.after : entry.before, current)
    );
  }
  prepare(
    direction: 'undo' | 'redo',
    current: readonly T[],
  ): { values: T[]; finish: () => void } {
    if (!this.can(direction, current))
      throw new Error('History no longer matches the selected data');
    const source = direction === 'undo' ? this.past : this.future,
      target = direction === 'undo' ? this.future : this.past,
      entry = source.at(-1)!;
    return {
      values: structuredClone(
        direction === 'undo' ? entry.before : entry.after,
      ),
      finish: () => {
        if (source.at(-1) !== entry)
          throw new Error('History changed during commit');
        source.pop();
        target.push(entry);
      },
    };
  }
}
