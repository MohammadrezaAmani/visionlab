import { useState } from 'react';
import { Plus, Trash2, ChevronDown } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import { Checkbox } from '../ui/checkbox';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/template/shadcn/collapsible';
import { NumericInput } from './controls';
import { replaceJSON, type JSONValue } from './structured-model';
const kind = (v: JSONValue) =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
const initial = (type: string): JSONValue =>
  type === 'array'
    ? []
    : type === 'object'
      ? {}
      : type === 'number'
        ? 0
        : type === 'boolean'
          ? false
          : type === 'null'
            ? null
            : '';
export function StructuredInput({
  value,
  onChange,
  locale = 'en',
  disabled,
  allowStructure = true,
  id,
}: {
  value: JSONValue;
  onChange: (v: JSONValue) => void;
  locale?: string;
  disabled?: boolean;
  allowStructure?: boolean;
  id?: string;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [newKey, setNewKey] = useState(''),
    [error, setError] = useState('');
  const container = value !== null && typeof value === 'object',
    array = Array.isArray(value),
    entries: [string, JSONValue][] = container ? Object.entries(value) : [];
  function remove(key: string) {
    if (Array.isArray(value))
      onChange(value.filter((_, i) => String(i) !== key));
    else if (container)
      onChange(Object.fromEntries(entries.filter(([k]) => k !== key)));
  }
  function add() {
    if (Array.isArray(value)) onChange([...value, '']);
    else if (container) {
      const key = newKey.trim();
      if (!key || Object.hasOwn(value, key)) {
        setError(
          t('نام کلید تکراری یا خالی است', 'Key is empty or already exists'),
        );
        return;
      }
      onChange(Object.fromEntries([...entries, [key, '']]));
      setNewKey('');
      setError('');
    }
  }
  return (
    <div className="tpl-structured" dir={dir}>
      {allowStructure && (
        <SelectField
          id={id}
          label={t('نوع مقدار', 'Value type')}
          dir={dir}
          value={kind(value)}
          disabled={disabled}
          options={[
            { value: 'string', label: t('متن', 'Text') },
            { value: 'number', label: t('عدد', 'Number') },
            { value: 'boolean', label: t('منطقی', 'Boolean') },
            { value: 'null', label: 'null' },
            { value: 'object', label: t('شیء', 'Object') },
            { value: 'array', label: t('آرایه', 'Array') },
          ]}
          onChange={(v) => {
            if (v !== kind(value)) onChange(initial(v));
          }}
        />
      )}
      {typeof value === 'string' ? (
        <Input
          id={allowStructure ? undefined : id}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : typeof value === 'number' ? (
        <NumericInput
          id={allowStructure ? undefined : id}
          disabled={disabled}
          value={value}
          onChange={(v) => {
            if (v !== undefined) onChange(v);
          }}
        />
      ) : typeof value === 'boolean' ? (
        <Checkbox
          checked={value}
          disabled={disabled}
          onCheckedChange={(v) => onChange(v === true)}
          aria-label={t('مقدار منطقی', 'Boolean value')}
        />
      ) : null}
      {container && (
        <div className="tpl-structured-list">
          {entries.map(([key, child]) => (
            <Collapsible key={key} defaultOpen>
              <div className="tpl-structured-head">
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost">
                    <ChevronDown size={15} />
                    <bdi>{array ? `#${Number(key) + 1}` : key}</bdi>
                    <small>{kind(child)}</small>
                  </Button>
                </CollapsibleTrigger>
                {allowStructure && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${t('حذف', 'Remove')} ${key}`}
                    disabled={disabled}
                    onClick={() => remove(key)}
                  >
                    <Trash2 size={15} />
                  </Button>
                )}
              </div>
              <CollapsibleContent>
                <StructuredInput
                  value={child}
                  onChange={(v) => onChange(replaceJSON(value, [key], v))}
                  locale={locale}
                  disabled={disabled}
                  allowStructure={allowStructure}
                />
              </CollapsibleContent>
            </Collapsible>
          ))}
          {allowStructure && (
            <div className="tpl-row">
              {!array && (
                <Input
                  aria-label={t('کلید جدید', 'New key')}
                  value={newKey}
                  disabled={disabled}
                  onChange={(e) => setNewKey(e.target.value)}
                />
              )}
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={add}
              >
                <Plus size={15} />
                {t('افزودن', 'Add')}
              </Button>
            </div>
          )}
          {error && (
            <small role="alert" className="tpl-error">
              {error}
            </small>
          )}
        </div>
      )}
    </div>
  );
}
