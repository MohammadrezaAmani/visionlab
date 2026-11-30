import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { ChevronDown, LoaderCircle, ImageOff } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button } from '@/template/ui/Button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/template/shadcn/dropdown-menu';
import { Avatar, AvatarImage, AvatarFallback } from '@/template/shadcn/avatar';
import { Badge } from '@/template/shadcn/badge';
import { cn } from '@/lib/utils';

type ButtonProps = ComponentProps<typeof Button>;
export function IconButton({
  label,
  children,
  ...props
}: Omit<ButtonProps, 'size' | 'aria-label'> & { label: string }) {
  return (
    <Button {...props} size="icon" aria-label={label} title={label}>
      {children}
    </Button>
  );
}
export function LoadingButton({
  run,
  onError,
  children,
  disabled,
  loadingLabel = 'Working…',
  ...props
}: Omit<ButtonProps, 'onClick' | 'type'> & {
  run: () => Promise<unknown>;
  onError: (e: unknown) => void;
  loadingLabel?: string;
}) {
  const busy = useRef(false),
    mounted = useRef(true);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function execute() {
    if (busy.current || disabled) return;
    busy.current = true;
    setLoading(true);
    try {
      await run();
    } catch (e) {
      onError(e);
    } finally {
      busy.current = false;
      if (mounted.current) setLoading(false);
    }
  }
  return (
    <Button
      {...props}
      type="button"
      disabled={disabled || loading}
      aria-busy={loading}
      onClick={() => void execute()}
    >
      {loading ? (
        <>
          <LoaderCircle className="animate-spin" size={16} />
          {loadingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
export type SplitAction = {
  id: string;
  label: string;
  disabled?: boolean;
  run: () => void | Promise<void>;
};
export function SplitButton({
  primary,
  actions,
  onError,
  menuLabel = 'More actions',
  disabled,
}: {
  primary: SplitAction;
  actions: SplitAction[];
  onError: (error: unknown) => void;
  menuLabel?: string;
  disabled?: boolean;
}) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const invoke = async (action: SplitAction) => {
    if (busy.current || disabled || action.disabled) return;
    busy.current = true;
    setPending(true);
    try {
      await action.run();
    } catch (e) {
      onError(e);
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  return (
    <div className="tpl-split">
      <Button
        type="button"
        disabled={disabled || pending || primary.disabled}
        onClick={() => void invoke(primary)}
      >
        {pending && <LoaderCircle size={16} className="animate-spin" />}
        {primary.label}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            disabled={disabled || pending || !actions.length}
            aria-label={menuLabel}
          >
            <ChevronDown size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((a) => (
            <DropdownMenuItem
              key={a.id}
              disabled={a.disabled}
              onSelect={() => void invoke(a)}
            >
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
export function FloatingActionButton({
  className,
  label,
  children,
  ...props
}: Omit<ButtonProps, 'size'> & { label: string }) {
  return (
    <IconButton {...props} label={label} className={cn('tpl-fab', className)}>
      {children}
    </IconButton>
  );
}
export function Stack({
  children,
  direction = 'column',
  gap = 12,
  align = 'stretch',
  wrap = false,
  className,
  style,
}: {
  children: ReactNode;
  direction?: 'row' | 'column';
  gap?: number;
  align?: CSSProperties['alignItems'];
  wrap?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        minWidth: 0,
        flexDirection: direction,
        gap,
        alignItems: align,
        flexWrap: wrap ? 'wrap' : 'nowrap',
        ...style,
      }}
    >
      {children}
    </div>
  );
}
export function Grid({
  children,
  minWidth = 220,
  gap = 12,
  className,
}: {
  children: ReactNode;
  minWidth?: number;
  gap?: number;
  className?: string;
}) {
  return (
    <div
      className={className}
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(auto-fit,minmax(min(100%,${Math.max(1, minWidth)}px),1fr))`,
        gap,
        minWidth: 0,
      }}
    >
      {children}
    </div>
  );
}
export function Container({
  children,
  width = 1200,
  className,
}: {
  children: ReactNode;
  width?: number;
  className?: string;
}) {
  return (
    <div
      className={className}
      style={{
        maxWidth: width,
        width: '100%',
        marginInline: 'auto',
        paddingInline: 'clamp(12px,2vw,24px)',
        minWidth: 0,
      }}
    >
      {children}
    </div>
  );
}
export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('tpl-section', className)}>
      <header className="tpl-section-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}
export function DescriptionList({
  items,
}: {
  items: { id: string; term: ReactNode; description: ReactNode }[];
}) {
  return (
    <dl className="tpl-description-list">
      {items.map((item) => (
        <div key={item.id}>
          <dt>{item.term}</dt>
          <dd>{item.description}</dd>
        </div>
      ))}
    </dl>
  );
}
export function StatusIndicator({
  state,
  label,
}: {
  state: 'success' | 'warning' | 'error' | 'info' | 'neutral';
  label: string;
}) {
  return (
    <span className="tpl-status" data-state={state}>
      <span aria-hidden="true" />
      {label}
    </span>
  );
}
export function SmartImage({
  src,
  alt,
  fallback,
  aspectRatio,
  loading = 'lazy',
  ...props
}: ComponentProps<'img'> & { fallback?: ReactNode; aspectRatio?: number }) {
  const [failed, setFailed] = useState<string | undefined>();
  return (
    <span className="tpl-image" style={{ aspectRatio }}>
      {!src || failed === src ? (
        <span className="tpl-image-fallback" role="img" aria-label={alt}>
          {fallback ?? <ImageOff size={24} />}
        </span>
      ) : (
        <img
          {...props}
          src={src}
          alt={alt}
          loading={loading}
          onError={(e) => {
            setFailed(src);
            props.onError?.(e);
          }}
        />
      )}
    </span>
  );
}
export function AvatarGroup({
  items,
  maxVisible = 4,
  moreLabel = (n) => `${n} more`,
}: {
  items: { id: string; name: string; src?: string }[];
  maxVisible?: number;
  moreLabel?: (count: number) => string;
}) {
  const shown = items.slice(0, Math.max(0, maxVisible));
  return (
    <div className="tpl-avatar-group">
      {shown.map((item) => (
        <Avatar key={item.id} title={item.name}>
          <AvatarImage src={item.src} alt={item.name} />
          <AvatarFallback>
            {Array.from(item.name.trim()).slice(0, 2).join('').toUpperCase()}
          </AvatarFallback>
        </Avatar>
      ))}
      {items.length > shown.length && (
        <Badge aria-label={moreLabel(items.length - shown.length)}>
          +{items.length - shown.length}
        </Badge>
      )}
    </div>
  );
}
export function VirtualList<T>({
  items,
  getKey,
  renderItem,
  height = 360,
  estimateSize = 44,
  label,
}: {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  height?: number;
  estimateSize?: number;
  label: string;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroll.current,
    estimateSize: () => estimateSize,
    getItemKey: (i) => getKey(items[i]!),
    overscan: 5,
  });
  return (
    <div
      ref={scroll}
      style={{ height, overflow: 'auto', minWidth: 0 }}
      role="list"
      aria-label={label}
    >
      <div style={{ height: v.getTotalSize(), position: 'relative' }}>
        {v.getVirtualItems().map((item) => (
          <div
            key={item.key}
            role="listitem"
            aria-setsize={items.length}
            aria-posinset={item.index + 1}
            data-index={item.index}
            ref={v.measureElement}
            style={{
              position: 'absolute',
              top: 0,
              insetInline: 0,
              transform: `translateY(${item.start}px)`,
            }}
          >
            {renderItem(items[item.index]!, item.index)}
          </div>
        ))}
      </div>
    </div>
  );
}
