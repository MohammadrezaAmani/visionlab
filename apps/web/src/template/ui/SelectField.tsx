import { Select, SelectOption } from './select';

export type SelectChoice = { value: string; label: string; disabled?: boolean };
export type SelectFieldProps = {
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectChoice[];
  label: string;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  dir?: 'rtl' | 'ltr';
  className?: string;
  invalid?: boolean;
};

/** Radix reserves the empty string for its placeholder. Encode every option,
 * including the empty choice, without changing the caller's domain values. */
export function SelectField({
  value,
  onChange,
  options,
  label,
  id,
  disabled,
  placeholder,
  dir,
  className,
  invalid,
}: SelectFieldProps) {
  return (
    <Select
      value={value}
      clearUnmatched
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      aria-invalid={invalid || undefined}
      id={id}
      dir={dir}
      className={className}
      placeholder={placeholder ?? label}
      disabled={disabled || !options.length}
    >
      {options.map((option) => (
        <SelectOption
          key={option.value}
          value={option.value}
          disabled={option.disabled}
        >
          {option.label}
        </SelectOption>
      ))}
    </Select>
  );
}
