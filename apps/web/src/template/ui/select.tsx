import * as React from 'react';
import {
  Select as Root,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/template/shadcn/select';
import { Direction } from 'radix-ui';
import { cn } from '@/lib/utils';

/** Declarative options, rendered by the shared Radix-based Select. */
export function SelectOption(_props: {
  value: string | number;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return null;
}
export type SelectChange = { target: { value: string } };
type Props = {
  value?: string | number;
  defaultValue?: string | number;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  children: React.ReactNode;
  placeholder?: string;
  onChange?: (event: SelectChange) => void;
  dir?: 'ltr' | 'rtl';
  clearUnmatched?: boolean;
};
const encode = (value: string) => `option:${value}`;
export function Select({
  value,
  defaultValue,
  disabled,
  required,
  name,
  id,
  className,
  style,
  children,
  placeholder,
  onChange,
  dir,
  clearUnmatched,
  ...props
}: Props) {
  const direction = Direction.useDirection(dir);
  const options = React.Children.toArray(children).filter(
    (
      node,
    ): node is React.ReactElement<React.ComponentProps<typeof SelectOption>> =>
      React.isValidElement(node) && node.type === SelectOption,
  );
  const [internal, setInternal] = React.useState(
    defaultValue === undefined ? '' : String(defaultValue),
  );
  const [hasDefault, setHasDefault] = React.useState(
    defaultValue !== undefined,
  );
  const trigger = React.useRef<HTMLButtonElement>(null);
  const current = value === undefined ? internal : String(value);
  const matched = options.some((o) => String(o.props.value) === current);
  const selected =
    (value === undefined && !hasDefault) ||
    ((clearUnmatched || required) && !matched)
      ? ''
      : encode(current);
  // Reset uncontrolled values when embedded in a real HTML form. The hidden
  // field submits the original domain value, never Radix's encoded sentinel.
  React.useEffect(() => {
    const form = trigger.current?.closest('form');
    if (!form) return;
    const reset = () => {
      if (value === undefined) {
        setInternal(defaultValue === undefined ? '' : String(defaultValue));
        setHasDefault(defaultValue !== undefined);
      }
    };
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [value, defaultValue]);
  return (
    <>
      <Root
        dir={direction}
        value={selected}
        disabled={disabled}
        required={required}
        onValueChange={(next) => {
          const option = options.find(
            (o) => encode(String(o.props.value)) === next,
          );
          if (!option || option.props.disabled) return;
          const domain = String(option.props.value);
          if (value === undefined) {
            setInternal(domain);
            setHasDefault(true);
          }
          onChange?.({ target: { value: domain } });
        }}
      >
        <SelectTrigger
          ref={trigger}
          id={id}
          dir={direction}
          style={style}
          aria-label={props['aria-label']}
          aria-invalid={props['aria-invalid']}
          className={cn('ui-select-trigger', 'tpl-dropdown-trigger', className)}
        >
          <SelectValue placeholder={placeholder ?? '—'} />
        </SelectTrigger>
        <SelectContent
          dir={direction}
          position="popper"
          align="start"
          className="tpl-dropdown-menu"
        >
          {options.map((option) => (
            <SelectItem
              key={String(option.props.value)}
              value={encode(String(option.props.value))}
              disabled={option.props.disabled}
            >
              {option.props.children}
            </SelectItem>
          ))}
        </SelectContent>
      </Root>
      {name && (
        <input
          type="hidden"
          hidden
          name={name}
          value={matched ? current : ''}
          disabled={disabled}
        />
      )}
    </>
  );
}
