import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  documentURL,
  documentStyle,
  documentCounts,
} from './rich-document-model.ts';
test('rich document URL policy rejects executable, transient and ambiguous resources', () => {
  assert.equal(
    documentURL(' https://example.org/image.png ', 'image'),
    'https://example.org/image.png',
  );
  assert.equal(documentURL('/docs/start', 'link'), '/docs/start');
  assert.equal(documentURL('#section', 'link'), '#section');
  assert.equal(
    documentURL('mailto:editor@example.org', 'link'),
    'mailto:editor@example.org',
  );
  for (const url of [
    'javascript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,hello',
    'blob:https://example.org/id',
    '//example.org/image',
    'https://user:password@example.org/',
    'https:\\example.org',
    'https://example.org/a b',
    'file:///tmp/a',
  ]) {
    assert.equal(documentURL(url, 'link'), undefined, url);
    assert.equal(documentURL(url, 'image'), undefined, url);
  }
  assert.equal(documentURL('/images/photo.png', 'image'), undefined);
  assert.equal(documentURL('mailto:editor@example.org', 'image'), undefined);
});
test('rich document styles preserve supported formatting and reject layout and network CSS', () => {
  assert.equal(
    documentStyle(
      'color: #aabbcc; font-family: "Vazirmatn", sans-serif; font-size: 18px; text-align: right; position: fixed; background-image: url(https://example.org/a); behavior: url(a); color: url(a);',
    ),
    'color: #aabbcc; font-family: "Vazirmatn", sans-serif; font-size: 18px; text-align: right',
  );
  assert.equal(
    documentStyle(
      'background-color: rgb(1, 2, 3); font-size: -10px; font-size: 100000px; font-family: var(--secret); text-align: invalid; color: red !important',
    ),
    'background-color: rgb(1, 2, 3)',
  );
  assert.equal(
    documentStyle('FONT-SIZE: 16px; font-size: 20px'),
    'font-size: 20px',
  );
});
test('rich document counts treat Unicode graphemes and words as user-visible text', () => {
  assert.deepEqual(documentCounts('', 'fa'), { words: 0, characters: 0 });
  assert.deepEqual(documentCounts('سلام دنیا', 'fa'), {
    words: 2,
    characters: 9,
  });
  assert.deepEqual(documentCounts('e\u0301 👨‍👩‍👧‍👦', 'en'), {
    words: 1,
    characters: 3,
  });
});
