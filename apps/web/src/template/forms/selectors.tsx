import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/template/shadcn/dialog';
import { Button } from '../ui/Button';
import { TreeView } from '../ui/TreeView';
import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SearchSelect, type Option } from './controls';
import { flattenTree, cascadeLevels, type TreeOption } from './hierarchy';
export type { TreeOption };
export function TreeSelect({
  nodes,
  value,
  onChange,
  includeBranches = false,
  multiple = false,
  locale = 'en',
  disabled,
  id,
}: {
  nodes: TreeOption[];
  value: string[];
  onChange: (value: string[]) => void;
  includeBranches?: boolean;
  multiple?: boolean;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const options = useMemo(
    () => flattenTree(nodes, includeBranches),
    [nodes, includeBranches],
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className="tpl-select-trigger"
        >
          <span>
            {value.length
              ? value
                  .map((v) => options.find((o) => o.value === v)?.label ?? v)
                  .join(', ')
              : t('انتخاب از درخت', 'Choose from tree')}
          </span>
          <ChevronDown size={16} />
        </Button>
      </DialogTrigger>
      <DialogContent dir={dir} className="tpl-select-dialog">
        <DialogTitle>
          {t('انتخاب سلسله‌مراتبی', 'Hierarchical selection')}
        </DialogTitle>
        <DialogDescription>
          {t(
            'شاخه‌ها را باز کنید یا جست‌وجو کنید.',
            'Expand branches or search.',
          )}
        </DialogDescription>
        <TreeView
          nodes={nodes}
          value={value}
          onChange={onChange}
          multiple={multiple}
          includeBranches={includeBranches}
          locale={locale}
          label={t('گزینه‌ها', 'Options')}
          disabled={disabled}
          onActivate={() => setOpen(false)}
        />
        {multiple && (
          <Button type="button" onClick={() => setOpen(false)}>
            {t('تأیید', 'Done')} ({value.length})
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CascadingSelect({
  nodes,
  value,
  onChange,
  labels,
  locale = 'en',
  disabled,
  id,
}: {
  nodes: TreeOption[];
  value: string[];
  onChange: (path: string[]) => void;
  labels?: string[];
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const levels = cascadeLevels(nodes, value);
  return (
    <div className="tpl-cascade">
      {levels.map((level, i) => (
        <div key={i}>
          <label>
            {labels?.[i] ??
              (locale.startsWith('fa') ? `سطح ${i + 1}` : `Level ${i + 1}`)}
          </label>
          <SearchSelect
            id={i === 0 ? id : undefined}
            options={level.options.map((n) => ({
              value: n.id,
              label: n.label,
              disabled: n.disabled,
            }))}
            value={level.value ? [level.value] : []}
            onChange={(next) => onChange([...value.slice(0, i), ...next])}
            locale={locale}
            disabled={disabled}
          />
        </div>
      ))}
    </div>
  );
}
// Region/language datasets are intentionally provided by the consumer; labels come from Intl, not guessed data.
export function LocalizedCodeSelect({
  codes,
  kind,
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
}: {
  codes: string[];
  kind: 'region' | 'language' | 'currency';
  value: string;
  onChange: (v: string) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const options = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: kind });
    return codes
      .map((code) => {
        let label = code;
        try {
          label = names.of(code) ?? code;
        } catch {}
        return { value: code, label };
      })
      .sort((a, b) => a.label.localeCompare(b.label, locale));
  }, [codes, kind, locale]);
  return (
    <SearchSelect
      id={id}
      options={options}
      value={value ? [value] : []}
      onChange={(v) => onChange(v[0] ?? '')}
      locale={locale}
      disabled={disabled}
    />
  );
}
export function TimezoneSelect({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const options = useMemo<Option[]>(() => {
    const zones =
      typeof Intl.supportedValuesOf === 'function'
        ? Intl.supportedValuesOf('timeZone')
        : [];
    return [...new Set(['UTC', ...zones, value].filter(Boolean))].map(
      (zone) => ({
        value: zone,
        label: zone.replaceAll('_', ' '),
        group: zone.split('/')[0],
      }),
    );
  }, [value]);
  return (
    <SearchSelect
      id={id}
      options={options}
      value={value ? [value] : []}
      onChange={(v) => onChange(v[0] ?? '')}
      locale={locale}
      disabled={disabled}
    />
  );
}
