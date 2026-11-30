import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Direction, Popover } from 'radix-ui';
import { ChevronDown, X } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { optionWindow, type Option } from './select-model';
import { suggestionOptions } from './picker-model';
import './specialized-pickers.css';

const EMPTY: readonly Option[] = [];
const ROW = 40;
/** An editable string input; suggestions insert their value. A consuming schema
 * may require an exact option, but the control itself permits free text. */
export function Autocomplete({
  value,
  onChange,
  onSelect,
  options = EMPTY,
  loadOptions,
  locale = 'en',
  dir,
  id,
  label,
  placeholder,
  disabled,
  invalid,
  debounceMs = 200,
}: {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (option: Option) => void;
  options?: readonly Option[];
  loadOptions?: (query: string, signal: AbortSignal) => Promise<Option[]>;
  locale?: string;
  dir?: 'ltr' | 'rtl';
  id?: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  debounceMs?: number;
}) {
  const direction = Direction.useDirection(dir),
    uid = useId(),
    listId = `${uid}-suggestions`,
    t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(-1),
    [scroll, setScroll] = useState({ top: 0, height: 240 }),
    [remote, setRemote] = useState<Option[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const effectiveOpen = open && !disabled;
  useEffect(() => {
    if (!effectiveOpen || !loadOptions) return;
    const controller = new AbortController();
    setRemote([]);
    setError('');
    setLoading(true);
    const timer = setTimeout(
      () => {
        void Promise.resolve()
          .then(() => loadOptions(value, controller.signal))
          .then((result) => {
            if (controller.signal.aborted) return;
            if (!Array.isArray(result)) throw new Error('Invalid suggestions');
            setRemote(result);
          })
          .catch((e) => {
            if (!controller.signal.aborted) setError(String(e));
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false);
          });
      },
      Math.max(0, debounceMs),
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [effectiveOpen, loadOptions, value, retry, debounceMs]);
  const suggestions = useMemo(
    () => suggestionOptions(loadOptions ? remote : options, value, locale),
    [loadOptions, remote, options, value, locale],
  );
  const range = optionWindow(
    suggestions.length,
    scroll.top,
    scroll.height,
    ROW,
  );
  useEffect(() => {
    setActive(-1);
    setScroll({ top: 0, height: 240 });
    if (list.current) list.current.scrollTop = 0;
  }, [value, effectiveOpen]);
  function choose(option: Option) {
    if (option.disabled || disabled) return;
    onChange(option.value);
    onSelect?.(option);
    input.current?.focus();
    setOpen(false);
  }
  function move(delta: 1 | -1) {
    setOpen(true);
    let index = active < 0 ? (delta === 1 ? -1 : suggestions.length) : active;
    for (
      index += delta;
      index >= 0 && index < suggestions.length;
      index += delta
    ) {
      if (!suggestions[index]?.disabled) {
        setActive(index);
        const el = list.current;
        if (el) {
          const top = index * ROW;
          if (top < el.scrollTop) el.scrollTop = top;
          else if (top + ROW > el.scrollTop + el.clientHeight)
            el.scrollTop = top + ROW - el.clientHeight;
          setScroll({ top: el.scrollTop, height: el.clientHeight || 240 });
        }
        return;
      }
    }
  }
  const visibleActive =
    effectiveOpen &&
    active >= range.start &&
    active < range.end &&
    !suggestions[active]?.disabled;
  return (
    <Popover.Root open={effectiveOpen} onOpenChange={setOpen} modal={false}>
      <Popover.Anchor asChild>
        <div
          ref={root}
          className="ds-autocomplete tpl-input-group"
          dir={direction}
        >
          <Input
            id={id ?? uid}
            ref={input}
            value={value}
            disabled={disabled}
            aria-label={
              label ?? placeholder ?? t('ورودی پیشنهادی', 'Autocomplete')
            }
            placeholder={placeholder}
            aria-invalid={invalid || undefined}
            role="combobox"
            aria-expanded={effectiveOpen}
            aria-controls={effectiveOpen ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              visibleActive ? `${listId}-${active}` : undefined
            }
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                move(e.key === 'ArrowDown' ? 1 : -1);
              } else if (e.key === 'Escape' && effectiveOpen) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              } else if (
                e.key === 'Enter' &&
                effectiveOpen &&
                suggestions[active] &&
                !suggestions[active]!.disabled
              ) {
                e.preventDefault();
                choose(suggestions[active]!);
              } else if (e.key === 'Tab') setOpen(false);
            }}
          />
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={disabled}
              aria-label={t('پاک کردن', 'Clear')}
              onClick={() => {
                onChange('');
                input.current?.focus();
              }}
            >
              <X size={15} />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            aria-label={t('پیشنهادها', 'Suggestions')}
            aria-expanded={effectiveOpen}
            onClick={() => {
              if (effectiveOpen) setOpen(false);
              else {
                input.current?.focus();
                setOpen(true);
              }
            }}
          >
            <ChevronDown size={16} />
          </Button>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          data-slot="popover-content"
          className="ds-autocomplete-popover"
          dir={direction}
          align="start"
          sideOffset={5}
          collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (root.current?.contains(e.target as Node)) e.preventDefault();
          }}
        >
          {error && (
            <div className="ds-autocomplete-message" role="alert">
              {error}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRetry((n) => n + 1)}
              >
                {t('تلاش مجدد', 'Retry')}
              </Button>
            </div>
          )}
          {loadOptions && loading && (
            <div role="status" className="ds-autocomplete-message">
              {t('در حال دریافت…', 'Loading…')}
            </div>
          )}
          {!suggestions.length && !loading && !error && (
            <div className="ds-autocomplete-message" role="status">
              {t(
                'پیشنهادی یافت نشد. ورود آزاد مجاز است.',
                'No suggestions. Free text is allowed.',
              )}
            </div>
          )}
          <div
            ref={list}
            id={listId}
            className="ds-autocomplete-list"
            role="listbox"
            aria-label={label ?? t('پیشنهادها', 'Suggestions')}
            onScroll={(e) =>
              setScroll({
                top: e.currentTarget.scrollTop,
                height: e.currentTarget.clientHeight || 240,
              })
            }
            style={{ height: Math.min(240, suggestions.length * ROW) }}
          >
            <div
              style={{ position: 'relative', height: suggestions.length * ROW }}
            >
              {suggestions.slice(range.start, range.end).map((option, i) => {
                const index = i + range.start;
                return (
                  <div
                    key={option.value}
                    style={{
                      position: 'absolute',
                      insetInline: 0,
                      top: index * ROW,
                      height: ROW,
                    }}
                  >
                    <Button
                      type="button"
                      id={`${listId}-${index}`}
                      className="ds-autocomplete-option"
                      variant="ghost"
                      role="option"
                      aria-selected={option.value === value}
                      disabled={option.disabled}
                      tabIndex={-1}
                      data-active={active === index}
                      onPointerMove={() => setActive(index)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => choose(option)}
                    >
                      <bdi>{option.label}</bdi>
                      {option.value !== option.label && (
                        <small dir="auto">{option.value}</small>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
