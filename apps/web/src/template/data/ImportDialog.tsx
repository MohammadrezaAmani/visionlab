import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Download } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import { inspectImport, type MergeMode } from './import-model';
import {
  applyImportPreset,
  decodeImportPresets,
  makeImportPreset,
  type Transform,
  type TransformMap,
} from './transfer-config';
import { TransferPresets } from './TransferPresets';
import { encodeCSV } from './model';
export type ImportPolicy = {
  matchLabel: string;
  matchColumn: string;
  preview: (
    rows: Record<string, string>[],
    mode: MergeMode,
  ) => { added: number; updated: number; skipped: number };
};
function RuleEditor({
  rules,
  onChange,
  locale,
  dir,
  disabled,
}: {
  rules: Transform[];
  onChange: (rules: Transform[]) => void;
  locale: string;
  dir: 'rtl' | 'ltr';
  disabled: boolean;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const choices: { value: Transform['kind']; label: string }[] = [
    { value: 'trim', label: t('حذف فاصله ابتدا و انتها', 'Trim whitespace') },
    { value: 'lower', label: t('حروف کوچک', 'Lowercase') },
    { value: 'upper', label: t('حروف بزرگ', 'Uppercase') },
    { value: 'digits', label: t('ارقام لاتین', 'Normalize digits') },
    { value: 'replace', label: t('جایگزینی متن', 'Literal replacement') },
    { value: 'default', label: t('مقدار پیش‌فرض خالی', 'Default for empty') },
  ];
  const set = (index: number, rule: Transform) =>
    onChange(rules.map((r, i) => (i === index ? rule : r)));
  const move = (index: number, delta: number) => {
    const next = [...rules],
      target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange(next);
  };
  return (
    <div className="tpl-transform-rules">
      {rules.map((rule, i) => (
        <div className="tpl-transform-rule" key={i}>
          <div className="tpl-row">
            <SelectField
              value={rule.kind}
              disabled={disabled}
              dir={dir}
              label={t('نوع تبدیل', 'Transformation type')}
              options={choices}
              onChange={(v) => {
                const kind = v as Transform['kind'];
                set(
                  i,
                  kind === 'replace'
                    ? { kind, from: '', to: '' }
                    : kind === 'default'
                      ? { kind, value: '' }
                      : { kind },
                );
              }}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled || i === 0}
              aria-label={t('حرکت به بالا', 'Move up')}
              onClick={() => move(i, -1)}
            >
              <ArrowUp size={14} />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled || i === rules.length - 1}
              aria-label={t('حرکت به پایین', 'Move down')}
              onClick={() => move(i, 1)}
            >
              <ArrowDown size={14} />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled}
              aria-label={t('حذف تبدیل', 'Remove transformation')}
              onClick={() => onChange(rules.filter((_, j) => j !== i))}
            >
              <Trash2 size={14} />
            </Button>
          </div>
          {rule.kind === 'replace' && (
            <div className="tpl-two">
              <Input
                disabled={disabled}
                aria-label={t('متن جستجو', 'Find literal')}
                placeholder={t('متن جستجو', 'Find literal')}
                value={rule.from}
                onChange={(e) => set(i, { ...rule, from: e.target.value })}
              />
              <Input
                disabled={disabled}
                aria-label={t('متن جایگزین', 'Replacement')}
                placeholder={t('متن جایگزین', 'Replacement')}
                value={rule.to}
                onChange={(e) => set(i, { ...rule, to: e.target.value })}
              />
            </div>
          )}
          {rule.kind === 'default' && (
            <Input
              disabled={disabled}
              aria-label={t('مقدار پیش‌فرض', 'Default value')}
              value={rule.value}
              onChange={(e) => set(i, { ...rule, value: e.target.value })}
            />
          )}
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => onChange([...rules, { kind: 'trim' }])}
      >
        <Plus size={14} />
        {t('افزودن تبدیل', 'Add transformation')}
      </Button>
    </div>
  );
}
export function ImportDialog({
  rows,
  columns,
  mapping,
  onMapping,
  onClose,
  onCommit,
  busy,
  locale,
  dir,
  validate,
  error,
  policy,
  storageKey,
}: {
  rows: string[][] | null;
  columns: { id: string; label: string }[];
  mapping: Record<string, number>;
  onMapping: (next: Record<string, number>) => void;
  onClose: () => void;
  onCommit: (rows: Record<string, string>[], mode: MergeMode) => void;
  busy: boolean;
  locale: string;
  dir: 'rtl' | 'ltr';
  validate?: (row: Record<string, string>, index: number) => string | undefined;
  error?: string;
  policy?: ImportPolicy;
  storageKey?: string;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [mode, setMode] = useState<MergeMode>('append'),
    [transforms, setTransforms] = useState<TransformMap>({}),
    [field, setField] = useState('');
  useEffect(() => {
    setMode('append');
    setTransforms({});
    setField('');
  }, [rows]);
  const activeTransforms = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(transforms).filter(([id]) => Object.hasOwn(mapping, id)),
      ),
    [transforms, mapping],
  );
  const invalidRules = Object.values(activeTransforms).some((rules) =>
    rules.some((rule) => rule.kind === 'replace' && !rule.from),
  );
  const report = useMemo(
    () =>
      rows
        ? inspectImport(
            rows,
            mapping,
            policy ? undefined : validate,
            invalidRules ? {} : activeTransforms,
          )
        : null,
    [rows, mapping, validate, policy, activeTransforms, invalidRules],
  );
  const plan = useMemo(() => {
    if (
      !policy ||
      !report ||
      report.issues.length ||
      !report.rows.length ||
      invalidRules
    )
      return null;
    try {
      if (mode !== 'append' && !Object.hasOwn(mapping, policy.matchColumn))
        throw new Error(
          t('ستون تطبیق را انتخاب کنید.', 'Map the matching column.'),
        );
      return { summary: policy.preview(report.rows, mode), error: '' };
    } catch (e) {
      return {
        summary: null,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }, [policy, report, mode, mapping, locale, invalidRules]);
  const selected = columns.filter((c) => Object.hasOwn(mapping, c.id));
  function downloadIssues() {
    if (!report) return;
    const url = URL.createObjectURL(
      new Blob(
        [
          encodeCSV(
            ['row', 'error'],
            report.issues.map((issue) => [issue.row, issue.message]),
          ),
        ],
        { type: 'text/csv;charset=utf-8' },
      ),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'import-errors.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <Dialog
      open={!!rows}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      {rows && report && (
        <DialogContent
          dir={dir}
          className="tpl-select-dialog tpl-import-dialog"
          onInteractOutside={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <DialogTitle>{t('ورود اطلاعات', 'Import data')}</DialogTitle>
          <DialogDescription>
            {t(
              'تطبیق ستون‌ها و بررسی داده‌ها قبل از ذخیره',
              'Map columns and review data before saving',
            )}
          </DialogDescription>
          {storageKey && (
            <TransferPresets
              storageKey={storageKey}
              decode={decodeImportPresets}
              create={(id, name) =>
                makeImportPreset(
                  id,
                  name,
                  mode,
                  rows[0] ?? [],
                  mapping,
                  activeTransforms,
                )
              }
              apply={(preset) => {
                const next = applyImportPreset(
                  preset,
                  rows[0] ?? [],
                  columns.map((c) => c.id),
                );
                if (!policy && next.mode !== 'append')
                  throw new Error(
                    t('روش ادغام پشتیبانی نمی‌شود', 'Merge mode unavailable'),
                  );
                onMapping(next.mapping);
                setTransforms(next.transforms);
                setMode(next.mode);
                setField('');
              }}
              disabled={busy}
              locale={locale}
              dir={dir}
            />
          )}
          {policy && (
            <div className="tpl-import-policy">
              <label>
                {t('روش ورود', 'Import mode')}
                <SelectField
                  dir={dir}
                  label={t('روش ورود', 'Import mode')}
                  value={mode}
                  onChange={(v) => setMode(v as MergeMode)}
                  options={[
                    {
                      value: 'append',
                      label: t('افزودن رکورد جدید', 'Append new records'),
                    },
                    {
                      value: 'skip',
                      label: t(
                        'رد کردن رکوردهای موجود',
                        'Skip existing records',
                      ),
                    },
                    {
                      value: 'upsert',
                      label: t('به‌روزرسانی یا ایجاد', 'Update or insert'),
                    },
                  ]}
                  disabled={busy}
                />
              </label>
              {mode !== 'append' && (
                <small>
                  {t('ستون تطبیق: ', 'Matching column: ')}
                  {policy.matchLabel}
                </small>
              )}
            </div>
          )}
          <div className="tpl-import-mapping">
            {columns.map((c) => (
              <div key={c.id}>
                <label>{c.label}</label>
                <SelectField
                  label={c.label}
                  dir={dir}
                  disabled={busy}
                  value={
                    mapping[c.id] === undefined ? '' : String(mapping[c.id])
                  }
                  onChange={(v) => {
                    const next = { ...mapping };
                    if (v === '') {
                      delete next[c.id];
                      setTransforms((old) =>
                        Object.fromEntries(
                          Object.entries(old).filter(([id]) => id !== c.id),
                        ),
                      );
                    } else next[c.id] = Number(v);
                    onMapping(next);
                  }}
                  options={[
                    { value: '', label: t('نادیده گرفتن', 'Skip') },
                    ...(rows[0] ?? []).map((name, i) => ({
                      value: String(i),
                      label: name || `#${i + 1}`,
                    })),
                  ]}
                />
              </div>
            ))}
          </div>
          <section className="tpl-transfer-presets">
            <strong>
              {t(
                'تبدیل داده قبل از اعتبارسنجی',
                'Transform data before validation',
              )}
            </strong>
            <SelectField
              label={t('ستون مقصد', 'Destination column')}
              dir={dir}
              value={field}
              onChange={setField}
              disabled={busy}
              options={selected.map((c) => ({
                value: c.id,
                label:
                  c.label +
                  (activeTransforms[c.id]?.length
                    ? ` (${activeTransforms[c.id]!.length})`
                    : ''),
              }))}
            />
            {selected.some((c) => c.id === field) && (
              <RuleEditor
                rules={activeTransforms[field] ?? []}
                onChange={(rules) =>
                  setTransforms((old) => ({ ...old, [field]: rules }))
                }
                locale={locale}
                dir={dir}
                disabled={busy}
              />
            )}
          </section>
          {invalidRules && (
            <p role="alert" className="tpl-error">
              {t(
                'متن جستجوی تبدیل نباید خالی باشد.',
                'Replacement search text must not be empty.',
              )}
            </p>
          )}
          <div className="tpl-import-summary" role="status">
            <span>
              {t('ردیف معتبر', 'Valid rows')}: {report.rows.length}
            </span>
            <span>
              {t('خطا', 'Errors')}: {report.issues.length}
            </span>
          </div>
          {report.issues.length > 0 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={downloadIssues}
              >
                <Download size={15} />
                {t('گزارش کامل خطاها', 'Download all errors')}
              </Button>
              <div className="tpl-import-issues" role="alert">
                {report.issues.slice(0, 100).map((issue, i) => (
                  <p key={i}>
                    {t('ردیف', 'Row')} {issue.row}: {issue.message}
                  </p>
                ))}
                {report.issues.length > 100 && (
                  <p>
                    {t(
                      'بقیه خطاها در فایل گزارش هستند.',
                      'Remaining errors are in the report.',
                    )}
                  </p>
                )}
              </div>
            </>
          )}
          <div className="tpl-table-scroll tpl-import-preview">
            <table>
              <thead>
                <tr>
                  {selected.map((c) => (
                    <th key={c.id}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.slice(0, 10).map((row, i) => (
                  <tr key={i}>
                    {selected.map((c) => (
                      <td key={c.id}>{row[c.id] || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.rows.length > 10 && (
            <small>
              {t(
                'پیش‌نمایش ۱۰ ردیف اول؛ همه ردیف‌های معتبر وارد می‌شوند.',
                'First 10 rows preview; all valid rows will be imported.',
              )}
            </small>
          )}
          {plan?.summary && (
            <div className="tpl-import-summary" role="status">
              <span>
                {t('جدید', 'New')}: {plan.summary.added}
              </span>
              <span>
                {t('به‌روزرسانی', 'Updated')}: {plan.summary.updated}
              </span>
              <span>
                {t('رد شده', 'Skipped')}: {plan.summary.skipped}
              </span>
            </div>
          )}
          {plan?.error && (
            <p role="alert" className="tpl-error">
              {plan.error}
            </p>
          )}
          {error && (
            <p role="alert" className="tpl-error">
              {error}
            </p>
          )}
          <footer className="tpl-filter-actions">
            <Button
              type="button"
              disabled={
                busy ||
                invalidRules ||
                !!report.issues.length ||
                !report.rows.length ||
                (!!policy && !plan?.summary)
              }
              onClick={() => onCommit(report.rows, mode)}
            >
              {t('وارد کردن', 'Import')} ({report.rows.length})
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              {t('لغو', 'Cancel')}
            </Button>
          </footer>
        </DialogContent>
      )}
    </Dialog>
  );
}
