import * as React from 'react';
import { Input as Primitive } from '@/template/shadcn/input';
import { cn } from '@/lib/utils';
export const Input = React.forwardRef<
  React.ComponentRef<typeof Primitive>,
  React.ComponentProps<typeof Primitive>
>(({ className, ...props }, ref) => (
  <Primitive {...props} ref={ref} className={cn('ui-input', className)} />
));
Input.displayName = 'Input';
