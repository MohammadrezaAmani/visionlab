import { useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import { useConfirm } from '../ui/ConfirmProvider';
import {
  decodeImportHistory,
  type ImportHistoryEntry,
} from './transfer-config';
export function ImportHistory({
  storageKey,
  locale,
  dir,
}: {
  storageKey: string;
  locale: string;
  dir: 'rtl' | 'ltr';
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [open, setOpen] = useState(false),
    [entries, setEntries] = useState<ImportHistoryEntry[]>([]),
    [error, setError] = useState('');
  const confirm = useConfirm();
  function change(next: boolean) {
    setOpen(next);
    if (next) {
      try {
        setEntries(
          decodeImportHistory(
            JSON.parse(localStorage.getItem(storageKey) ?? '[]'),
          ).reverse(),
        );
        setError('');
      } catch (e) {
        setEntries([]);
        setError(String(e));
      }
    }
  }
  async function clear() {
    if (
      !(await confirm({
        title: t('پاک کردن تاریخچه ورود', 'Clear import history'),
        description: t(
          'فقط گزارش‌های محلی حذف می‌شوند، نه داده‌های واردشده.',
          'Only local history is removed, not imported records.',
        ),
        destructive: true,
      }))
    )
      return;
    try {
      localStorage.removeItem(storageKey);
      setEntries([]);
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          <History size={16} />
          {t('تاریخچه ورود', 'Import history')}
        </Button>
      </DialogTrigger>
      <DialogContent dir={dir} className="tpl-select-dialog tpl-export-dialog">
        <DialogTitle>{t('تاریخچه ورود داده', 'Import history')}</DialogTitle>
        <DialogDescription>
          {t(
            'نتیجه درخواست‌های ثبت داده در این مرورگر؛ تعداد ارسال‌شده ممکن است با تعداد درج‌شده متفاوت باشد.',
            'Local commit history; submitted row count may differ from inserted count.',
          )}
        </DialogDescription>
        {error && (
          <p role="alert" className="tpl-error">
            {error}
          </p>
        )}
        {!entries.length && !error && (
          <p>{t('هنوز گزارشی ثبت نشده است.', 'No history yet.')}</p>
        )}
        <div className="tpl-import-history">
          {entries.map((entry) => (
            <div className="tpl-transfer-presets" key={entry.id}>
              <strong>
                <bdi>{entry.filename}</bdi>
              </strong>
              <small>{new Date(entry.at).toLocaleString(locale)}</small>
              <div className="tpl-row">
                <span>
                  {entry.mode === 'append'
                    ? t('افزودن', 'Append')
                    : entry.mode === 'skip'
                      ? t('رد تکراری', 'Skip')
                      : t('ادغام', 'Upsert')}
                </span>
                <span>
                  {t('ردیف ارسال‌شده', 'Submitted rows')}:{' '}
                  {new Intl.NumberFormat(locale).format(entry.submitted)}
                </span>
                <span role="status">
                  {entry.status === 'committed'
                    ? t('ثبت موفق', 'Committed')
                    : t('خطا در ثبت', 'Commit failed')}
                </span>
              </div>
            </div>
          ))}
        </div>
        <footer className="tpl-filter-actions">
          <Button
            type="button"
            variant="outline"
            disabled={!entries.length && !error}
            onClick={() => void clear()}
          >
            <Trash2 size={16} />
            {t('پاک کردن تاریخچه', 'Clear history')}
          </Button>
          <Button type="button" onClick={() => setOpen(false)}>
            {t('بستن', 'Close')}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
