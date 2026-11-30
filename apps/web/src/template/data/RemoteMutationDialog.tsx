import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/checkbox';
import { Textarea } from '../ui/Textarea';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import type { RemoteRecord } from './http-page-source';
import {
  makeDelete,
  makeUpdate,
  MutationFailure,
  recordVersion,
  type MutationPolicy,
  type VersionedMutation,
  type MutationResult,
} from './remote-mutations';

export type RemoteEdit = { row: RemoteRecord; operation: 'update' | 'delete' };
/** Keep the original revision throughout editing, including confirmation. */
export function RemoteMutationDialog({
  edit,
  policy,
  run,
  locale,
  onClose,
  onPending,
  onReconcile,
  onCommitted,
}: {
  edit: RemoteEdit;
  policy: MutationPolicy;
  run: (
    mutation: VersionedMutation,
    signal: AbortSignal,
  ) => Promise<MutationResult>;
  locale: string;
  onClose: () => void;
  onPending: (mutation: VersionedMutation | undefined) => void;
  onReconcile: () => void;
  onCommitted?: () => void;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      policy.editableFields.map((field) => [
        field,
        JSON.stringify(
          Object.hasOwn(edit.row, field) ? edit.row[field] : null,
          null,
          2,
        ) ?? 'null',
      ]),
    ),
  );
  const [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [blocked, setBlocked] = useState(false);
  const flight = useRef<AbortController | null>(null),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flight.current?.abort();
    };
  }, []);
  const version = recordVersion(edit.row, policy);
  async function submit() {
    if (flight.current || blocked) return;
    let mutation: VersionedMutation;
    try {
      const requestId = crypto.randomUUID();
      mutation =
        edit.operation === 'delete'
          ? makeDelete(edit.row, policy, requestId)
          : makeUpdate(
              edit.row,
              Object.fromEntries(selected.map((key) => [key, draft[key]!])),
              policy,
              requestId,
            );
    } catch (e) {
      setError(String(e));
      return;
    }
    const controller = new AbortController();
    flight.current = controller;
    setBusy(true);
    setError('');
    onPending(mutation);
    try {
      await run(mutation, controller.signal);
      if (mounted.current) {
        onReconcile();
        onCommitted?.();
        onClose();
      }
    } catch (e) {
      if (mounted.current) {
        setError(String(e));
        if (!(e instanceof MutationFailure) || e.outcome !== 'rejected') {
          setBlocked(true);
          onReconcile();
        }
      }
    } finally {
      flight.current = null;
      if (mounted.current) {
        onPending(undefined);
        setBusy(false);
      }
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !flight.current) onClose();
      }}
    >
      <DialogContent
        dir={locale.startsWith('fa') ? 'rtl' : 'ltr'}
        className="tpl-select-dialog ds-remote-mutation"
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogTitle>
          {edit.operation === 'delete'
            ? t('حذف رکورد سرور', 'Delete remote record')
            : t('ویرایش رکورد سرور', 'Edit remote record')}
        </DialogTitle>
        <DialogDescription>
          {t(
            'تغییر با نسخه فعلی رکورد بررسی می‌شود. سرور باید اعتبارسنجی و کنترل دسترسی را اجرا کند.',
            'The original record revision is checked. The server must enforce validation and authorization.',
          )}
        </DialogDescription>
        <dl className="ds-remote-record">
          <dt>ID</dt>
          <dd dir="ltr">{edit.row.id}</dd>
          <dt>{t('نسخه', 'Version')}</dt>
          <dd dir="ltr">{version}</dd>
        </dl>
        {edit.operation === 'delete' ? (
          <p>
            {t(
              'حذف در سرور انجام می‌شود و ممکن است قابل بازگشت نباشد.',
              'Deletion is performed on the server and may be irreversible.',
            )}
          </p>
        ) : (
          <div className="ds-remote-edit-fields">
            {policy.editableFields.map((key) => (
              <div key={key} className="ds-remote-edit-field">
                <label className="tpl-row">
                  <Checkbox
                    checked={selected.includes(key)}
                    disabled={busy || blocked}
                    onCheckedChange={(checked) =>
                      setSelected((old) =>
                        checked === true
                          ? [...old, key]
                          : old.filter((x) => x !== key),
                      )
                    }
                  />
                  <span dir="ltr">{key}</span>
                </label>
                <Textarea
                  dir="ltr"
                  aria-label={key}
                  disabled={!selected.includes(key) || busy || blocked}
                  value={draft[key] ?? ''}
                  onChange={(e) =>
                    setDraft((old) => ({ ...old, [key]: e.target.value }))
                  }
                />
              </div>
            ))}
            <p>
              {t(
                'فقط فیلدهای علامت‌خورده ارسال می‌شوند. مقدار باید JSON معتبر باشد؛ رشته‌ها داخل نقل‌قول قرار می‌گیرند.',
                'Only checked fields are submitted. Enter valid JSON; strings must be quoted.',
              )}
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="tpl-error">
            {error}
          </p>
        )}
        {blocked && (
          <p role="status">
            {t(
              'جدول بازخوانی شد یا در حال بازخوانی است. برای ادامه، رکورد جدید را باز کنید.',
              'Table reconciliation requested. Reopen the latest record before making another change.',
            )}
          </p>
        )}
        <div className="tpl-action-dialog-footer">
          <Button
            type="button"
            variant={edit.operation === 'delete' ? 'destructive' : 'default'}
            disabled={
              busy ||
              blocked ||
              (edit.operation === 'update' && !selected.length)
            }
            onClick={() => void submit()}
          >
            {busy
              ? t('در حال ارسال…', 'Submitting…')
              : edit.operation === 'delete'
                ? t('حذف', 'Delete')
                : t('ذخیره', 'Save')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            {blocked ? t('بستن', 'Close') : t('لغو', 'Cancel')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
