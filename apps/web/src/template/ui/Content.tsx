import {
  useId,
  type ComponentPropsWithoutRef,
  type ReactNode,
  type CSSProperties,
} from 'react';
import { Button } from './Button';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

type TypographyProps = ComponentPropsWithoutRef<'p'> & {
  tone?: 'normal' | 'muted' | 'danger';
  size?: 'sm' | 'md' | 'lg';
};
export function Paragraph({
  tone = 'normal',
  size = 'md',
  className,
  ...props
}: TypographyProps) {
  return (
    <p
      {...props}
      data-tone={tone}
      data-size={size}
      className={cn('ds-paragraph', className)}
    />
  );
}
export function Heading({
  level = 2,
  className,
  ...props
}: ComponentPropsWithoutRef<'h2'> & { level?: 1 | 2 | 3 | 4 | 5 | 6 }) {
  const Tag = `h${level}` as const;
  return (
    <Tag
      {...props}
      className={cn('ds-heading', className)}
      data-level={level}
    />
  );
}
export function Caption({
  className,
  ...props
}: ComponentPropsWithoutRef<'span'>) {
  return <span {...props} className={cn('ds-caption', className)} />;
}
/** Treat the search string literally; never interpolate user text into a regex. */
export function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const needle = query.toLocaleLowerCase(),
    haystack = text.toLocaleLowerCase();
  // Case conversion can expand characters. Use exact matching in that case so offsets remain valid.
  const folded =
    haystack.length === text.length && needle.length === query.length;
  const source = folded ? haystack : text,
    target = folded ? needle : query;
  const nodes: ReactNode[] = [];
  let cursor = 0,
    index: number;
  while ((index = source.indexOf(target, cursor)) >= 0) {
    nodes.push(
      text.slice(cursor, index),
      <mark key={index}>{text.slice(index, index + target.length)}</mark>,
    );
    cursor = index + target.length;
  }
  nodes.push(text.slice(cursor));
  return <>{nodes}</>;
}
export function Surface({
  tone = 'default',
  className,
  ...props
}: ComponentPropsWithoutRef<'div'> & {
  tone?: 'default' | 'subtle' | 'raised';
}) {
  return (
    <div {...props} data-tone={tone} className={cn('ds-surface', className)} />
  );
}
export function Section({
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
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn('ds-section', className)}>
      <header>
        <div>
          <Heading id={id}>{title}</Heading>
          {description && <Paragraph tone="muted">{description}</Paragraph>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}
export function Flex({
  direction = 'row',
  gap = 8,
  wrap = false,
  align = 'center',
  justify = 'start',
  style,
  ...props
}: ComponentPropsWithoutRef<'div'> & {
  direction?: 'row' | 'column';
  gap?: number;
  wrap?: boolean;
  align?: CSSProperties['alignItems'];
  justify?: CSSProperties['justifyContent'];
}) {
  return (
    <div
      {...props}
      style={{
        display: 'flex',
        minWidth: 0,
        flexDirection: direction,
        gap,
        flexWrap: wrap ? 'wrap' : 'nowrap',
        alignItems: align,
        justifyContent: justify,
        ...style,
      }}
    />
  );
}
export function Spacer() {
  return <span aria-hidden="true" style={{ flex: '1 1 auto' }} />;
}
export function Tag({
  children,
  onRemove,
  removeLabel,
  disabled = false,
}: {
  children: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  disabled?: boolean;
}) {
  return (
    <span className="ds-tag">
      {children}
      {onRemove && (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          disabled={disabled}
          aria-label={removeLabel ?? 'Remove'}
          onClick={onRemove}
        >
          <X size={13} />
        </Button>
      )}
    </span>
  );
}
export function Counter({
  value,
  max,
  locale = 'en',
  label,
}: {
  value: number;
  max?: number;
  locale?: string;
  label?: string;
}) {
  const format = new Intl.NumberFormat(locale);
  return (
    <span
      className="ds-counter"
      aria-label={label ? `${label}: ${format.format(value)}` : undefined}
    >
      {max !== undefined && value > max
        ? `${format.format(max)}+`
        : format.format(value)}
    </span>
  );
}
export function SegmentedControl({
  options,
  value,
  onChange,
  label,
  disabled,
}: {
  options: readonly { value: string; label: ReactNode; disabled?: boolean }[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="ds-segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          variant="ghost"
          aria-pressed={o.value === value}
          disabled={disabled || o.disabled}
          onClick={() => {
            if (o.value !== value) onChange(o.value);
          }}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}
export function ListGroup({
  items,
  ordered = false,
  label,
}: {
  items: readonly {
    id: string;
    content: ReactNode;
    description?: ReactNode;
    action?: ReactNode;
  }[];
  ordered?: boolean;
  label: string;
}) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag className="ds-list-group" aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <div>
            {item.content}
            {item.description && <Caption>{item.description}</Caption>}
          </div>
          {item.action}
        </li>
      ))}
    </Tag>
  );
}
