export type JSONValue =
  null | boolean | number | string | JSONValue[] | { [key: string]: JSONValue };
export function isJSON(
  value: unknown,
  ancestors = new Set<object>(),
): value is JSONValue {
  if (value === null || typeof value === 'boolean' || typeof value === 'string')
    return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || ancestors.has(value)) return false;
  if (
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null
  )
    return false;
  ancestors.add(value);
  const result = Object.values(value).every((v) => isJSON(v, ancestors));
  ancestors.delete(value);
  return result;
}
export function replaceJSON(
  value: JSONValue,
  path: readonly string[],
  replacement: JSONValue,
): JSONValue {
  if (!path.length) return replacement;
  const [key, ...rest] = path;
  if (
    value === null ||
    typeof value !== 'object' ||
    !Object.hasOwn(value, key!)
  )
    throw new Error('Unknown property');
  if (Array.isArray(value)) {
    const index = Number(key);
    if (
      !Number.isInteger(index) ||
      String(index) !== key ||
      index < 0 ||
      index >= value.length
    )
      throw new Error('Unknown index');
    return value.map((v, i) =>
      i === index ? replaceJSON(v, rest, replacement) : v,
    );
  }
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      k === key ? replaceJSON(v, rest, replacement) : v,
    ]),
  );
}
