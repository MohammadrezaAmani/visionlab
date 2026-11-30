import { parseXMLRecords } from '../src/template/data/xml-import';
export function runImportXMLBrowserTest() {
  const rows = parseXMLRecords(
    '<records><record id="a"><name>A &amp; B</name><tag>x</tag><tag>y</tag></record><record id="b"><name>Second</name></record></records>',
    '/records/record',
  );
  const expected = [
    { '@id': 'a', name: 'A & B', tag: ['x', 'y'] },
    { '@id': 'b', name: 'Second' },
  ];
  if (JSON.stringify(rows) !== JSON.stringify(expected))
    throw new Error(`Unexpected XML result: ${JSON.stringify(rows)}`);
  const failures = [
    '<!DOCTYPE records><records/>',
    '<records><record></records>',
    '<records/>',
  ];
  for (const xml of failures) {
    let rejected = false;
    try {
      parseXMLRecords(xml, '/records/record');
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error('Expected XML rejection');
  }
  return { passed: 4 };
}
