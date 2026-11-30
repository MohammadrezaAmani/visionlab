import createDOMPurify from 'dompurify';
import { documentStyle, documentURL } from './rich-document-model';

let purifier: ReturnType<typeof createDOMPurify> | undefined;
/** Use a private sanitizer instance: hooks must not modify other consumers' policies. */
export function sanitizeRichHTML(html: string): string {
  if (!purifier) {
    purifier = createDOMPurify(window);
    purifier.addHook('uponSanitizeAttribute', (_node, data) => {
      if (data.attrName === 'class') {
        data.keepAttr =
          _node.nodeName.toLowerCase() === 'code' &&
          /^language-[a-z0-9_+-]+$/i.test(data.attrValue);
      } else if (data.attrName === 'style') {
        data.attrValue = documentStyle(data.attrValue);
        data.keepAttr = !!data.attrValue;
      } else if (data.attrName === 'href' || data.attrName === 'src') {
        const url = documentURL(
          data.attrValue,
          data.attrName === 'src' ? 'image' : 'link',
        );
        data.keepAttr = !!url;
        if (url) data.attrValue = url;
      }
    });
  }
  return purifier.sanitize(html, {
    ALLOWED_TAGS: [
      'p',
      'div',
      'span',
      'br',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'strong',
      'b',
      'em',
      'i',
      's',
      'del',
      'strike',
      'u',
      'ul',
      'ol',
      'li',
      'blockquote',
      'pre',
      'code',
      'hr',
      'a',
      'img',
      'table',
      'thead',
      'tbody',
      'tfoot',
      'tr',
      'th',
      'td',
      'colgroup',
      'col',
    ],
    ALLOWED_ATTR: [
      'style',
      'href',
      'src',
      'alt',
      'title',
      'start',
      'colspan',
      'rowspan',
      'colwidth',
      'data-colwidth',
      'width',
      'height',
      'class',
    ],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    // Never allow data/blob links, custom elements, or event handlers.
    RETURN_TRUSTED_TYPE: false,
  });
}
