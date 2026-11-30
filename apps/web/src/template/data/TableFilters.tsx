import type { ReactNode } from 'react';
import { GroupEditor, createGroup } from './AdvancedFilters';
import {
  validateAdvancedFilter,
  type FilterGroup,
  type AdvancedField,
} from './advanced-filter';
import { SegmentedControl } from '../ui/Content';
import { ActionButton } from '@/template/ui/action-button';
import { useId, useState } from 'react';
import { Dialog as Sheet } from 'radix-ui';
import { Bookmark, Check, Filter, Search, Trash2, X } from 'lucide-react';
import { Button } from '@/template/ui/Button';
import { Input } from '@/template/ui/Input';
import { Checkbox } from '@/template/ui/checkbox';
import { DirectionProvider } from '@/template/shadcn/direction';
import { CalendarPicker } from '../forms/CalendarPicker';
import type { FilterValue } from './model';
import {
  isTypedFilter,
  normalizeFilter,
  replaceFilter,
  validateFilter,
  type FilterEntry,
  type FilterIssue,
} from './filter-draft';
import './table-filters.css';
import { SelectField } from '../ui/SelectField';
import { decodeFilterPresets, type FilterPreset } from './table-operations';

export type FilterField = {
  id: string;
  label: string;
  kind: FilterValue['kind'];
  options?: { value: string; label: string; count?: number }[];
};
type Translate = (fa: string, en: string) => string;
const translator =
  (locale: string): Translate =>
  (fa, en) =>
    locale.startsWith('fa') ? fa : en;
const issueText = (issue: FilterIssue, t: Translate) =>
  issue === 'reversed-range'
    ? t(
        'مقدار شروع نباید بزرگ‌تر از پایان باشد.',
        'The start must not exceed the end.',
      )
    : issue === 'invalid-date'
      ? t('تاریخ معتبر نیست.', 'Enter a valid date.')
      : t('عدد معتبر وارد کنید.', 'Enter a valid number.');

function FilterEditor({
  field,
  value,
  onChange,
  locale,
  dir,
}: {
  field: FilterField;
  value: FilterValue | undefined;
  onChange: (value?: FilterValue) => void;
  locale: string;
  dir: 'rtl' | 'ltr';
}) {
  const t = translator(locale),
    id = useId();
  const [optionSearch, setOptionSearch] = useState('');
  const active = value?.kind === field.kind ? value : undefined;
  const issue = active && validateFilter(active);
  const selected = active?.kind === 'set' ? active.values : [];
  const options = field.options ?? [];
  // Preserve selected values even when a dynamic option source no longer returns them.
  const choices = [
    ...options,
    ...selected
      .filter((v) => !options.some((o) => o.value === v))
      .map((v) => ({ value: v, label: v })),
  ];
  const visible = choices.filter((o) =>
    o.label
      .toLocaleLowerCase(locale)
      .includes(optionSearch.trim().toLocaleLowerCase(locale)),
  );
  return (
    <section
      className="tpl-filter-field"
      role="group"
      aria-labelledby={`${id}-label`}
      aria-describedby={issue ? `${id}-error` : undefined}
    >
      <div className="tpl-filter-field-heading">
        <span id={`${id}-label`}>{field.label}</span>
        {active && (
          <ActionButton
            type="button"
            className="tpl-filter-field-clear"
            onClick={() => onChange()}
            aria-label={`${t('پاک‌کردن فیلتر', 'Clear filter')} ${field.label}`}
          >
            <X size={15} />
          </ActionButton>
        )}
      </div>
      {field.kind === 'set' ? (
        <>
          {options.some((o) => o.count !== undefined) && (
            <small className="tpl-filter-muted">
              {t(
                'تعداد براساس فیلترهای اعمال‌شده دیگر است.',
                'Counts reflect other applied filters.',
              )}
            </small>
          )}
          {choices.length > 8 && (
            <Input
              type="search"
              value={optionSearch}
              onChange={(e) => setOptionSearch(e.target.value)}
              placeholder={t('جست‌وجوی گزینه‌ها…', 'Search options…')}
              aria-label={`${t('جست‌وجو در', 'Search')} ${field.label}`}
            />
          )}
          <div className="tpl-filter-options" data-many={choices.length > 8}>
            {visible.map((option, index) => {
              const checked = selected.includes(option.value);
              const optionId = `${id}-option-${index}`;
              return (
                <label
                  key={option.value}
                  htmlFor={optionId}
                  className="tpl-filter-option"
                  data-selected={checked}
                >
                  <Checkbox
                    id={optionId}
                    checked={checked}
                    onCheckedChange={(next) =>
                      onChange({
                        kind: 'set',
                        values:
                          next === true
                            ? [...new Set([...selected, option.value])]
                            : selected.filter((v) => v !== option.value),
                      })
                    }
                  />
                  <span>
                    <bdi dir="auto">{option.label}</bdi>
                  </span>
                  {'count' in option && typeof option.count === 'number' && (
                    <small className="tpl-facet-count">
                      {new Intl.NumberFormat(locale).format(option.count)}
                    </small>
                  )}
                </label>
              );
            })}
            {!visible.length && (
              <p className="tpl-filter-muted">
                {t('گزینه‌ای یافت نشد.', 'No options found.')}
              </p>
            )}
          </div>
        </>
      ) : field.kind === 'text' ? (
        <Input
          value={active?.kind === 'text' ? active.value : ''}
          onChange={(e) => onChange({ kind: 'text', value: e.target.value })}
          aria-label={field.label}
          placeholder={t('جست‌وجو…', 'Contains…')}
        />
      ) : (
        (() => {
          const kind = field.kind;
          const range =
            active?.kind === kind ? active : { kind, min: '', max: '' };
          return (
            <div className="tpl-filter-range">
              {(['min', 'max'] as const).map((key) => {
                const caption = key === 'min' ? t('از', 'From') : t('تا', 'To');
                const update = (next: string) =>
                  onChange({ ...range, [key]: next });
                return (
                  <div key={key} className="tpl-filter-bound">
                    <label htmlFor={`${id}-${key}`}>{caption}</label>
                    {kind === 'date' ? (
                      <CalendarPicker
                        id={`${id}-${key}`}
                        locale={locale}
                        dir={dir}
                        value={range[key] ? [range[key]] : []}
                        onChange={(dates) => update(dates[0] ?? '')}
                      />
                    ) : (
                      <Input
                        id={`${id}-${key}`}
                        className="tpl-filter-number"
                        dir="ltr"
                        inputMode="decimal"
                        value={range[key]}
                        placeholder={
                          key === 'min'
                            ? t('حداقل', 'Minimum')
                            : t('حداکثر', 'Maximum')
                        }
                        aria-invalid={!!issue}
                        onChange={(e) => update(e.target.value)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()
      )}
      {issue && (
        <p id={`${id}-error`} role="alert" className="tpl-filter-error">
          {issueText(issue, t)}
        </p>
      )}
    </section>
  );
}

export function TableFilters({
  fields,
  filters,
  onApply,
  advanced,
  advancedFields,
  persistenceKey,
  locale = 'en',
  dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr',
}: {
  fields: FilterField[];
  filters: FilterEntry[];
  onApply: (filters: FilterEntry[], advanced?: FilterGroup) => void;
  advanced?: FilterGroup;
  advancedFields?: AdvancedField[];
  persistenceKey?: string;
  locale?: string;
  dir?: 'rtl' | 'ltr';
}) {
  const t = translator(locale);
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState<FilterEntry[]>([]),
    [search, setSearch] = useState('');
  const [mode, setMode] = useState('basic'),
    [advancedDraft, setAdvancedDraft] = useState<FilterGroup>(createGroup);
  const [presets, setPresets] = useState<FilterPreset[]>([]),
    [presetName, setPresetName] = useState(''),
    [presetId, setPresetId] = useState(''),
    [presetError, setPresetError] = useState('');
  const activeCount = filters.length + (advanced?.children.length ? 1 : 0);
  const fmt = new Intl.NumberFormat(locale);
  const getValue = (id: string) => {
    const v = draft.find((f) => f.id === id)?.value;
    return isTypedFilter(v) ? v : undefined;
  };
  const invalid =
    draft.some((f) => isTypedFilter(f.value) && !!validateFilter(f.value)) ||
    (!!advancedFields &&
      !validateAdvancedFilter(advancedDraft, advancedFields));
  const shown = fields.filter((field) =>
    field.label
      .toLocaleLowerCase(locale)
      .includes(search.trim().toLocaleLowerCase(locale)),
  );
  const setField = (id: string, value?: FilterValue) => {
    // Keep raw input while editing, including spaces and incomplete numbers.
    setDraft((previous) =>
      value
        ? [...previous.filter((f) => f.id !== id), { id, value }]
        : previous.filter((f) => f.id !== id),
    );
  };
  const applied = draft.reduce<FilterEntry[]>(
    (result, f) =>
      isTypedFilter(f.value)
        ? replaceFilter(result, f.id, normalizeFilter(f.value))
        : [...result, f],
    [],
  );
  function readPresets() {
    setPresetError('');
    setPresetId('');
    setPresetName('');
    try {
      setPresets(
        persistenceKey
          ? decodeFilterPresets(
              JSON.parse(localStorage.getItem(persistenceKey) ?? '[]'),
              fields,
              advancedFields,
            )
          : [],
      );
    } catch (e) {
      setPresets([]);
      setPresetError(String(e));
    }
  }
  function storePresets(next: FilterPreset[]) {
    if (!persistenceKey) return false;
    try {
      localStorage.setItem(persistenceKey, JSON.stringify(next));
      setPresets(next);
      setPresetError('');
      return true;
    } catch (e) {
      setPresetError(String(e));
      return false;
    }
  }
  function savePreset() {
    if (
      invalid ||
      !presetName.trim() ||
      presets.some((p) => p.name === presetName.trim())
    )
      return;
    try {
      const next = decodeFilterPresets(
        [
          ...presets,
          {
            id: crypto.randomUUID(),
            name: presetName.trim(),
            filters: applied,
            advanced: advancedDraft.children.length ? advancedDraft : undefined,
          },
        ],
        fields,
        advancedFields,
      );
      if (storePresets(next)) {
        setPresetId(next.at(-1)!.id);
        setPresetName('');
      }
    } catch (e) {
      setPresetError(String(e));
    }
  }
  function loadPreset(id: string) {
    setPresetId(id);
    const preset = presets.find((p) => p.id === id);
    if (!preset) return;
    setDraft(structuredClone(preset.filters));
    setAdvancedDraft(
      preset.advanced ? structuredClone(preset.advanced) : createGroup(),
    );
    setMode(preset.advanced?.children.length ? 'advanced' : 'basic');
  }
  return (
    <DirectionProvider dir={dir}>
      <Sheet.Root
        open={open}
        onOpenChange={(next) => {
          if (next) {
            setDraft(filters);
            readPresets();
            setSearch('');
            setMode('basic');
            setAdvancedDraft(
              advanced ? structuredClone(advanced) : createGroup(),
            );
          }
          setOpen(next);
        }}
      >
        <Sheet.Trigger asChild>
          <Button
            type="button"
            variant="outline"
            className="tpl-filter-trigger"
            data-active={activeCount > 0}
          >
            <Filter size={16} />
            {t('فیلتر', 'Filters')}
            {activeCount > 0 && (
              <span className="tpl-filter-count">
                {fmt.format(activeCount)}
              </span>
            )}
          </Button>
        </Sheet.Trigger>
        <Sheet.Portal>
          <Sheet.Overlay className="tpl-filter-overlay" />
          <Sheet.Content className="tpl-filter-drawer" dir={dir}>
            <header className="tpl-filter-header">
              <div>
                <Sheet.Title>{t('فیلترهای جدول', 'Table filters')}</Sheet.Title>
                <Sheet.Description>
                  {t(
                    'شرط‌های موردنظر را تنظیم و سپس اعمال کنید.',
                    'Configure conditions, then apply them together.',
                  )}
                </Sheet.Description>
              </div>
              <Sheet.Close asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t('بستن', 'Close')}
                >
                  <X size={20} />
                </Button>
              </Sheet.Close>
            </header>
            <div className="tpl-filter-body">
              {persistenceKey && (
                <section
                  className="tpl-filter-presets"
                  aria-label={t('فیلترهای ذخیره‌شده', 'Saved filters')}
                >
                  <div className="tpl-filter-field-heading">
                    <span>
                      <Bookmark size={15} />
                      {t('فیلترهای ذخیره‌شده', 'Saved filters')}
                    </span>
                  </div>
                  <div className="tpl-filter-preset-row">
                    <SelectField
                      dir={dir}
                      label={t('انتخاب فیلتر ذخیره‌شده', 'Choose saved filter')}
                      value={presetId}
                      options={presets.map((p) => ({
                        value: p.id,
                        label: p.name,
                      }))}
                      onChange={loadPreset}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={!presetId}
                      aria-label={t(
                        'حذف فیلتر ذخیره‌شده',
                        'Delete saved filter',
                      )}
                      onClick={() => {
                        if (
                          storePresets(presets.filter((p) => p.id !== presetId))
                        )
                          setPresetId('');
                      }}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                  <div className="tpl-filter-preset-row">
                    <Input
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      aria-label={t('نام فیلتر', 'Filter name')}
                      placeholder={t('نام فیلتر جدید', 'New filter name')}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        !!presetError ||
                        invalid ||
                        !presetName.trim() ||
                        presets.some((p) => p.name === presetName.trim())
                      }
                      onClick={savePreset}
                    >
                      {t('ذخیره', 'Save')}
                    </Button>
                  </div>
                  {presetError && (
                    <p role="alert" className="tpl-filter-error">
                      {presetError}
                    </p>
                  )}
                </section>
              )}

              {advancedFields && (
                <SegmentedControl
                  label={t('نوع فیلتر', 'Filter mode')}
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'basic', label: t('ساده', 'Basic') },
                    { value: 'advanced', label: t('پیشرفته', 'Advanced') },
                  ]}
                />
              )}
              {mode === 'advanced' && advancedFields ? (
                <>
                  <p className="tpl-filter-muted">
                    {t(
                      'شروط پیشرفته با فیلترهای ساده ترکیب می‌شوند.',
                      'Advanced conditions combine with basic filters.',
                    )}
                  </p>
                  <GroupEditor
                    node={advancedDraft}
                    fields={advancedFields}
                    onChange={setAdvancedDraft}
                    locale={locale}
                    dir={dir}
                    t={t}
                  />
                </>
              ) : (
                <>
                  {fields.length > 6 && (
                    <div className="tpl-search tpl-filter-search">
                      <Search size={16} />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('یافتن فیلتر…', 'Find a filter…')}
                        aria-label={t('جست‌وجوی فیلترها', 'Find filters')}
                      />
                    </div>
                  )}
                  {shown.map((field) => (
                    <FilterEditor
                      key={field.id}
                      field={field}
                      value={getValue(field.id)}
                      onChange={(value) => setField(field.id, value)}
                      locale={locale}
                      dir={dir}
                    />
                  ))}
                  {!shown.length && (
                    <p className="tpl-filter-muted">
                      {t('فیلتری یافت نشد.', 'No filters found.')}
                    </p>
                  )}
                </>
              )}
            </div>
            <footer className="tpl-filter-footer">
              <div className="tpl-filter-footer-info">
                <span>
                  {fmt.format(
                    applied.length + (advancedDraft.children.length ? 1 : 0),
                  )}{' '}
                  {t('فیلتر تنظیم‌شده', 'filters configured')}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!draft.length && !advancedDraft.children.length}
                  onClick={() => {
                    setDraft([]);
                    setAdvancedDraft(createGroup());
                  }}
                >
                  {t('پاک‌کردن همه', 'Clear all')}
                </Button>
              </div>
              <div className="tpl-filter-actions">
                <Button
                  type="button"
                  disabled={invalid}
                  onClick={() => {
                    if (!invalid) {
                      onApply(
                        applied,
                        advancedFields && advancedDraft.children.length
                          ? advancedDraft
                          : undefined,
                      );
                      setOpen(false);
                    }
                  }}
                >
                  <Check size={16} />
                  {t('اعمال فیلترها', 'Apply filters')}
                </Button>
                <Sheet.Close asChild>
                  <Button variant="outline" type="button">
                    {t('لغو', 'Cancel')}
                  </Button>
                </Sheet.Close>
              </div>
              {invalid && (
                <p role="status" className="tpl-filter-error">
                  {t(
                    'ابتدا خطاهای فیلترها را اصلاح کنید.',
                    'Correct the filter errors before applying.',
                  )}
                </p>
              )}
            </footer>
          </Sheet.Content>
        </Sheet.Portal>
      </Sheet.Root>
    </DirectionProvider>
  );
}

export function ActiveTableFilters({
  fields,
  filters,
  onChange,
  extra,
  onClearAll,
  locale = 'en',
}: {
  fields: FilterField[];
  filters: FilterEntry[];
  onChange: (filters: FilterEntry[]) => void;
  extra?: ReactNode;
  onClearAll?: () => void;
  locale?: string;
}) {
  const t = translator(locale);
  if (!filters.length && !extra) return null;
  const formatDate = (value: string) => {
    const d = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(d.getTime())
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeZone: 'UTC',
        }).format(d)
      : value;
  };
  const summary = (value: unknown, field?: FilterField) => {
    if (!isTypedFilter(value)) return '';
    if (value.kind === 'text') return value.value;
    if (value.kind === 'set')
      return value.values
        .map((v) => field?.options?.find((o) => o.value === v)?.label ?? v)
        .join(t('، ', ', '));
    const format = value.kind === 'date' ? formatDate : (v: string) => v;
    return [
      value.min && `${t('از', 'From')} ${format(value.min)}`,
      value.max && `${t('تا', 'To')} ${format(value.max)}`,
    ]
      .filter(Boolean)
      .join(' · ');
  };
  return (
    <div
      className="tpl-active-filters"
      aria-label={t('فیلترهای فعال', 'Active filters')}
    >
      {filters.map((filter) => {
        const field = fields.find((f) => f.id === filter.id),
          label = field?.label ?? filter.id;
        return (
          <ActionButton
            type="button"
            className="tpl-active-filter"
            key={filter.id}
            onClick={() => onChange(filters.filter((f) => f.id !== filter.id))}
            aria-label={`${t('حذف فیلتر', 'Remove filter')} ${label}`}
            title={`${label}: ${summary(filter.value, field)}`}
          >
            <span>
              <strong>{label}</strong>
              {summary(filter.value, field) && (
                <>: {summary(filter.value, field)}</>
              )}
            </span>
            <X size={14} />
          </ActionButton>
        );
      })}
      {extra}
      <ActionButton
        type="button"
        className="tpl-active-clear"
        onClick={() => (onClearAll ? onClearAll() : onChange([]))}
      >
        {t('پاک‌کردن همه', 'Clear all')}
      </ActionButton>
    </div>
  );
}
