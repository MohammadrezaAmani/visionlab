import { Checkbox as Primitive } from '@/template/shadcn/checkbox';
import type { ComponentProps } from 'react';
export type CheckboxProps = Omit<
  ComponentProps<typeof Primitive>,
  'onChange'
> & { onChange?: (event: { target: { checked: boolean } }) => void };
export function Checkbox({
  onChange,
  onCheckedChange,
  ...props
}: CheckboxProps) {
  return (
    <Primitive
      {...props}
      onCheckedChange={(next) => {
        onCheckedChange?.(next);
        onChange?.({ target: { checked: next === true } });
      }}
    />
  );
}
