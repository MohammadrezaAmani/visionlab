import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type ComponentPropsWithoutRef,
  type CSSProperties,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Inbox,
  TriangleAlert,
} from 'lucide-react';
import { Button, type ButtonProps } from './Button';
import { Checkbox } from './checkbox';
import { useConfirm } from './ConfirmProvider';
import { Heading, Caption } from './Content';
import { cn } from '@/lib/utils';
import './collections.css';
export function Box({
  padding = 0,
  margin = 0,
  style,
  ...props
}: ComponentPropsWithoutRef<'div'> & { padding?: number; margin?: number }) {
  return <div {...props} style={{ minWidth: 0, padding, margin, ...style }} />;
}
export function ResponsiveStack({
  children,
  breakpoint = 480,
  gap = 12,
  className,
}: {
  children: ReactNode;
  breakpoint?: number;
  gap?: number;
  className?: string;
}) {
  return (
    <div
      className={cn('ds-responsive-stack', className)}
      style={
        {
          '--ds-stack-min': `${Math.max(1, breakpoint / 2 - gap / 2)}px`,
          '--ds-stack-gap': `${Math.max(0, gap)}px`,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}
export function SplitLayout({
  main,
  aside,
  asideWidth = 280,
  minMainWidth = 320,
  gap = 16,
  side = 'end',
}: {
  main: ReactNode;
  aside: ReactNode;
  asideWidth?: number;
  minMainWidth?: number;
  gap?: number;
  side?: 'start' | 'end';
}) {
  return (
    <div
      className="ds-split-layout"
      data-side={side}
      style={
        {
          '--ds-split-aside': `${Math.max(1, asideWidth)}px`,
          '--ds-split-main': `${Math.max(1, minMainWidth)}px`,
          '--ds-split-gap': `${Math.max(0, gap)}px`,
        } as CSSProperties
      }
    >
      <div className="ds-split-main">{main}</div>
      <aside className="ds-split-aside">{aside}</aside>
    </div>
  );
}
export function CollectionState({
  kind = 'empty',
  title,
  description,
  actions,
}: {
  kind?: 'empty' | 'error';
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  const Icon = kind === 'error' ? TriangleAlert : Inbox;
  return (
    <div
      className="ds-collection-state"
      data-kind={kind}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      <Icon size={28} aria-hidden="true" />
      <Heading level={3}>{title}</Heading>
      {description && <Caption>{description}</Caption>}
      {actions && <div className="ds-collection-actions">{actions}</div>}
    </div>
  );
}
export function CopyButton({
  text,
  label,
  copiedLabel,
  errorLabel,
  onError,
  ...props
}: Omit<ButtonProps, 'onClick' | 'children'> & {
  text: string;
  label: string;
  copiedLabel: string;
  errorLabel: string;
  onError?: (e: unknown) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [busy, setBusy] = useState(false);
  const run = useRef(false);
  useEffect(() => {
    setStatus('idle');
  }, [text]);
  useEffect(() => {
    if (status === 'idle') return;
    const timer = setTimeout(() => setStatus('idle'), 2000);
    return () => clearTimeout(timer);
  }, [status]);
  return (
    <Button
      {...props}
      type="button"
      disabled={props.disabled || busy}
      aria-live="polite"
      onClick={async () => {
        if (run.current) return;
        run.current = true;
        setBusy(true);
        try {
          if (!navigator.clipboard) throw new Error('Clipboard unavailable');
          await navigator.clipboard.writeText(text);
          setStatus('copied');
        } catch (e) {
          setStatus('error');
          onError?.(e);
        } finally {
          run.current = false;
          setBusy(false);
        }
      }}
    >
      {status === 'copied' ? <Check size={16} /> : <Copy size={16} />}{' '}
      {status === 'copied'
        ? copiedLabel
        : status === 'error'
          ? errorLabel
          : label}
    </Button>
  );
}
export function ConfirmButton({
  confirmation,
  run,
  onError,
  children,
  ...props
}: Omit<ButtonProps, 'onClick'> & {
  confirmation: Parameters<ReturnType<typeof useConfirm>>[0];
  run: () => void | Promise<void>;
  onError: (e: unknown) => void;
}) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  return (
    <Button
      {...props}
      type="button"
      disabled={props.disabled || busy}
      aria-busy={busy}
      onClick={async () => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        try {
          if (await confirm(confirmation)) await run();
        } catch (e) {
          onError(e);
        } finally {
          lock.current = false;
          setBusy(false);
        }
      }}
    >
      {children}
    </Button>
  );
}
export type CollectionItem = {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  action?: ReactNode;
};
/** A semantic list with optional controlled selection and accessible reorder buttons. */
export function SelectableList({
  items,
  selected,
  onSelect,
  onReorder,
  label,
  upLabel,
  downLabel,
  disabled = false,
  emptyTitle,
}: {
  items: readonly CollectionItem[];
  selected: readonly string[];
  onSelect: (ids: string[]) => void;
  onReorder?: (ids: string[]) => void;
  label: string;
  upLabel: string;
  downLabel: string;
  disabled?: boolean;
  emptyTitle: string;
}) {
  const id = useId();
  const move = (from: number, to: number) => {
    if (!onReorder || disabled || items[from]?.disabled || items[to]?.disabled)
      return;
    const next = items.map((x) => x.id);
    const [item] = next.splice(from, 1);
    if (item !== undefined) {
      next.splice(to, 0, item);
      onReorder(next);
    }
  };
  if (!items.length) return <CollectionState title={emptyTitle} />;
  return (
    <ul className="ds-selectable-list" aria-label={label}>
      {items.map((item, i) => (
        <li key={item.id} data-selected={selected.includes(item.id)}>
          <label className="ds-list-choice" htmlFor={`${id}-${i}`}>
            <Checkbox
              id={`${id}-${i}`}
              checked={selected.includes(item.id)}
              disabled={disabled || item.disabled}
              onCheckedChange={(checked) =>
                onSelect(
                  checked === true
                    ? [...new Set([...selected, item.id])]
                    : selected.filter((v) => v !== item.id),
                )
              }
            />
            <span>
              {item.label}
              {item.description && <Caption>{item.description}</Caption>}
            </span>
          </label>
          <div className="ds-list-actions">
            {item.action}
            {onReorder && (
              <>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={upLabel}
                  disabled={
                    disabled ||
                    item.disabled ||
                    i === 0 ||
                    items[i - 1]?.disabled
                  }
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp size={15} />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={downLabel}
                  disabled={
                    disabled ||
                    item.disabled ||
                    i === items.length - 1 ||
                    items[i + 1]?.disabled
                  }
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown size={15} />
                </Button>
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
