import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { richDocumentExtensions } from './rich-document-extensions';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Link2,
  Image as ImageIcon,
  Table as TableIcon,
  Code2,
  Undo2,
  Redo2,
  List,
  ListOrdered,
  Quote,
  Heading,
  RemoveFormatting,
  PanelLeft,
  Download,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { SelectField } from '../ui/SelectField';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import { ColorPicker } from './ColorPicker';
import { parseHex } from './color-model';
import { documentCounts, documentURL } from './rich-document-model';
import { sanitizeRichHTML } from './rich-document-html';
import './rich-editor.css';

type RichDialog = 'link' | 'image' | 'source' | 'table';
const fonts = [
  'sans-serif',
  'serif',
  'monospace',
  'Arial',
  'Georgia',
  'Tahoma',
  'Vazirmatn',
];
export function RichTextEditor({
  value,
  onChange,
  locale = 'en',
  disabled = false,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const lastOutput = useRef<string | null>(null);
  const [dialog, setDialog] = useState<RichDialog | null>(null),
    [url, setUrl] = useState(''),
    [label, setLabel] = useState(''),
    [source, setSource] = useState(''),
    [error, setError] = useState('');
  const [rows, setRows] = useState('3'),
    [columns, setColumns] = useState('3'),
    [outlineOpen, setOutlineOpen] = useState(false);
  const [foreground, setForeground] = useState('#000000'),
    [background, setBackground] = useState('#ffff00');
  const selection = useRef<{
    doc: Editor['state']['doc'];
    from: number;
    to: number;
  } | null>(null);
  const extensions = useMemo(richDocumentExtensions, []);
  const initialContent = useRef<string | null>(null);
  if (initialContent.current === null)
    initialContent.current = sanitizeRichHTML(value);
  const editor = useEditor({
    extensions,
    content: initialContent.current,
    editable: !disabled,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) => {
      const html = editor.isEmpty ? '' : editor.getHTML();
      lastOutput.current = html;
      changeRef.current(html);
    },
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': t('متن قالب‌بندی‌شده', 'Rich text'),
        dir: 'auto',
        ...(id ? { id } : {}),
      },
      transformPastedHTML: sanitizeRichHTML,
    },
  });
  useEffect(() => {
    if (!editor) return;
    if (value === lastOutput.current) {
      lastOutput.current = null;
      return;
    }
    const clean = sanitizeRichHTML(value);
    if (clean !== (editor.isEmpty ? '' : editor.getHTML()))
      editor.commands.setContent(clean, { emitUpdate: false });
  }, [editor, value]);
  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);
  useEffect(() => {
    editor?.setOptions({
      editorProps: {
        ...editor.options.editorProps,
        attributes: {
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': locale.startsWith('fa')
            ? 'متن قالب‌بندی‌شده'
            : 'Rich text',
          dir: 'auto',
          ...(id ? { id } : {}),
        },
      },
    });
  }, [editor, locale, id]);
  const doc = editor?.state.doc;
  const counts = useMemo(
    () =>
      documentCounts(doc?.textBetween(0, doc.content.size, '\n') ?? '', locale),
    [doc, locale],
  );
  if (!editor)
    return (
      <p role="status">{t('در حال بارگذاری ویرایشگر…', 'Loading editor…')}</p>
    );
  const headings: { pos: number; level: number; text: string }[] = [];
  if (outlineOpen)
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading')
        headings.push({
          pos,
          level: Number(node.attrs.level),
          text: node.textContent,
        });
    });
  const command = (fn: () => boolean) => {
    if (disabled) return;
    setError(
      fn()
        ? ''
        : t(
            'این عملیات در انتخاب فعلی قابل اجرا نیست.',
            'Command unavailable for the current selection.',
          ),
    );
  };
  const tool = (
    name: string,
    icon: ReactNode,
    run: () => boolean,
    active = false,
    available = true,
  ) => (
    <Button
      key={name}
      type="button"
      size="icon"
      variant={active ? 'secondary' : 'ghost'}
      title={name}
      aria-label={name}
      aria-pressed={active}
      disabled={disabled || !available}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => command(run)}
    >
      {icon}
    </Button>
  );
  function open(kind: RichDialog) {
    if (!editor) return;
    setError('');
    const { from, to } = editor.state.selection;
    selection.current = { doc: editor.state.doc, from, to };
    setUrl(
      kind === 'link' ? String(editor.getAttributes('link').href ?? '') : '',
    );
    setLabel('');
    setSource(editor.isEmpty ? '' : editor.getHTML());
    setDialog(kind);
  }
  function apply() {
    if (!editor || disabled || !dialog) return;
    const saved = selection.current;
    if (!saved || saved.doc !== editor.state.doc) {
      setError(
        t(
          'سند در زمان باز بودن پنجره تغییر کرده است. دوباره تلاش کنید.',
          'Document changed while the dialog was open. Reopen the dialog.',
        ),
      );
      return;
    }
    let success = false;
    if (dialog === 'source')
      success = editor.commands.setContent(sanitizeRichHTML(source), {
        emitUpdate: true,
      });
    else if (dialog === 'table') {
      const r = Number(rows),
        c = Number(columns);
      if (
        !Number.isInteger(r) ||
        !Number.isInteger(c) ||
        r < 1 ||
        c < 1 ||
        r * c > 10000
      ) {
        setError(
          t(
            'ابعاد جدول معتبر نیست (حداکثر ۱۰٬۰۰۰ سلول).',
            'Invalid table dimensions (maximum 10,000 cells).',
          ),
        );
        return;
      }
      success = editor
        .chain()
        .setTextSelection({ from: saved.from, to: saved.to })
        .insertTable({ rows: r, cols: c, withHeaderRow: true })
        .run();
    } else {
      const href = documentURL(url, dialog);
      if (!href) {
        setError(t('نشانی معتبر نیست.', 'URL is not permitted.'));
        return;
      }
      if (dialog === 'image')
        success = editor
          .chain()
          .setTextSelection({ from: saved.from, to: saved.to })
          .setImage({ src: href, alt: label.trim() })
          .run();
      else if (saved.from === saved.to && !editor.isActive('link'))
        success = editor
          .chain()
          .setTextSelection(saved.from)
          .insertContent({
            type: 'text',
            text: label.trim() || href,
            marks: [{ type: 'link', attrs: { href } }],
          })
          .run();
      else
        success = editor
          .chain()
          .setTextSelection({ from: saved.from, to: saved.to })
          .extendMarkRange('link')
          .setLink({ href })
          .run();
    }
    if (success) {
      setError('');
      setDialog(null);
      requestAnimationFrame(() => {
        if (!editor.isDestroyed) editor.commands.focus();
      });
    } else
      setError(t('عملیات قابل اجرا نیست.', 'Command could not be applied.'));
  }
  function exportHTML() {
    if (!editor) return;
    const blob = new Blob(
      [
        `<!doctype html><html><head><meta charset="utf-8"><title>Document</title></head><body dir="auto">${sanitizeRichHTML(editor.getHTML())}</body></html>`,
      ],
      { type: 'text/html;charset=utf-8' },
    );
    const objectURL = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectURL;
    a.download = 'document.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
  }
  const style = editor.getAttributes('textStyle');
  return (
    <section
      className="rich-editor"
      dir={/^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr'}
    >
      <div
        className="rich-editor-tools"
        role="toolbar"
        aria-label={t('قالب‌بندی متن', 'Text formatting')}
      >
        {tool(
          t('واگرد', 'Undo'),
          <Undo2 />,
          () => editor.chain().focus().undo().run(),
          false,
          editor.can().undo(),
        )}
        {tool(
          t('از نو', 'Redo'),
          <Redo2 />,
          () => editor.chain().focus().redo().run(),
          false,
          editor.can().redo(),
        )}
        <SelectField
          label={t('نوع بند', 'Paragraph style')}
          disabled={disabled}
          value={
            editor.isActive('heading')
              ? String(editor.getAttributes('heading').level)
              : 'p'
          }
          options={[
            { value: 'p', label: t('بند', 'Paragraph') },
            ...([1, 2, 3, 4, 5, 6] as const).map((n) => ({
              value: String(n),
              label: `H${n}`,
            })),
          ]}
          onChange={(v) =>
            command(() =>
              v === 'p'
                ? editor.chain().focus().setParagraph().run()
                : editor
                    .chain()
                    .focus()
                    .setHeading({ level: Number(v) as 1 | 2 | 3 | 4 | 5 | 6 })
                    .run(),
            )
          }
        />
        <SelectField
          label={t('فونت', 'Font')}
          disabled={disabled}
          value={String(style.fontFamily ?? '')}
          options={[
            { value: '', label: t('فونت پیش‌فرض', 'Default font') },
            ...fonts.map((value) => ({ value, label: value })),
          ]}
          onChange={(v) =>
            command(() =>
              v
                ? editor.chain().focus().setFontFamily(v).run()
                : editor.chain().focus().unsetFontFamily().run(),
            )
          }
        />
        <SelectField
          label={t('اندازه فونت', 'Font size')}
          disabled={disabled}
          value={String(style.fontSize ?? '')}
          options={[
            { value: '', label: t('اندازه پیش‌فرض', 'Default size') },
            ...['12', '14', '16', '18', '20', '24', '28', '32', '40', '48'].map(
              (n) => ({ value: `${n}px`, label: `${n}px` }),
            ),
          ]}
          onChange={(v) =>
            command(() =>
              v
                ? editor.chain().focus().setFontSize(v).run()
                : editor.chain().focus().unsetFontSize().run(),
            )
          }
        />
        {tool(
          t('ضخیم', 'Bold'),
          <Bold />,
          () => editor.chain().focus().toggleBold().run(),
          editor.isActive('bold'),
        )}
        {tool(
          t('مورب', 'Italic'),
          <Italic />,
          () => editor.chain().focus().toggleItalic().run(),
          editor.isActive('italic'),
        )}
        {tool(
          t('زیرخط', 'Underline'),
          <Underline />,
          () => editor.chain().focus().toggleUnderline().run(),
          editor.isActive('underline'),
        )}
        {tool(
          t('خط‌خورده', 'Strike'),
          <Strikethrough />,
          () => editor.chain().focus().toggleStrike().run(),
          editor.isActive('strike'),
        )}
        {tool(
          t('حذف قالب‌بندی', 'Clear formatting'),
          <RemoveFormatting />,
          () => editor.chain().focus().unsetAllMarks().clearNodes().run(),
        )}
        {(
          [
            ['left', AlignLeft, t('چپ', 'Align left')],
            ['center', AlignCenter, t('وسط', 'Center')],
            ['right', AlignRight, t('راست', 'Align right')],
            ['justify', AlignJustify, t('تراز دوطرفه', 'Justify')],
          ] as const
        ).map(([alignment, Icon, name]) =>
          tool(
            name,
            <Icon />,
            () => editor.chain().focus().setTextAlign(alignment).run(),
            editor.isActive({ textAlign: alignment }),
          ),
        )}
        {tool(
          t('فهرست', 'Bullet list'),
          <List />,
          () => editor.chain().focus().toggleBulletList().run(),
          editor.isActive('bulletList'),
        )}
        {tool(
          t('فهرست شماره‌دار', 'Ordered list'),
          <ListOrdered />,
          () => editor.chain().focus().toggleOrderedList().run(),
          editor.isActive('orderedList'),
        )}
        {tool(
          t('نقل قول', 'Quote'),
          <Quote />,
          () => editor.chain().focus().toggleBlockquote().run(),
          editor.isActive('blockquote'),
        )}
        {tool(
          t('بلوک کد', 'Code block'),
          <Code2 />,
          () => editor.chain().focus().toggleCodeBlock().run(),
          editor.isActive('codeBlock'),
        )}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={disabled}
          title={t('پیوند', 'Link')}
          aria-label={t('پیوند', 'Link')}
          onClick={() => open('link')}
        >
          <Link2 />
        </Button>
        {editor.isActive('link') && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() =>
              command(() =>
                editor
                  .chain()
                  .focus()
                  .extendMarkRange('link')
                  .unsetLink()
                  .run(),
              )
            }
          >
            {t('حذف پیوند', 'Remove link')}
          </Button>
        )}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={disabled}
          title={t('تصویر', 'Image')}
          aria-label={t('تصویر', 'Image')}
          onClick={() => open('image')}
        >
          <ImageIcon />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={disabled}
          title={t('جدول', 'Table')}
          aria-label={t('جدول', 'Table')}
          onClick={() => open('table')}
        >
          <TableIcon />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={outlineOpen}
          onClick={() => setOutlineOpen((v) => !v)}
        >
          <PanelLeft />
          {t('ساختار سند', 'Outline')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => open('source')}
        >
          HTML
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          title={t('خروجی HTML', 'Export HTML')}
          aria-label={t('خروجی HTML', 'Export HTML')}
          onClick={exportHTML}
        >
          <Download />
        </Button>
      </div>
      <div className="rich-editor-colors">
        <div>
          <span>{t('رنگ متن', 'Text color')}</span>
          <ColorPicker
            locale={locale}
            value={foreground}
            disabled={disabled}
            onChange={setForeground}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !parseHex(foreground)}
            onClick={() =>
              command(() => editor.chain().focus().setColor(foreground).run())
            }
          >
            {t('اعمال', 'Apply')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() =>
              command(() => editor.chain().focus().unsetColor().run())
            }
          >
            {t('پاک کردن', 'Clear')}
          </Button>
        </div>
        <div>
          <span>{t('پس‌زمینه متن', 'Text background')}</span>
          <ColorPicker
            locale={locale}
            value={background}
            disabled={disabled}
            onChange={setBackground}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !parseHex(background)}
            onClick={() =>
              command(() =>
                editor.chain().focus().setBackgroundColor(background).run(),
              )
            }
          >
            {t('اعمال', 'Apply')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() =>
              command(() => editor.chain().focus().unsetBackgroundColor().run())
            }
          >
            {t('پاک کردن', 'Clear')}
          </Button>
        </div>
      </div>
      {editor.isActive('table') && (
        <div
          className="rich-editor-tools"
          role="toolbar"
          aria-label={t('ویرایش جدول', 'Table editing')}
        >
          {(
            [
              [
                t('ردیف قبل', 'Row before'),
                () => editor.chain().focus().addRowBefore().run(),
                editor.can().addRowBefore(),
              ],
              [
                t('ردیف بعد', 'Row after'),
                () => editor.chain().focus().addRowAfter().run(),
                editor.can().addRowAfter(),
              ],
              [
                t('ستون قبل', 'Column before'),
                () => editor.chain().focus().addColumnBefore().run(),
                editor.can().addColumnBefore(),
              ],
              [
                t('ستون بعد', 'Column after'),
                () => editor.chain().focus().addColumnAfter().run(),
                editor.can().addColumnAfter(),
              ],
              [
                t('حذف ردیف', 'Delete row'),
                () => editor.chain().focus().deleteRow().run(),
                editor.can().deleteRow(),
              ],
              [
                t('حذف ستون', 'Delete column'),
                () => editor.chain().focus().deleteColumn().run(),
                editor.can().deleteColumn(),
              ],
              [
                t('ادغام', 'Merge cells'),
                () => editor.chain().focus().mergeCells().run(),
                editor.can().mergeCells(),
              ],
              [
                t('تفکیک', 'Split cell'),
                () => editor.chain().focus().splitCell().run(),
                editor.can().splitCell(),
              ],
              [
                t('سرستون', 'Toggle header'),
                () => editor.chain().focus().toggleHeaderRow().run(),
                editor.can().toggleHeaderRow(),
              ],
              [
                t('حذف جدول', 'Delete table'),
                () => editor.chain().focus().deleteTable().run(),
                editor.can().deleteTable(),
              ],
            ] as const
          ).map(([name, run, available]) => (
            <Button
              key={String(name)}
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || !available}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => command(run)}
            >
              {String(name)}
            </Button>
          ))}
        </div>
      )}
      <div className={`rich-editor-body${outlineOpen ? ' with-outline' : ''}`}>
        {outlineOpen && (
          <nav
            aria-label={t('ساختار سند', 'Document outline')}
            className="rich-editor-outline"
          >
            {headings.length ? (
              headings.map((h) => (
                <Button
                  type="button"
                  key={h.pos}
                  variant="ghost"
                  size="sm"
                  style={{ paddingInlineStart: `${8 + (h.level - 1) * 12}px` }}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .setTextSelection(h.pos + 1)
                      .scrollIntoView()
                      .run()
                  }
                >
                  <Heading />
                  {h.text || t('بدون عنوان', 'Untitled')}
                </Button>
              ))
            ) : (
              <small>{t('عنوانی وجود ندارد.', 'No headings yet.')}</small>
            )}
          </nav>
        )}
        <EditorContent editor={editor} />
      </div>
      <footer className="rich-editor-footer">
        <span>
          {new Intl.NumberFormat(locale).format(counts.words)}{' '}
          {t('کلمه', 'words')}
        </span>
        <span>
          {new Intl.NumberFormat(locale).format(counts.characters)}{' '}
          {t('نویسه', 'characters')}
        </span>
      </footer>
      {!dialog && error && (
        <p role="alert" className="rich-editor-error">
          {error}
        </p>
      )}
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDialog(null);
            setError('');
          }
        }}
      >
        <DialogContent className="tpl-select-dialog rich-editor-dialog">
          <DialogTitle>
            {dialog === 'source'
              ? t('منبع HTML', 'HTML source')
              : dialog === 'table'
                ? t('درج جدول', 'Insert table')
                : dialog === 'image'
                  ? t('درج تصویر', 'Insert image')
                  : t('ویرایش پیوند', 'Edit link')}
          </DialogTitle>
          <DialogDescription>
            {dialog === 'source'
              ? t(
                  'فقط HTML و قالب‌بندی پشتیبانی‌شده حفظ می‌شود.',
                  'Only supported HTML and formatting are retained.',
                )
              : dialog === 'table'
                ? t(
                    'تعداد سطرها و ستون‌ها را انتخاب کنید.',
                    'Choose the number of rows and columns.',
                  )
                : t('از نشانی پایدار استفاده کنید.', 'Enter a persistent URL.')}
          </DialogDescription>
          {dialog === 'source' ? (
            <Textarea
              value={source}
              dir="ltr"
              readOnly={disabled}
              aria-label="HTML"
              rows={12}
              onChange={(e) => setSource(e.target.value)}
            />
          ) : dialog === 'table' ? (
            <div className="tpl-two">
              <label>
                {t('ردیف', 'Rows')}
                <Input
                  inputMode="numeric"
                  value={rows}
                  onChange={(e) => setRows(e.target.value)}
                />
              </label>
              <label>
                {t('ستون', 'Columns')}
                <Input
                  inputMode="numeric"
                  value={columns}
                  onChange={(e) => setColumns(e.target.value)}
                />
              </label>
            </div>
          ) : (
            <>
              <label>
                {t('نشانی', 'URL')}
                <Input
                  dir="ltr"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  autoComplete="off"
                />
              </label>
              <label>
                {dialog === 'image'
                  ? t('متن جایگزین', 'Alternative text')
                  : t('متن پیوند جدید', 'New link text')}
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="tpl-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDialog(null);
                setError('');
              }}
            >
              {t('بستن', 'Close')}
            </Button>
            <Button type="button" disabled={disabled} onClick={apply}>
              {t('اعمال', 'Apply')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
