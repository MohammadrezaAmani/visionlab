import { cn } from '@/lib/utils';
import type { ComponentProps } from 'react';
import { Button as RegistryButton } from '@/template/shadcn/button';

export type ButtonProps = ComponentProps<typeof RegistryButton>;

/** Keep the registry's behavior, variants, asChild and React 19 ref contract.
 * Layout tokens are ours, not a consequence of the selected registry preset. */
export function Button({
  size = 'default',
  variant = 'default',
  className,
  ...props
}: ButtonProps) {
  return (
    <RegistryButton
      {...props}
      className={cn('ui-button', className)}
      size={size}
      variant={variant}
      data-tpl-button=""
      data-tpl-size={size ?? 'default'}
      data-tpl-variant={variant ?? 'default'}
    />
  );
}
