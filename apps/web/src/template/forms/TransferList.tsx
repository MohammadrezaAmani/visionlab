import { useId, useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Checkbox } from '../ui/checkbox';
import { filterOptions, transferSelection, type Option } from './select-model';
import './engineering-inputs.css';
export function TransferList({
  options,
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  invalid,
  maximum = Infinity,
  label,
}: {
  options: readonly Option[];
  value: readonly string[];
  onChange: (v: string[]) => void;
  id?: string;
  locale?: string;
  disabled?: boolean;
  invalid?: boolean;
  maximum?: number;
  label?: string;
}) {
  const uid = useId(),
    base = id ?? uid,
    rtl = /^(fa|ar|he|ur)(-|$)/i.test(locale),
    t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [leftQuery, setLeftQuery] = useState(''),
    [rightQuery, setRightQuery] = useState(''),
    [marked, setMarked] = useState<string[]>([]);
  const selected = new Set(value),
    all = new Map(options.map((o) => [o.value, o]));
  const available = filterOptions(
      [...all.values()].filter((o) => !selected.has(o.value)),
      leftQuery,
      locale,
    ),
    chosen = filterOptions(
      value.map((v) => all.get(v) ?? { value: v, label: v, disabled: true }),
      rightQuery,
      locale,
    );
  const candidates = available.filter((o) => !o.disabled),
    removable = chosen.filter((o) => !o.disabled);
  const move = (side: 'add' | 'remove', items: Option[]) => {
    onChange(
      transferSelection(
        value,
        options,
        items.map((o) => o.value),
        side,
        maximum,
      ),
    );
    setMarked([]);
  };
  const pane = (
    title: string,
    items: Option[],
    query: string,
    setQuery: (s: string) => void,
    side: 'add' | 'remove',
  ) => {
    const eligible = items.filter((o) => !o.disabled),
      checked = eligible.filter((o) => marked.includes(o.value)).length;
    return (
      <section className="eng-transfer-pane" aria-label={title}>
        <header>
          <strong>{title}</strong>
          <bdi>{new Intl.NumberFormat(locale).format(items.length)}</bdi>
        </header>
        <div className="tpl-search">
          <Search size={16} />
          <Input
            id={side === 'add' ? base : `${base}-selected`}
            value={query}
            disabled={disabled}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={`${t('جست‌وجو', 'Search')} ${title}`}
          />
        </div>
        <label className="eng-transfer-all">
          <Checkbox
            disabled={disabled || !eligible.length}
            checked={
              eligible.length > 0 && checked === eligible.length
                ? true
                : checked
                  ? 'indeterminate'
                  : false
            }
            onCheckedChange={(v) =>
              setMarked((prev) =>
                v === true
                  ? [...new Set([...prev, ...eligible.map((o) => o.value)])]
                  : prev.filter((x) => !eligible.some((o) => o.value === x)),
              )
            }
          />
          {t('انتخاب نتایج', 'Select results')}
        </label>
        <div className="eng-transfer-options">
          {items.length ? (
            items.map((o) => (
              <label key={o.value}>
                <Checkbox
                  disabled={disabled || o.disabled}
                  checked={marked.includes(o.value)}
                  onCheckedChange={(v) =>
                    setMarked((prev) =>
                      v === true
                        ? [...new Set([...prev, o.value])]
                        : prev.filter((x) => x !== o.value),
                    )
                  }
                />
                <span>{o.label}</span>
              </label>
            ))
          ) : (
            <small>{t('گزینه‌ای نیست', 'No options')}</small>
          )}
        </div>
      </section>
    );
  };
  return (
    <div
      className="eng-input"
      role="group"
      aria-label={label ?? t('انتقال گزینه‌ها', 'Transfer options')}
      aria-invalid={invalid}
      dir={rtl ? 'rtl' : 'ltr'}
    >
      <div className="eng-transfer">
        {pane(
          t('قابل انتخاب', 'Available'),
          available,
          leftQuery,
          setLeftQuery,
          'add',
        )}
        <div className="eng-transfer-actions">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              disabled ||
              value.length >= maximum ||
              !candidates.some((o) => marked.includes(o.value))
            }
            onClick={() =>
              move(
                'add',
                candidates.filter((o) => marked.includes(o.value)),
              )
            }
          >
            {rtl ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}{' '}
            {t('افزودن', 'Add')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              disabled || !removable.some((o) => marked.includes(o.value))
            }
            onClick={() =>
              move(
                'remove',
                removable.filter((o) => marked.includes(o.value)),
              )
            }
          >
            {rtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}{' '}
            {t('حذف', 'Remove')}
          </Button>
        </div>
        {pane(
          t('انتخاب‌شده', 'Selected'),
          chosen,
          rightQuery,
          setRightQuery,
          'remove',
        )}
      </div>
      <small role="status">
        {new Intl.NumberFormat(locale).format(value.length)}
        {Number.isFinite(maximum)
          ? ` / ${new Intl.NumberFormat(locale).format(maximum)}`
          : ''}{' '}
        {t('انتخاب‌شده', 'selected')}
      </small>
    </div>
  );
}
