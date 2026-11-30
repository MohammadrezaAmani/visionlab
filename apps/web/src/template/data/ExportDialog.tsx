import { xlsxExporter } from '@/template/data/xlsx-export-profile';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, ArrowDown, Download, Printer } from 'lucide-react';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/checkbox';
import { SelectField } from '../ui/SelectField';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../ui/dialog';
import { decodeExportPresets, validateExportColumns } from './transfer-config';
import { TransferPresets } from './TransferPresets';
import { tabularText } from './import-model';
export type ExportKind = 'csv' | 'json' | 'xlsx' | 'print';
export type ExportScope = 'current' | 'server' | 'stream';
export type ExportRequest = {
  kind: ExportKind;
  scope: ExportScope;
  columns: string[];
};
export function ExportDialog({
  columns,
  initialColumns,
  currentLabel,
  server,
  stream,
  streamLabel,
  currentAvailable,
  locale,
  dir,
  storageKey,
  onClose,
  onExport,
}: {
  columns: { id: string; label: string }[];
  initialColumns: string[];
  currentLabel: string;
  server: boolean;
  stream: boolean;
  streamLabel: string;
  currentAvailable: boolean;
  locale: string;
  dir: 'rtl' | 'ltr';
  storageKey?: string;
  onClose: () => void;
  onExport: (request: ExportRequest) => void;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [ids, setIds] = useState(initialColumns),
    [scope, setScope] = useState<ExportScope>(
      currentAvailable ? 'current' : server ? 'server' : 'stream',
    ),
    [kind, setKind] = useState<ExportKind>('csv'),
    [error, setError] = useState('');
  const available = columns.map((c) => c.id),
    selected = ids.filter((id) => available.includes(id));
  const labels = new Map(columns.map((c) => [c.id, c.label]));
  const validScope =
    scope === 'current'
      ? currentAvailable
      : scope === 'server'
        ? server
        : stream;
  function move(id: string, delta: number) {
    setIds((old) => {
      const next = [...old],
        index = next.indexOf(id),
        target = index + delta;
      if (index < 0 || target < 0 || target >= next.length) return old;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent dir={dir} className="tpl-select-dialog tpl-export-dialog">
        <DialogTitle>{t('تنظیم خروجی', 'Export settings')}</DialogTitle>
        <DialogDescription>
          {t(
            'دامنه داده، فرمت و ستون‌های خروجی را مستقل از چیدمان جدول انتخاب کنید.',
            'Choose data scope, format and columns independently of the table layout.',
          )}
        </DialogDescription>
        <div className="tpl-two">
          <label>
            {t('دامنه', 'Scope')}
            <SelectField
              dir={dir}
              label={t('دامنه', 'Scope')}
              value={scope}
              onChange={(v) => {
                setScope(v as ExportScope);
                if (v === 'stream' && (kind === 'print' || kind === 'xlsx'))
                  setKind('csv');
              }}
              options={[
                {
                  value: 'current',
                  label: currentLabel,
                  disabled: !currentAvailable,
                },
                {
                  value: 'server',
                  label: t('تمام نتایج سرور', 'All server results'),
                  disabled: !server,
                },
                { value: 'stream', label: streamLabel, disabled: !stream },
              ]}
            />
          </label>
          <label>
            {t('فرمت', 'Format')}
            <SelectField
              dir={dir}
              label={t('فرمت', 'Format')}
              value={kind}
              onChange={(v) => setKind(v as ExportKind)}
              options={[
                { value: 'csv', label: 'CSV' },
                { value: 'json', label: 'JSON' },
                ...(xlsxExporter
                  ? [
                      {
                        value: 'xlsx',
                        label: 'XLSX',
                        disabled: scope === 'stream',
                      },
                    ]
                  : []),
                {
                  value: 'print',
                  label: t('پیش‌نمایش چاپ / PDF', 'Print preview / PDF'),
                  disabled: scope === 'stream',
                },
              ]}
            />
          </label>
        </div>
        {storageKey && (
          <TransferPresets
            storageKey={storageKey}
            decode={decodeExportPresets}
            create={(id, name) => ({
              id,
              name,
              columns: validateExportColumns(ids, available),
            })}
            apply={(preset) =>
              setIds(validateExportColumns(preset.columns, available))
            }
            locale={locale}
            dir={dir}
          />
        )}
        <section className="tpl-transfer-presets">
          <div className="tpl-row">
            <strong>
              {t('ستون‌های خروجی', 'Export columns')} ({selected.length})
            </strong>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIds(available)}
            >
              {t('همه', 'All')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setIds(initialColumns.filter((id) => available.includes(id)))
              }
            >
              {t('ستون‌های نمایان', 'Visible')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIds([])}
            >
              {t('پاک کردن', 'Clear')}
            </Button>
          </div>
          <div className="tpl-export-columns">
            {[
              ...selected,
              ...available.filter((id) => !selected.includes(id)),
            ].map((id) => {
              const index = selected.indexOf(id),
                checked = index >= 0;
              return (
                <div className="tpl-row" key={id}>
                  <label>
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) =>
                        setIds((old) =>
                          v === true
                            ? [...old.filter((x) => x !== id), id]
                            : old.filter((x) => x !== id),
                        )
                      }
                    />
                    {labels.get(id)}
                  </label>
                  {checked && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={index === 0}
                        aria-label={t('حرکت به بالا', 'Move up')}
                        onClick={() => move(id, -1)}
                      >
                        <ArrowUp size={14} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={index === selected.length - 1}
                        aria-label={t('حرکت به پایین', 'Move down')}
                        onClick={() => move(id, 1)}
                      >
                        <ArrowDown size={14} />
                      </Button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        {error && (
          <p role="alert" className="tpl-error">
            {error}
          </p>
        )}
        <footer className="tpl-filter-actions">
          <Button
            type="button"
            disabled={!validScope || !selected.length}
            onClick={() => {
              try {
                onExport({
                  kind,
                  scope,
                  columns: validateExportColumns(ids, available),
                });
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            {kind === 'print' ? <Printer size={16} /> : <Download size={16} />}{' '}
            {kind === 'print'
              ? t('پیش‌نمایش', 'Preview')
              : t('خروجی', 'Export')}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('لغو', 'Cancel')}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
export type PrintSnapshot = { headers: string[]; rows: unknown[][] };
function PrintTable({
  snapshot,
  limit,
}: {
  snapshot: PrintSnapshot;
  limit?: number;
}) {
  return (
    <table>
      <thead>
        <tr>
          {snapshot.headers.map((header, i) => (
            <th key={i} scope="col">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(limit === undefined
          ? snapshot.rows
          : snapshot.rows.slice(0, limit)
        ).map((row, i) => (
          <tr key={i}>
            {row.map((value, j) => (
              <td key={j}>{tabularText(value)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
/** Dedicated non-virtualized print document, independent of the table's current viewport. */
export function TablePrintPreview({
  snapshot,
  locale,
  dir,
  onClose,
}: {
  snapshot: PrintSnapshot;
  locale: string;
  dir: 'rtl' | 'ltr';
  onClose: () => void;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent dir={dir} className="tpl-select-dialog tpl-export-dialog">
        <DialogTitle>{t('پیش‌نمایش چاپ', 'Print preview')}</DialogTitle>
        <DialogDescription>
          {new Intl.NumberFormat(locale).format(snapshot.rows.length)}{' '}
          {t(
            'ردیف · تمام ردیف‌های خروجی چاپ می‌شوند؛ برای PDF گزینه ذخیره PDF مرورگر را انتخاب کنید.',
            'rows · All exported rows will be printed; use the browser’s Save as PDF option for PDF.',
          )}
        </DialogDescription>
        <div className="tpl-print-preview">
          <PrintTable snapshot={snapshot} limit={20} />
        </div>
        {snapshot.rows.length > 20 && (
          <small>
            {t('۲۰ ردیف اول در پیش‌نمایش', 'First 20 rows in preview')}
          </small>
        )}
        <footer className="tpl-filter-actions">
          <Button type="button" onClick={() => window.print()}>
            <Printer size={16} />
            {t('چاپ / ذخیره PDF', 'Print / Save as PDF')}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('بستن', 'Close')}
          </Button>
        </footer>
        {createPortal(
          <article className="tpl-print-document" dir={dir} lang={locale}>
            <h1>{t('خروجی داده‌ها', 'Data export')}</h1>
            <PrintTable snapshot={snapshot} />
          </article>,
          document.body,
        )}
      </DialogContent>
    </Dialog>
  );
}
