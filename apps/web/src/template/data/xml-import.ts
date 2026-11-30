/** Restricted element path, not arbitrary XPath. No DTD, entity declarations or active content. */
export function parseXMLRecords(
  source: string,
  path: string,
): Record<string, unknown>[] {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source))
    throw new Error('XML DTD and entity declarations are not allowed');
  const document = new DOMParser().parseFromString(source, 'application/xml');
  if (
    document.getElementsByTagName('parsererror').length ||
    document.documentElement.localName === 'parsererror'
  )
    throw new Error('Invalid XML');
  const names = path.split('/').filter(Boolean);
  if (
    !path.startsWith('/') ||
    names.length < 2 ||
    names.some((name) => !/^[\p{L}_][\p{L}\p{N}_.:-]*$/u.test(name)) ||
    names[0] !== document.documentElement.tagName
  )
    throw new Error('Enter a row path such as /records/record');
  let rows: Element[] = [document.documentElement];
  for (const name of names.slice(1))
    rows = rows.flatMap((row) =>
      Array.from(row.children).filter((child) => child.tagName === name),
    );
  if (!rows.length) throw new Error('No XML records at this path');
  function elementValue(element: Element): unknown {
    if (!element.attributes.length && !element.children.length)
      return element.textContent ?? '';
    const groups = new Map<string, unknown[]>();
    for (const child of Array.from(element.children)) {
      const list = groups.get(child.tagName) ?? [];
      list.push(elementValue(child));
      groups.set(child.tagName, list);
    }
    const text = Array.from(element.childNodes)
      .filter((node) => node.nodeType === 3 || node.nodeType === 4)
      .map((node) => node.nodeValue ?? '')
      .join('');
    return Object.fromEntries([
      ...Array.from(element.attributes).map(
        (a) => [`@${a.name}`, a.value] as const,
      ),
      ...Array.from(
        groups,
        ([key, values]) =>
          [key, values.length === 1 ? values[0] : values] as const,
      ),
      ...(text.trim() ? [['#text', text] as const] : []),
    ]);
  }
  return rows.map((row) => {
    const value = elementValue(row);
    return typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : { '#text': value };
  });
}
