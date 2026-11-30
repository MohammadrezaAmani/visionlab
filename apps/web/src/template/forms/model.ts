export function asciiDigits(value: string): string {
  return value
    .replace(/[۰-۹٠-٩]/g, (c) =>
      String(c.charCodeAt(0) - (c.charCodeAt(0) >= 0x6f0 ? 0x6f0 : 0x660)),
    )
    .replace(/٫/g, '.')
    .replace(/−/g, '-');
}
export function parseDecimal(input: string): number | undefined {
  const value = asciiDigits(input.trim());
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value))
    return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}
export function validateFiles(
  files: readonly Pick<File, 'name' | 'size' | 'type'>[],
  options: {
    accept?: string;
    maxBytes?: number;
    maxCount?: number;
  },
): string[] {
  const patterns =
    options.accept
      ?.split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean) ?? [];
  const errors: string[] = [];
  if (options.maxCount !== undefined && files.length > options.maxCount)
    errors.push('count');
  for (const file of files) {
    if (options.maxBytes !== undefined && file.size > options.maxBytes)
      errors.push(`${file.name}:size`);
    if (
      patterns.length &&
      !patterns.some((p) =>
        p.startsWith('.')
          ? file.name.toLowerCase().endsWith(p)
          : p.endsWith('/*')
            ? file.type.toLowerCase().startsWith(p.slice(0, -1))
            : file.type.toLowerCase() === p,
      )
    )
      errors.push(`${file.name}:type`);
  }
  return errors;
}
export function getPath(value: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (v, k) =>
        v && typeof v === 'object' && Object.hasOwn(v, k)
          ? (v as Record<string, unknown>)[k]
          : undefined,
      value,
    );
}
