/** Restrict document resources to explicit, persistent URLs. No executable or temporary schemes. */
export function documentURL(
  raw: string,
  kind: 'link' | 'image',
): string | undefined {
  const value = raw.trim();
  if (!value || /[\u0000-\u0020\u007f\\]/u.test(value)) return;
  if (kind === 'link' && (/^\/(?!\/)/.test(value) || /^#[^#]/.test(value)))
    return value;
  try {
    const url = new URL(value);
    if (
      ['http:', 'https:'].includes(url.protocol) &&
      /^https?:\/\//i.test(value) &&
      !url.username &&
      !url.password
    )
      return url.href;
    if (
      kind === 'link' &&
      ['mailto:', 'tel:'].includes(url.protocol) &&
      url.pathname
    )
      return value;
  } catch {
    /* not a permitted absolute URL */
  }
}
/** Deliberately restrict imported CSS to the properties understood by the editor. */
export function documentStyle(raw: string): string {
  const styles = new Map<string, string>();
  for (const part of raw.split(';')) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    const property = part.slice(0, colon).trim().toLowerCase(),
      value = part.slice(colon + 1).trim();
    let valid = false;
    if (property === 'color' || property === 'background-color')
      valid =
        /^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|rgba|hsl|hsla)\([\d.,%+\- /]+\))$/i.test(
          value,
        );
    else if (property === 'font-family')
      valid = /^[\p{L}\p{N} _,'"-]+$/u.test(value) && value.length <= 200;
    else if (property === 'font-size' || property === 'line-height')
      valid =
        /^(?:\d+(?:\.\d+)?)(?:px|pt|em|rem|%)?$/.test(value) &&
        Number.parseFloat(value) > 0 &&
        Number.parseFloat(value) <= 1000;
    else if (property === 'text-align')
      valid = ['left', 'center', 'right', 'justify', 'start', 'end'].includes(
        value,
      );
    else if (property === 'font-weight')
      valid = /^(?:normal|bold|[1-9]00)$/.test(value);
    else if (property === 'font-style')
      valid = ['normal', 'italic', 'oblique'].includes(value);
    else if (property === 'text-decoration')
      valid =
        /^(?:none|underline|line-through)(?: (?:underline|line-through))*$/.test(
          value,
        );
    if (valid) styles.set(property, value);
  }
  return [...styles].map(([key, value]) => `${key}: ${value}`).join('; ');
}
export function documentCounts(text: string, locale: string) {
  const words =
    typeof Intl.Segmenter === 'function'
      ? Array.from(
          new Intl.Segmenter(locale, { granularity: 'word' }).segment(text),
        ).filter((segment) => segment.isWordLike).length
      : text.trim()
        ? text.trim().split(/\s+/u).length
        : 0;
  const characters =
    typeof Intl.Segmenter === 'function'
      ? Array.from(
          new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(text),
        ).length
      : Array.from(text).length;
  return { words, characters };
}
