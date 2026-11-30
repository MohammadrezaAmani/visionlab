import * as React from 'react';
import { Textarea as Primitive } from '@/template/shadcn/textarea';
import { cn } from '@/lib/utils';
export const Textarea = React.forwardRef<
  React.ComponentRef<typeof Primitive>,
  React.ComponentProps<typeof Primitive>
>(({ className, ...props }, ref) => (
  <Primitive
    {...props}
    ref={ref}
    className={cn('ui-input ui-textarea', className)}
  />
));
Textarea.displayName = 'Textarea';
