import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Check, ChevronDown, Search, X, Plus } from 'lucide-react';
import { Direction } from 'radix-ui';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/template/shadcn/dialog';
import {
  filterOptions,
  optionRows,
  optionWindow,
  nextOption,
  updateSelection,
  mergeOptionPages,
  type Option,
  type OptionPage,
  type SelectRow,
} from './select-model';
import './search-select.css';

export type SearchSelectProps = {
  options?: readonly Option[];
  loadOptions?: (query: string, signal: AbortSignal) => Promise<Option[]>;
  loadPage?: (
    query: string,
    cursor: string | null,
    signal: AbortSignal,
  ) => Promise<OptionPage>;
  value: string[];
  onChange: (value: string[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  id?: string;
  locale?: string;
  dir?: 'rtl' | 'ltr';
  placeholder?: string;
  virtual?: boolean;
  maxSelected?: number;
  /** Caller defines whether a new value is valid and persists it, if desired. */
  createOption?: (label: string) => Option | Promise<Option>;
  cacheMs?: number;
  renderOption?: (option: Option) => ReactNode;
  renderSelected?: (option: Option) => ReactNode;
  invalid?: boolean;
};
const EMPTY: readonly Option[] = [];
const ROW = 42;
const text = (locale: string, fa: string, en: string) =>
  locale.startsWith('fa') ? fa : en;

export function SearchSelect({
  options = EMPTY,
  loadOptions,
  loadPage,
  value,
  onChange,
  multiple = false,
  disabled,
  id,
  locale = 'en',
  dir,
  placeholder,
  virtual = true,
  maxSelected = Infinity,
  createOption,
  cacheMs = 30000,
  renderOption,
  renderSelected,
  invalid,
}: SearchSelectProps) {
  const direction = Direction.useDirection(dir);
  const t = (fa: string, en: string) => text(locale, fa, en);
  const listId = useId();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(''),
    [remote, setRemote] = useState<Option[]>([]),
    [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0),
    [creating, setCreating] = useState(false);
  const [active, setActive] = useState(-1),
    [viewport, setViewport] = useState({ top: 0, height: 300 });
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [created, setCreated] = useState<Option[]>([]);
  const known = useRef(new Map<string, Option>()),
    cache = useRef(new Map<string, { at: number; page: OptionPage }>());
  const request = useRef<AbortController | null>(null),
    generation = useRef(0),
    seenCursors = useRef(new Set<string>());
  const input = useRef<HTMLInputElement>(null);
  const remoteMode = !!(loadOptions || loadPage);
  const loader = useCallback(
    async (
      q: string,
      c: string | null,
      signal: AbortSignal,
    ): Promise<OptionPage> =>
      loadPage
        ? loadPage(q, c, signal)
        : { options: loadOptions ? await loadOptions(q, signal) : [] },
    [loadOptions, loadPage],
  );
  useEffect(() => {
    cache.current.clear();
  }, [loader]);
  useEffect(() => {
    for (const o of [...options, ...remote, ...created])
      known.current.set(o.value, o);
  }, [options, remote, created]);
  useEffect(() => {
    if (!open || !remoteMode) return;
    const epoch = ++generation.current;
    request.current?.abort();
    seenCursors.current.clear();
    setError('');
    setRemote([]);
    setCursor(null);
    setLoading(true);
    const c = new AbortController();
    request.current = c;
    const timer = setTimeout(() => {
      const cached = cache.current.get(query);
      const work =
        cached && Date.now() - cached.at < cacheMs
          ? Promise.resolve(cached.page)
          : loader(query, null, c.signal);
      void work
        .then((page) => {
          if (c.signal.aborted || epoch !== generation.current) return;
          if (!Array.isArray(page.options))
            throw new Error('Invalid options response');
          cache.current.set(query, { at: Date.now(), page });
          setRemote(mergeOptionPages([], page.options));
          setCursor(page.nextCursor ?? null);
        })
        .catch((e) => {
          if (!c.signal.aborted && epoch === generation.current)
            setError(String(e));
        })
        .finally(() => {
          if (!c.signal.aborted && epoch === generation.current) {
            request.current = null;
            setLoading(false);
          }
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      generation.current++;
      request.current?.abort();
      request.current = null;
    };
  }, [query, open, remoteMode, loader, retry, cacheMs]);
  async function more() {
    if (!cursor || request.current || seenCursors.current.has(cursor)) return;
    const next = cursor,
      epoch = generation.current,
      c = new AbortController();
    request.current = c;
    setLoading(true);
    setError('');
    try {
      const page = await loader(query, next, c.signal);
      c.signal.throwIfAborted();
      if (epoch !== generation.current) return;
      if (!Array.isArray(page.options))
        throw new Error('Invalid options response');
      if (
        page.nextCursor &&
        (page.nextCursor === next || seenCursors.current.has(page.nextCursor))
      )
        throw new Error('Repeated option cursor');
      seenCursors.current.add(next);
      setRemote((old) => mergeOptionPages(old, page.options));
      setCursor(page.nextCursor ?? null);
    } catch (e) {
      if (!c.signal.aborted && epoch === generation.current)
        setError(String(e));
    } finally {
      if (request.current === c) {
        request.current = null;
        setLoading(false);
      }
    }
  }
  const filtered = useMemo(
    () =>
      remoteMode
        ? mergeOptionPages(remote, filterOptions(created, query, locale))
        : filterOptions([...options, ...created], query, locale),
    [remoteMode, remote, options, created, query, locale],
  );
  const rows = useMemo(() => optionRows(filtered), [filtered]);
  const windowed = virtual && rows.length > 60;
  const range = windowed
    ? optionWindow(rows.length, viewport.top, viewport.height, ROW)
    : { start: 0, end: rows.length };
  useEffect(() => {
    if (!element) return;
    const measure = () =>
      setViewport({
        top: element.scrollTop,
        height: element.clientHeight || 300,
      });
    measure();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : undefined;
    observer?.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer?.disconnect();
      element.removeEventListener('scroll', measure);
    };
  }, [element]);
  useEffect(() => {
    setActive(-1);
    if (element) element.scrollTop = 0;
    setViewport((v) => ({ ...v, top: 0 }));
  }, [query, open, element]);
  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) {
      setQuery('');
      setActive(-1);
      setError('');
      setViewport({ top: 0, height: 300 });
    }
  }
  function choose(option: Option) {
    if (disabled || option.disabled) return;
    if (
      multiple &&
      !value.includes(option.value) &&
      value.length >= maxSelected
    )
      return;
    onChange(updateSelection(value, option, multiple, maxSelected));
    if (!multiple) setOpen(false);
  }
  function move(index: number) {
    if (index < 0) return;
    setActive(index);
    if (!element) return;
    const top = index * ROW,
      bottom = top + ROW;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (bottom > element.scrollTop + element.clientHeight)
      element.scrollTop = bottom - element.clientHeight;
    setViewport({
      top: element.scrollTop,
      height: element.clientHeight || 300,
    });
  }
  async function create() {
    if (!createOption || creating || !query.trim() || disabled) return;
    setCreating(true);
    setError('');
    try {
      const o = await createOption(query.trim());
      if (
        !o ||
        typeof o.value !== 'string' ||
        !o.value ||
        typeof o.label !== 'string'
      )
        throw new Error('Invalid new option');
      known.current.set(o.value, o);
      setCreated((old) => mergeOptionPages(old, [o]));
      choose(o);
    } catch (e) {
      setError(String(e));
    } finally {
      setCreating(false);
    }
  }
  const selectedOption = (v: string) =>
    options.find((o) => o.value === v) ??
    known.current.get(v) ?? { value: v, label: v };
  const selectedLabel = (v: string) => selectedOption(v).label;
  function render(row: SelectRow, index: number) {
    const option = row.option;
    if (!option)
      return (
        <div className="ds-option-heading" role="presentation">
          {row.group}
        </div>
      );
    const selected = value.includes(option.value),
      blocked =
        !!option.disabled ||
        (multiple && !selected && value.length >= maxSelected);
    return (
      <Button
        type="button"
        variant="ghost"
        className="ds-option-row"
        id={`${listId}-${index}`}
        role="option"
        tabIndex={-1}
        aria-selected={selected}
        disabled={blocked}
        data-active={active === index}
        onMouseDown={(e) => e.preventDefault()}
        onMouseMove={() => setActive(index)}
        onClick={() => choose(option)}
      >
        <span className="ds-option-label" title={option.label}>
          {renderOption ? renderOption(option) : <bdi>{option.label}</bdi>}
        </span>
        {selected && <Check size={16} aria-hidden="true" />}
      </Button>
    );
  }
  const activeVisible =
    active >= range.start && active < range.end && !!rows[active]?.option;
  return (
    <div className="tpl-select">
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-invalid={invalid || undefined}
            className="tpl-select-trigger"
          >
            <span>
              {value.length
                ? !multiple && renderSelected
                  ? renderSelected(selectedOption(value[0]!))
                  : value.map(selectedLabel).join(', ')
                : (placeholder ?? t('انتخاب کنید', 'Choose an option'))}
            </span>
            <ChevronDown size={16} />
          </Button>
        </DialogTrigger>
        <DialogContent
          className="tpl-select-dialog ds-search-select"
          dir={direction}
        >
          <DialogTitle>
            {placeholder ?? t('انتخاب گزینه', 'Choose options')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'جستجو کنید و گزینه مناسب را انتخاب کنید.',
              'Search and select an option.',
            )}
          </DialogDescription>
          <div className="tpl-search">
            <Search size={16} />
            <Input
              ref={input}
              autoFocus
              value={query}
              role="combobox"
              aria-expanded={true}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={
                activeVisible ? `${listId}-${active}` : undefined
              }
              placeholder={t('جستجو…', 'Search…')}
              aria-label={t('جستجو', 'Search')}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const delta = e.key === 'ArrowDown' ? 1 : -1;
                  move(
                    nextOption(
                      rows,
                      active < 0 ? (delta === 1 ? -1 : rows.length) : active,
                      delta,
                    ),
                  );
                } else if (e.key === 'Home' || e.key === 'End') {
                  e.preventDefault();
                  move(
                    nextOption(
                      rows,
                      e.key === 'Home' ? -1 : rows.length,
                      e.key === 'Home' ? 1 : -1,
                    ),
                  );
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const option = rows[active]?.option;
                  if (option) choose(option);
                  else if (createOption && !filtered.length) void create();
                }
              }}
            />
          </div>
          {error && (
            <div role="alert" className="tpl-error">
              {error}{' '}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => (cursor ? void more() : setRetry((n) => n + 1))}
              >
                {t('تلاش مجدد', 'Retry')}
              </Button>
            </div>
          )}
          {loading && !rows.length ? (
            <div role="status" className="tpl-empty">
              {t('در حال دریافت…', 'Loading…')}
            </div>
          ) : !rows.length ? (
            <div className="tpl-empty" role="status">
              {t('گزینه‌ای یافت نشد', 'No options')}
            </div>
          ) : (
            <div
              id={listId}
              ref={setElement}
              role="listbox"
              aria-label={placeholder ?? t('گزینه‌ها', 'Options')}
              aria-multiselectable={multiple || undefined}
              className="ds-option-list"
              style={{ height: Math.min(rows.length * ROW + 2, 294) }}
            >
              <div
                style={{
                  height: rows.length * ROW,
                  position: 'relative',
                  width: '100%',
                }}
              >
                {rows.slice(range.start, range.end).map((row, i) => (
                  <div
                    className="ds-option-position"
                    key={row.key}
                    style={{ top: (range.start + i) * ROW, height: ROW }}
                  >
                    {render(row, range.start + i)}
                  </div>
                ))}
              </div>
            </div>
          )}
          {cursor && (
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => void more()}
            >
              {loading
                ? t('در حال دریافت…', 'Loading…')
                : t('گزینه‌های بیشتر', 'Load more')}
            </Button>
          )}
          {createOption &&
            query.trim() &&
            !filtered.some((o) => o.label === query.trim()) && (
              <Button
                type="button"
                variant="outline"
                disabled={creating || (multiple && value.length >= maxSelected)}
                onClick={() => void create()}
              >
                <Plus size={16} />
                {t('ایجاد', 'Create')} <bdi>{query.trim()}</bdi>
              </Button>
            )}
          {multiple && (
            <div className="ds-select-footer">
              <small>
                {new Intl.NumberFormat(locale).format(value.length)}{' '}
                {t('انتخاب شده', 'selected')}
              </small>
              <Button
                type="button"
                variant="ghost"
                disabled={!value.length || disabled}
                onClick={() => onChange([])}
              >
                {t('پاک‌کردن', 'Clear')}
              </Button>
              <Button type="button" onClick={() => setOpen(false)}>
                {t('تأیید', 'Done')}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {multiple && !!value.length && (
        <div className="tpl-tags">
          {value.map((v) => (
            <span key={v}>
              <bdi>{selectedLabel(v)}</bdi>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={disabled}
                aria-label={`${t('حذف', 'Remove')} ${selectedLabel(v)}`}
                onClick={() => onChange(value.filter((x) => x !== v))}
              >
                <X size={13} />
              </Button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
