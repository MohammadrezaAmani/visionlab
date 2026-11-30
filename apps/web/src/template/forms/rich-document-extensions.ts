import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { documentURL } from './rich-document-model';
export function richDocumentExtensions() {
  return [
    StarterKit.configure({
      link: {
        openOnClick: false,
        autolink: false,
        linkOnPaste: false,
        isAllowedUri: (url) => !!documentURL(url, 'link'),
        HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
      },
    }),
    TextStyleKit,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Image.configure({
      allowBase64: false,
      HTMLAttributes: { referrerpolicy: 'no-referrer', loading: 'lazy' },
    }),
    TableKit.configure({ table: { resizable: true } }),
  ];
}
