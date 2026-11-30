import { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import { SelectField } from '../ui/SelectField';
import { Input } from '../ui/Input';
import { Checkbox } from '../ui/checkbox';
import { Button } from '../ui/Button';
import { listImportSheets, readImport } from './read-import';
import type { Delimiter } from './delimited-import';
export function ImportSourceDialog({
  file,
  locale,
  dir,
  onClose,
  onRead,
}: {
  file: File;
  locale: string;
  dir: 'rtl' | 'ltr';
  onClose: () => void;
  onRead: (rows: string[][]) => void;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b),
    extension = file.name.split('.').pop()?.toLowerCase(),
    excel = extension === 'xlsx',
    delimited = ['csv', 'tsv', 'txt'].includes(extension ?? '');
  const [delimiter, setDelimiter] = useState<Delimiter>(
      extension === 'tsv' ? '\t' : ',',
    ),
    [encoding, setEncoding] = useState('utf-8'),
    [sheets, setSheets] = useState<string[]>([]),
    [sheet, setSheet] = useState(''),
    [loading, setLoading] = useState(excel),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [progress, setProgress] = useState(0);
  const [pointer, setPointer] = useState(''),
    [flatten, setFlatten] = useState(false),
    [xmlPath, setXmlPath] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    let alive = true;
    if (excel) {
      listImportSheets(file)
        .then(
          (names) => {
            if (alive) {
              setSheets(names);
              setSheet(names[0] ?? '');
              if (!names.length) setError('Workbook has no sheets');
            }
          },
          (e) => {
            if (alive) setError(String(e));
          },
        )
        .finally(() => {
          if (alive) setLoading(false);
        });
    }
    return () => {
      alive = false;
      request.current?.abort();
    };
  }, [file, excel]);
  async function parse() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const rows = await readImport(file, {
        delimiter,
        encoding,
        sheet,
        jsonPointer: pointer,
        flatten,
        xmlPath,
        signal: controller.signal,
        onProgress: (bytes, total) => setProgress(total ? bytes / total : 1),
      });
      controller.signal.throwIfAborted();
      if (!rows[0]?.length || rows.length < 2)
        throw new Error(
          t(
            'فایل باید سرستون و داده داشته باشد.',
            'File must have headers and data.',
          ),
        );
      onRead(rows);
    } catch (e) {
      if (!controller.signal.aborted) setError(String(e));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  function close() {
    request.current?.abort();
    onClose();
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent dir={dir} className="tpl-select-dialog">
        <DialogTitle>{t('تنظیمات فایل ورودی', 'Import source')}</DialogTitle>
        <DialogDescription>
          <bdi>{file.name}</bdi> ·{' '}
          {new Intl.NumberFormat(locale).format(file.size)} {t('بایت', 'bytes')}
        </DialogDescription>
        <div className="import-source-fields">
          {delimited && (
            <label>
              {t('جداکننده', 'Delimiter')}
              <SelectField
                dir={dir}
                label={t('جداکننده', 'Delimiter')}
                disabled={busy}
                value={delimiter}
                onChange={(v) => setDelimiter(v as Delimiter)}
                options={[
                  { value: ',', label: t('ویرگول (,)', 'Comma (,)') },
                  { value: ';', label: t('نقطه‌ویرگول (;)', 'Semicolon (;)') },
                  { value: '\t', label: 'Tab' },
                  { value: '|', label: 'Pipe (|)' },
                ]}
              />
            </label>
          )}
          {!excel && (
            <label>
              {t('کدگذاری', 'Encoding')}
              <SelectField
                dir={dir}
                label={t('کدگذاری', 'Encoding')}
                disabled={busy}
                value={encoding}
                onChange={setEncoding}
                options={[
                  'utf-8',
                  'utf-16le',
                  'utf-16be',
                  'windows-1252',
                  'windows-1256',
                ].map((value) => ({ value, label: value.toUpperCase() }))}
              />
            </label>
          )}
          {excel && (
            <label>
              {t('کاربرگ', 'Worksheet')}
              <SelectField
                dir={dir}
                label={t('کاربرگ', 'Worksheet')}
                disabled={loading || busy}
                value={sheet}
                onChange={setSheet}
                options={sheets.map((value) => ({ value, label: value }))}
              />
            </label>
          )}
          {extension === 'json' && (
            <label>
              {t(
                'مسیر آرایه رکوردها (JSON Pointer)',
                'Record array path (JSON Pointer)',
              )}
              <Input
                dir="ltr"
                value={pointer}
                disabled={busy}
                placeholder="/data/items"
                onChange={(e) => setPointer(e.target.value)}
              />
              <small>
                {t(
                  'برای آرایه در ریشه خالی بگذارید.',
                  'Leave blank for a root array.',
                )}
              </small>
            </label>
          )}
          {['json', 'jsonl', 'ndjson'].includes(extension ?? '') && (
            <label className="tpl-row">
              <Checkbox
                checked={flatten}
                disabled={busy}
                onCheckedChange={(v) => setFlatten(v === true)}
              />
              {t('گسترش اشیای تو در تو', 'Flatten nested objects')}
            </label>
          )}
          {extension === 'xml' && (
            <label>
              {t('مسیر عنصر رکورد', 'Record element path')}
              <Input
                dir="ltr"
                value={xmlPath}
                disabled={busy}
                placeholder="/records/record"
                onChange={(e) => setXmlPath(e.target.value)}
              />
            </label>
          )}
        </div>
        {loading && (
          <p role="status">
            {t('در حال خواندن کاربرگ‌ها…', 'Reading worksheets…')}
          </p>
        )}
        {busy && (
          <div role="status">
            {t('در حال خواندن فایل…', 'Reading file…')}{' '}
            {Math.round(progress * 100)}%
          </div>
        )}
        {error && (
          <p role="alert" className="tpl-error">
            {error}
          </p>
        )}
        <footer className="tpl-filter-actions">
          <Button
            type="button"
            disabled={busy || loading || (excel && !sheet)}
            onClick={() => void parse()}
          >
            {t('پیش‌نمایش و تطبیق', 'Preview and map')}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            {t('لغو', 'Cancel')}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
