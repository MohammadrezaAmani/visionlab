import { Slider as Primitive } from '@/template/shadcn/slider';
import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
/** Single-value slider for existing player and settings callers. */
export function Slider({
  min = 0,
  max = 100,
  step = 1,
  value = 0,
  dir,
  disabled,
  className,
  style,
  onChange,
  ...props
}: {
  min?: number | string;
  max?: number | string;
  step?: number | string;
  value?: number | string;
  dir?: 'ltr' | 'rtl';
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  'aria-label'?: string;
  onChange?: (event: { target: { value: string } }) => void;
}) {
  return (
    <Primitive
      {...props}
      className={cn('ui-slider', className)}
      dir={dir}
      min={Number(min)}
      max={Number(max)}
      step={Number(step)}
      value={[Number(value)]}
      disabled={disabled}
      style={style}
      onValueChange={(values) => {
        if (values[0] !== undefined)
          onChange?.({ target: { value: String(values[0]) } });
      }}
    />
  );
}
