import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Plus,
  Trash2,
  Download,
  Upload,
  MoreHorizontal,
  Pencil,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useConfirm } from '../ui/ConfirmProvider';
import { Spreadsheet } from './Spreadsheet';
import { evaluateWorkbook, rewriteSheetReferences } from './sheet-formula';
import { importWorkbookExcel, exportWorkbookExcel } from './workbook-io';
import { emptyLayout, rectangular } from './worksheet-model';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../shadcn/dropdown-menu';
import {
  decodeWorkbook,
  validSheetName,
  pushHistory,
  undoHistory,
  redoHistory,
  type LocalWorkbook,
  type History,
} from './workbook-model';
// A useful initial grid, not a maximum size. Existing larger sheets are preserved.
const prepare = (book: LocalWorkbook): LocalWorkbook => ({
  ...book,
  sheets: book.sheets.map((s) => ({
    ...s,
    cells: rectangular(s.cells, 60, 26),
  })),
});
function blank(): LocalWorkbook {
  const id = crypto.randomUUID();
  return {
    active: id,
    sheets: [{ id, name: 'Sheet 1', cells: rectangular([], 60, 26) }],
  };
}
function load(key?: string) {
  try {
    const raw = key ? localStorage.getItem(key) : null;
    return {
      book: raw ? prepare(decodeWorkbook(JSON.parse(raw))) : blank(),
      error: '',
    };
  } catch (e) {
    return { book: blank(), error: String(e) };
  }
}
export function WorkbookEditor({
  locale = 'en',
  persistenceKey,
  historyLimit = 50,
}: {
  locale?: string;
  persistenceKey?: string;
  historyLimit?: number;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [initial] = useState(() => load(persistenceKey));
  const [history, setHistory] = useState<History<LocalWorkbook>>({
    past: [],
    present: initial.book,
    future: [],
  });
  const book = history.present,
    sheet = book.sheets.find((s) => s.id === book.active)!;
  const results = useMemo(() => evaluateWorkbook(book.sheets), [book.sheets]);
  const [error, setError] = useState(initial.error),
    [busy, setBusy] = useState(false),
    [rename, setRename] = useState(sheet.name);
  const picker = useRef<HTMLInputElement>(null),
    confirm = useConfirm();
  const [renaming, setRenaming] = useState(false),
    [nameError, setNameError] = useState('');
  function commit(next: LocalWorkbook) {
    setHistory((old) => pushHistory(old, next, historyLimit));
  }
  useEffect(() => {
    setRename(sheet.name);
  }, [sheet.id, sheet.name]);
  useEffect(() => {
    if (!persistenceKey || initial.error) return;
    try {
      localStorage.setItem(persistenceKey, JSON.stringify(book));
    } catch (e) {
      setError(String(e));
    }
  }, [book, persistenceKey]);
  function add() {
    let n = 1;
    while (!validSheetName(`Sheet ${n}`, book)) n++;
    const id = crypto.randomUUID();
    commit({
      ...book,
      active: id,
      sheets: [
        ...book.sheets,
        { id, name: `Sheet ${n}`, cells: rectangular([], 60, 26) },
      ],
    });
  }
  function changeName() {
    if (rename.trim() === sheet.name) {
      setRenaming(false);
      return;
    }
    if (!validSheetName(rename, book, sheet.id)) {
      setNameError(
        t(
          'نام کاربرگ معتبر یا یکتا نیست',
          'Invalid or duplicate worksheet name',
        ),
      );
      return;
    }
    commit({
      ...book,
      sheets: book.sheets.map((s) => ({
        ...s,
        name: s.id === sheet.id ? rename.trim() : s.name,
        cells: s.cells.map((row) =>
          row.map((value) =>
            rewriteSheetReferences(value, sheet.name, rename.trim()),
          ),
        ),
      })),
    });
    setNameError('');
    setRenaming(false);
  }
  async function remove() {
    if (
      book.sheets.length <= 1 ||
      !(await confirm({
        title: t('حذف کاربرگ', 'Delete worksheet'),
        description: sheet.name,
        destructive: true,
      }))
    )
      return;
    setHistory((old) => {
      const current = old.present;
      if (
        current.sheets.length <= 1 ||
        !current.sheets.some((s) => s.id === sheet.id)
      )
        return old;
      const removed = current.sheets.find((s) => s.id === sheet.id)!;
      const sheets = current.sheets
        .filter((s) => s.id !== sheet.id)
        .map((s) => ({
          ...s,
          cells: s.cells.map((row) =>
            row.map((value) => rewriteSheetReferences(value, removed.name)),
          ),
        }));
      return pushHistory(
        old,
        {
          sheets,
          active: current.active === sheet.id ? sheets[0]!.id : current.active,
        },
        historyLimit,
      );
    });
  }
  function download(name: string, blob: Blob) {
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importFile(file: File) {
    setBusy(true);
    setError('');
    try {
      const data = /\.xlsx$/i.test(file.name)
        ? await importWorkbookExcel(file)
        : decodeWorkbook(JSON.parse(await file.text()));
      if (
        await confirm({
          title: t('جایگزینی دفتر کار', 'Replace workbook'),
          description: t(
            'دفتر فعلی جایگزین می‌شود؛ امکان واگرد وجود دارد.',
            'The current workbook will be replaced. Undo is available.',
          ),
        })
      )
        commit(prepare(data));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function exportExcel() {
    setBusy(true);
    setError('');
    try {
      const bytes = await exportWorkbookExcel(book);
      download(
        'workbook.xlsx',
        new Blob([bytes], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section dir={dir} className="tpl-workbook workbook-studio">
      <header className="workbook-head">
        <div className="workbook-identity">
          <FileSpreadsheet size={21} />
          <div>
            <strong>{t('دفتر کار', 'Workbook')}</strong>
            <small dir="auto">{sheet.name}</small>
          </div>
        </div>
        <div className="workbook-tools">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!history.past.length}
            aria-label={t('واگرد', 'Undo')}
            title={t('واگرد', 'Undo')}
            onClick={() => setHistory(undoHistory)}
          >
            <Undo2 size={17} />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!history.future.length}
            aria-label={t('از نو', 'Redo')}
            title={t('از نو', 'Redo')}
            onClick={() => setHistory(redoHistory)}
          >
            <Redo2 size={17} />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <Upload size={15} />
            {t('ورود', 'Import')}
          </Button>
          <DropdownMenu dir={dir}>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="outline" disabled={busy}>
                <Download size={15} />
                {t('خروجی', 'Export')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent style={{ direction: dir }} align="end">
              <DropdownMenuItem onSelect={() => void exportExcel()}>
                Excel (.xlsx)
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  download(
                    'workbook.json',
                    new Blob([JSON.stringify(book)], {
                      type: 'application/json',
                    }),
                  )
                }
              >
                JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input
            ref={picker}
            hidden
            type="file"
            accept=".json,.xlsx,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importFile(file);
              e.target.value = '';
            }}
          />
        </div>
      </header>
      {error && (
        <div role="alert" className="tpl-error workbook-alert">
          {error}
        </div>
      )}
      {initial.error && (
        <p role="status">
          {t(
            'ذخیره خودکار برای جلوگیری از بازنویسی داده خراب غیرفعال است.',
            'Autosave disabled to protect damaged stored data.',
          )}
        </p>
      )}
      <Spreadsheet
        key={sheet.id}
        value={sheet.cells}
        locale={locale}
        calculated={results.get(sheet.id)}
        layout={sheet.layout ?? emptyLayout()}
        onLayoutChange={(layout) =>
          setHistory((old) =>
            pushHistory(
              old,
              {
                ...old.present,
                sheets: old.present.sheets.map((s) =>
                  s.id === sheet.id ? { ...s, layout } : s,
                ),
              },
              historyLimit,
            ),
          )
        }
        onChange={(cells) =>
          setHistory((old) =>
            pushHistory(
              old,
              {
                ...old.present,
                sheets: old.present.sheets.map((s) =>
                  s.id === sheet.id ? { ...s, cells } : s,
                ),
              },
              historyLimit,
            ),
          )
        }
      />
      <footer className="workbook-bottom">
        <div
          className="workbook-sheets"
          aria-label={t('کاربرگ‌ها', 'Worksheets')}
        >
          {book.sheets.map((s) => (
            <Button
              key={s.id}
              type="button"
              variant="ghost"
              size="sm"
              className="workbook-tab"
              aria-pressed={s.id === book.active}
              onClick={() =>
                setHistory((old) => ({
                  ...old,
                  present: { ...old.present, active: s.id },
                }))
              }
              onDoubleClick={() => {
                if (s.id !== book.active) return;
                setRename(s.name);
                setNameError('');
                setRenaming(true);
              }}
            >
              <bdi>{s.name}</bdi>
            </Button>
          ))}
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('کاربرگ جدید', 'Add worksheet')}
            onClick={add}
          >
            <Plus size={16} />
          </Button>
        </div>
        <DropdownMenu dir={dir}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t('عملیات کاربرگ', 'Worksheet actions')}
            >
              <MoreHorizontal size={18} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent style={{ direction: dir }} align="end">
            <DropdownMenuItem
              onSelect={() => {
                setRename(sheet.name);
                setNameError('');
                setRenaming(true);
              }}
            >
              <Pencil size={15} />
              {t('تغییر نام', 'Rename')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={book.sheets.length <= 1}
              onSelect={() => void remove()}
            >
              <Trash2 size={15} />
              {t('حذف کاربرگ', 'Delete worksheet')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </footer>
      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent dir={dir}>
          <DialogTitle>{t('نام کاربرگ', 'Worksheet name')}</DialogTitle>
          <DialogDescription>
            {t(
              'نام یکتا برای کاربرگ انتخاب کنید.',
              'Choose a unique worksheet name.',
            )}
          </DialogDescription>
          <form
            className="workbook-rename"
            onSubmit={(e) => {
              e.preventDefault();
              changeName();
            }}
          >
            <Input
              autoFocus
              value={rename}
              onChange={(e) => setRename(e.target.value)}
              aria-label={t('نام کاربرگ', 'Worksheet name')}
              aria-invalid={!!nameError}
            />
            {nameError && <small role="alert">{nameError}</small>}
            <Button type="submit">{t('ذخیره', 'Save')}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
