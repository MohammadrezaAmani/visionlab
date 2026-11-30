import { useState, useEffect, useRef } from 'react';
import { Bookmark, Plus, Trash2, Download, Upload } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import { useConfirm } from '../ui/ConfirmProvider';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/template/shadcn/dialog';
import { cleanView, type SavedTableView, type ViewSchema } from './saved-views';
export function SavedViews({
  storageKey,
  ids,
  schema,
  current,
  onApply,
  locale,
  dir,
}: {
  storageKey: string;
  ids: readonly string[];
  schema: ViewSchema;
  current: Omit<SavedTableView, 'id' | 'name'>;
  onApply: (view: SavedTableView) => void;
  locale: string;
  dir: 'ltr' | 'rtl';
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [views, setViews] = useState<SavedTableView[]>([]),
    [name, setName] = useState(''),
    [open, setOpen] = useState(false),
    [selected, setSelected] = useState(''),
    [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null),
    confirm = useConfirm();
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (!Array.isArray(raw)) throw new Error('Invalid views');
      setViews(raw.map((v) => cleanView(v, ids, schema)));
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }, [storageKey]);
  function store(next: SavedTableView[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setViews(next);
      setError('');
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    }
  }
  function save() {
    const trimmed = name.trim();
    if (!trimmed || views.some((v) => v.name === trimmed)) {
      setError(t('نام خالی یا تکراری است', 'Name is empty or duplicated'));
      return;
    }
    try {
      const view = cleanView(
        { ...current, id: crypto.randomUUID(), name: trimmed },
        ids,
        schema,
      );
      if (store([...views, view])) {
        setName('');
        setSelected(view.id);
      }
    } catch (e) {
      setError(String(e));
    }
  }
  function download() {
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(views, null, 2)], {
          type: 'application/json',
        }),
      ),
      a = document.createElement('a');
    a.href = url;
    a.download = 'table-views.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function read(file: File) {
    try {
      const raw = JSON.parse(await file.text());
      if (!Array.isArray(raw)) throw new Error('Invalid views');
      const next = raw.map((v) => cleanView(v, ids, schema));
      if (
        new Set(next.map((v) => v.id)).size !== next.length ||
        new Set(next.map((v) => v.name)).size !== next.length
      )
        throw new Error('Duplicate views');
      if (
        await confirm({
          title: t('جایگزینی نماها', 'Replace views'),
          description: t(
            'نماهای فعلی جایگزین شوند؟',
            'Replace the current saved views?',
          ),
        })
      ) {
        if (store(next)) setSelected('');
      }
    } catch (e) {
      setError(String(e));
    }
  }
  async function remove() {
    if (!selected) return;
    const view = views.find((v) => v.id === selected);
    if (
      !view ||
      !(await confirm({
        title: t('حذف نما', 'Delete view'),
        description: view.name,
        destructive: true,
      }))
    )
      return;
    if (store(views.filter((v) => v.id !== view.id))) setSelected('');
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          <Bookmark size={16} />
          {t('نماها', 'Views')}
        </Button>
      </DialogTrigger>
      <DialogContent dir={dir} className="tpl-select-dialog">
        <DialogTitle>{t('نماهای ذخیره‌شده', 'Saved views')}</DialogTitle>
        <DialogDescription>
          {t(
            'چیدمان، جستجو، فیلترها، مرتب‌سازی و اندازه صفحه را ذخیره کنید.',
            'Save layout, search, filters, sorting and page size.',
          )}
        </DialogDescription>
        <div className="tpl-row">
          <Input
            aria-label={t('نام نما', 'View name')}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="button" onClick={save}>
            <Plus size={15} />
            {t('ذخیره نمای فعلی', 'Save current view')}
          </Button>
        </div>
        <SelectField
          dir={dir}
          label={t('نمای ذخیره‌شده', 'Saved view')}
          value={selected}
          options={views.map((v) => ({ value: v.id, label: v.name }))}
          onChange={setSelected}
        />
        <div className="tpl-row">
          <Button
            type="button"
            disabled={!selected}
            onClick={() => {
              const view = views.find((v) => v.id === selected);
              if (view) {
                try {
                  onApply(cleanView(view, ids, schema));
                  setOpen(false);
                } catch (e) {
                  setError(String(e));
                }
              }
            }}
          >
            {t('اعمال', 'Apply')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!selected}
            onClick={() => void remove()}
          >
            <Trash2 size={15} />
            {t('حذف', 'Delete')}
          </Button>
          <Button type="button" variant="outline" onClick={download}>
            <Download size={15} />
            JSON
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => input.current?.click()}
          >
            <Upload size={15} />
            {t('ورود', 'Import')}
          </Button>
          <input
            ref={input}
            hidden
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
              e.target.value = '';
            }}
          />
        </div>
        {error && (
          <p role="alert" className="tpl-error">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
