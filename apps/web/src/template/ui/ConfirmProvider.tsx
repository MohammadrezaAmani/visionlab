import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/template/shadcn/alert-dialog';
import { Button } from './Button';

type Confirmation = {
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
};
type Request = Confirmation & { resolve: (accepted: boolean) => void };
const Context = createContext<
  ((request: Confirmation) => Promise<boolean>) | null
>(null);
/** A single confirmation host prevents overlapping native dialogs and resolves cancellation on unmount. */
export function ConfirmProvider({
  children,
  locale,
  dir,
  actionLabels,
}: {
  children: ReactNode;
  locale: string;
  actionLabels?: { cancel: string; confirm: string };
  dir: 'rtl' | 'ltr';
}) {
  const active = useRef<Request | null>(null);
  const [request, setRequest] = useState<Request | null>(null);
  const confirm = (details: Confirmation) =>
    new Promise<boolean>((resolve) => {
      if (active.current) {
        resolve(false);
        return;
      }
      const next = { ...details, resolve };
      active.current = next;
      setRequest(next);
    });
  function finish(accepted: boolean) {
    const current = active.current;
    if (!current) return;
    active.current = null;
    setRequest(null);
    current.resolve(accepted);
  }
  useEffect(
    () => () => {
      active.current?.resolve(false);
      active.current = null;
    },
    [],
  );
  const fa = locale.startsWith('fa');
  return (
    <Context.Provider value={confirm}>
      {children}
      <AlertDialog
        open={!!request}
        onOpenChange={(open) => {
          if (!open) finish(false);
        }}
      >
        {request && (
          <AlertDialogContent dir={dir} className="tpl-select-dialog">
            <AlertDialogTitle>{request.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {request.description}
            </AlertDialogDescription>
            <div className="tpl-confirm-actions">
              <AlertDialogCancel asChild>
                <Button
                  type="button"
                  variant="outline"
                  autoFocus
                  onClick={() => finish(false)}
                >
                  {actionLabels?.cancel ?? (fa ? 'لغو' : 'Cancel')}
                </Button>
              </AlertDialogCancel>
              <AlertDialogAction asChild>
                <Button
                  type="button"
                  variant={request.destructive ? 'destructive' : 'default'}
                  onClick={() => finish(true)}
                >
                  {request.confirmLabel ??
                    actionLabels?.confirm ??
                    (fa ? 'تأیید' : 'Confirm')}
                </Button>
              </AlertDialogAction>
            </div>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </Context.Provider>
  );
}
export function useConfirm() {
  const confirm = useContext(Context);
  if (!confirm) throw new Error('ConfirmProvider is required');
  return confirm;
}
