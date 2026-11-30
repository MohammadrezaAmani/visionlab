import type { ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/template/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/template/shadcn/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/template/shadcn/dropdown-menu';

export type ActionConfirmation = {
  title: string;
  description: string;
  confirmLabel?: string;
};
export type RowAction<T> = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** The first primary action gets a dedicated button; remaining actions go in the menu. */
  primary?: boolean;
  destructive?: boolean;
  disabled?: boolean | string;
  confirmation?: ActionConfirmation;
  successMessage?: string;
  onRun: (row: T) => void | Promise<void>;
};

export function RowActions<T>({
  actions,
  rowLabel,
  locale,
  dir,
  busy,
  onAction,
}: {
  actions: readonly RowAction<T>[];
  rowLabel: string;
  locale: string;
  dir: 'rtl' | 'ltr';
  busy: boolean;
  onAction: (id: string) => void;
}) {
  const label = locale.startsWith('fa') ? 'عملیات' : 'Actions';
  const primary = actions.find(
    (action) => action.primary && !action.destructive && action.icon,
  );
  const menu = actions.filter((action) => action !== primary);
  if (!actions.length) return null;
  return (
    <div
      className="tpl-row-actions"
      dir={dir}
      role="group"
      aria-label={`${label}: ${rowLabel}`}
    >
      {primary && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="tpl-action-icon"
          disabled={busy || !!primary.disabled}
          title={
            typeof primary.disabled === 'string'
              ? primary.disabled
              : primary.label
          }
          aria-label={`${primary.label}: ${rowLabel}`}
          onClick={() => onAction(primary.id)}
        >
          {primary.icon}
        </Button>
      )}
      {!!menu.length && (
        <DropdownMenu dir={dir} modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="tpl-action-icon"
              disabled={busy}
              title={label}
              aria-label={`${label}: ${rowLabel}`}
            >
              <MoreHorizontal size={19} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            style={{ direction: dir }}
            align="end"
            className="tpl-dropdown-menu tpl-row-action-menu"
          >
            {menu.map((action) => (
              <DropdownMenuItem
                key={action.id}
                disabled={busy || !!action.disabled}
                className="tpl-row-action-item"
                data-danger={!!action.destructive}
                onSelect={() => onAction(action.id)}
              >
                {action.icon}
                <span>
                  {action.label}
                  {typeof action.disabled === 'string' && (
                    <small>{action.disabled}</small>
                  )}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

export function ActionConfirmDialog({
  confirmation,
  destructive,
  busy,
  error,
  locale,
  dir,
  onCancel,
  onConfirm,
}: {
  confirmation: ActionConfirmation | null;
  destructive?: boolean;
  busy: boolean;
  error: string;
  locale: string;
  dir: 'rtl' | 'ltr';
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  return (
    <Dialog
      open={!!confirmation}
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      {confirmation && (
        <DialogContent
          dir={dir}
          className="tpl-select-dialog tpl-action-dialog"
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogTitle>{confirmation.title}</DialogTitle>
          <DialogDescription>{confirmation.description}</DialogDescription>
          {error && (
            <div className="tpl-error" role="alert">
              {error}
            </div>
          )}
          <div className="tpl-action-dialog-footer">
            <Button
              type="button"
              variant={destructive ? 'destructive' : 'default'}
              disabled={busy}
              onClick={onConfirm}
            >
              {busy
                ? t('در حال انجام…', 'Working…')
                : (confirmation.confirmLabel ?? t('تأیید', 'Confirm'))}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onCancel}
              autoFocus
            >
              {t('لغو', 'Cancel')}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
