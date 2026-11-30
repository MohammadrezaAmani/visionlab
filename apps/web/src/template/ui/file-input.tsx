import * as React from 'react';
import { cn } from '@/lib/utils';
/** Semantically correct file input; styling is driven by a parent label or an explicit trigger. */
export const FileInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn('ui-file-input', className)}
    {...props}
    type="file"
    hidden
  />
));
FileInput.displayName = 'FileInput';

import { ActionButton } from './action-button';
export function FilePicker({
  children,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  children: React.ReactNode;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <ActionButton
        className={className}
        disabled={props.disabled}
        onClick={() => input.current?.click()}
      >
        {children}
      </ActionButton>
      <FileInput
        {...props}
        ref={input}
        onChange={(event) => {
          props.onChange?.(event);
          event.target.value = '';
        }}
      />
    </>
  );
}
