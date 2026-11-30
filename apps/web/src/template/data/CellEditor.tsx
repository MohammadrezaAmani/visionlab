import { NumericInput, ColorInput } from '../forms/controls';
import { CalendarPicker } from '../forms/CalendarPicker';
import { parseDecimal } from '../forms/model';
import { SelectField } from '../ui/SelectField';
import { Checkbox } from '../ui/checkbox';
import { Input } from '../ui/Input';
import type { GridEditor } from './grid-model';
/** One typed cell editor for inline table edits and batch grid edits. */
export function CellEditor({
  kind = 'text',
  label,
  value,
  onChange,
  options = [],
  locale = 'en',
  dir,
  disabled,
  autoFocus,
  onEnter,
  onEscape,
}: {
  kind?: GridEditor;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options?: readonly { value: string; label: string }[];
  locale?: string;
  dir: 'rtl' | 'ltr';
  disabled?: boolean;
  autoFocus?: boolean;
  onEnter?: () => void;
  onEscape?: () => void;
}) {
  if (kind === 'number')
    return (
      <NumericInput
        aria-label={label}
        locale={locale}
        disabled={disabled}
        value={parseDecimal(value) ?? value}
        onInvalid={onChange}
        onChange={(v) => onChange(v === undefined ? '' : String(v))}
      />
    );
  if (kind === 'date')
    return (
      <CalendarPicker
        locale={locale}
        dir={dir}
        disabled={disabled}
        value={value ? [value] : []}
        onChange={(v) => onChange(v[0] ?? '')}
      />
    );
  if (kind === 'select')
    return (
      <SelectField
        label={label}
        dir={dir}
        value={value}
        onChange={onChange}
        options={[...options]}
        disabled={disabled}
      />
    );
  if (kind === 'boolean')
    return (
      <div className="tpl-row">
        <Checkbox
          checked={value === 'true'}
          onCheckedChange={(v) => onChange(String(v === true))}
          aria-label={label}
          disabled={disabled}
        />
        <span>
          {value === 'true'
            ? locale.startsWith('fa')
              ? 'فعال'
              : 'On'
            : locale.startsWith('fa')
              ? 'غیرفعال'
              : 'Off'}
        </span>
      </div>
    );
  if (kind === 'color')
    return (
      <ColorInput
        locale={locale}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    );
  return (
    <Input
      autoFocus={autoFocus}
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onEnter) {
          e.preventDefault();
          onEnter();
        }
        if (e.key === 'Escape' && onEscape) {
          e.preventDefault();
          onEscape();
        }
      }}
    />
  );
}
