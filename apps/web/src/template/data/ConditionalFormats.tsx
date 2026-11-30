import { useState } from 'react';
import { PaintBucket, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import {
  Dialog,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogTrigger,
} from '../ui/dialog';
import {
  decodeConditionalRules,
  type ConditionalRule,
  type Region,
  type SheetLayout,
} from './worksheet-model';
export function ConditionalFormats({
  region,
  layout,
  rows,
  columns,
  locale,
  onChange,
}: {
  region: Region;
  layout: SheetLayout;
  rows: number;
  columns: number;
  locale: string;
  onChange: (layout: SheetLayout) => void;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [operator, setOperator] =
      useState<ConditionalRule['operator']>('greater'),
    [value, setValue] = useState(''),
    [color, setColor] = useState('#bbf7d0'),
    [error, setError] = useState('');
  const options = [
    { value: 'greater', label: t('بزرگ‌تر از', 'Greater than') },
    { value: 'less', label: t('کوچک‌تر از', 'Less than') },
    { value: 'equal', label: t('برابر', 'Equals') },
    { value: 'contains', label: t('شامل', 'Contains') },
    { value: 'empty', label: t('خالی', 'Empty') },
  ];
  const palette = ['#bbf7d0', '#fecaca', '#fde68a', '#bfdbfe', '#ddd6fe'];
  const range = (r: Region) =>
    `R${r.r0 + 1}C${r.c0 + 1}:R${r.r1 + 1}C${r.c1 + 1}`;
  function add() {
    try {
      const rules = decodeConditionalRules(
        [
          ...(layout.rules ?? []),
          { id: crypto.randomUUID(), region, operator, value, color },
        ],
        rows,
        columns,
      );
      onChange({ ...layout, rules });
      setError('');
      setValue('');
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost">
          <PaintBucket size={15} />
          {t('قالب شرطی', 'Conditional format')}
        </Button>
      </DialogTrigger>
      <DialogContent dir={dir} className="worksheet-rules">
        <DialogTitle>
          {t('قالب‌بندی شرطی', 'Conditional formatting')}
        </DialogTitle>
        <DialogDescription>
          <bdi>{range(region)}</bdi> —{' '}
          {t(
            'رنگ سلول بر اساس نتیجه محاسبه تغییر می‌کند.',
            'Color cells based on their calculated value.',
          )}
        </DialogDescription>
        <SelectField
          dir={dir}
          label={t('شرط', 'Condition')}
          value={operator}
          options={options}
          onChange={(v) => setOperator(v as ConditionalRule['operator'])}
        />
        {operator !== 'empty' && (
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={t('مقدار شرط', 'Condition value')}
          />
        )}
        <div className="sheet-rule-palette">
          {palette.map((c) => (
            <Button
              key={c}
              size="icon-sm"
              variant="outline"
              aria-label={c}
              aria-pressed={c === color}
              onClick={() => setColor(c)}
            >
              <span
                style={{
                  background: c,
                  width: 16,
                  height: 16,
                  borderRadius: 3,
                }}
              />
            </Button>
          ))}
        </div>
        <Button type="button" onClick={add}>
          {t('افزودن قانون', 'Add rule')}
        </Button>
        {error && <small role="alert">{error}</small>}
        <div className="sheet-rule-list">
          {(layout.rules ?? []).map((rule) => (
            <div key={rule.id} className="tpl-row">
              <span
                style={{
                  background: rule.color,
                  width: 14,
                  height: 14,
                  borderRadius: 3,
                }}
              />
              <bdi>{range(rule.region)}</bdi>
              <span>
                {options.find((o) => o.value === rule.operator)?.label}{' '}
                {rule.value}
              </span>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={t('حذف قانون', 'Remove rule')}
                onClick={() =>
                  onChange({
                    ...layout,
                    rules: layout.rules?.filter((r) => r.id !== rule.id),
                  })
                }
              >
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
