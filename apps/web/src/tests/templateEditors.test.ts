import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/react';
import { EditorState, ChangeSet } from '@codemirror/state';
import {
  getOriginalDoc,
  getChunks,
  originalDocChangeEffect,
  unifiedMergeView,
} from '@codemirror/merge';
import { sanitizeRichHTML } from '../template/forms/rich-document-html';
import { richDocumentExtensions } from '../template/forms/rich-document-extensions';

describe('real document editor dependencies', () => {
  it('sanitizes document resources without losing allowed styling and table structure', () => {
    const result = sanitizeRichHTML(
      '<h2 style="color:#aabbcc;position:fixed">Title</h2><a href="javascript:alert(1)">unsafe</a><img src="https://example.org/a.png" onerror="alert(1)" alt="photo"><script>alert(1)</script><table><tbody><tr><td colspan="2"><p>Cell</p></td></tr></tbody></table>',
    );
    const doc = new DOMParser().parseFromString(result, 'text/html');
    expect(doc.querySelector('h2')?.getAttribute('style')).toBe(
      'color: #aabbcc',
    );
    expect(doc.querySelector('a')?.hasAttribute('href')).toBe(false);
    expect(doc.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.org/a.png',
    );
    expect(doc.querySelector('img')?.hasAttribute('onerror')).toBe(false);
    expect(doc.querySelector('script')).toBeNull();
    expect(doc.querySelector('td')?.getAttribute('colspan')).toBe('2');
  });
  it('formats, links and inserts actual table and image nodes, with HTML round trips', () => {
    const editor = new Editor({
      extensions: richDocumentExtensions(),
      content: '<p>Hello</p>',
    });
    try {
      expect(
        editor
          .chain()
          .setTextSelection({ from: 1, to: 6 })
          .toggleUnderline()
          .setFontSize('18px')
          .setColor('#112233')
          .setBackgroundColor('#ffeeaa')
          .setLink({ href: 'https://example.org/' })
          .run(),
      ).toBe(true);
      const html = editor.getHTML();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      expect(doc.querySelector('u')).not.toBeNull();
      expect(doc.querySelector('a')?.getAttribute('href')).toBe(
        'https://example.org/',
      );
      expect(html).toContain('font-size: 18px');
      expect(
        editor.commands.setContent(sanitizeRichHTML(html), {
          emitUpdate: false,
        }),
      ).toBe(true);
      expect(editor.getHTML()).toContain('font-size: 18px');
      editor.commands.setContent('<p>table</p>');
      expect(
        editor.commands.insertTable({ rows: 2, cols: 3, withHeaderRow: true }),
      ).toBe(true);
      const tableDoc = new DOMParser().parseFromString(
        editor.getHTML(),
        'text/html',
      );
      expect(tableDoc.querySelectorAll('tr')).toHaveLength(2);
      expect(tableDoc.querySelectorAll('th')).toHaveLength(3);
      expect(editor.commands.setContent('<p></p>')).toBe(true);
      expect(
        editor.commands.setImage({
          src: 'https://example.org/photo.png',
          alt: 'Photo',
        }),
      ).toBe(true);
      expect(editor.getHTML()).toContain('alt="Photo"');
    } finally {
      editor.destroy();
    }
  });
  it('compares real code versions without modifying the current document', () => {
    const state = EditorState.create({
      doc: 'const value = 2;\n',
      extensions: [
        unifiedMergeView({
          original: 'const value = 1;\n',
          mergeControls: false,
        }),
      ],
    });
    expect(getOriginalDoc(state).toString()).toBe('const value = 1;\n');
    expect(getChunks(state)?.chunks.length).toBeGreaterThan(0);
    const changes = ChangeSet.of(
      {
        from: 0,
        to: getOriginalDoc(state).length,
        insert: 'const value = 2;\n',
      },
      getOriginalDoc(state).length,
    );
    const next = state.update({
      effects: originalDocChangeEffect(state, changes),
    }).state;
    expect(next.doc.toString()).toBe(state.doc.toString());
    expect(getChunks(next)?.chunks).toHaveLength(0);
  });
});
