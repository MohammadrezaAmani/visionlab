import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Undo2, Redo2, Check, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { CellEditor } from './CellEditor';
import {
  applyGridChanges,
  rangeChanges,
  pasteGrid,
  type GridColumn,
  type GridChange,
} from './grid-model';
import { sameValue } from './property-model';
import './data-grid.css';
type Point = [number, number];
type Revision<T> = { before: T[]; after: T[] };
export function DataGrid<T>({
  data,
  columns,
  getRowId,
  onCommit,
  validate,
  locale = 'en',
}: {
  data: readonly T[];
  columns: readonly GridColumn<T>[];
  getRowId: (row: T) => string;
  onCommit: (rows: T[], before: readonly T[]) => void | Promise<void>;
  validate?: (row: T) => T;
  locale?: string;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [anchor, setAnchor] = useState<Point>([0, 0]),
    [focus, setFocus] = useState<Point>([0, 0]),
    [draft, setDraft] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [past, setPast] = useState<Revision<T>[]>([]),
    [future, setFuture] = useState<Revision<T>[]>([]);
  const locked = useRef(false),
    scroll = useRef<HTMLDivElement>(null),
    viewport = useVirtualizer({
      count: data.length,
      getScrollElement: () => scroll.current,
      estimateSize: () => 38,
      overscan: 5,
    });
  const point: Point = [
      Math.max(0, Math.min(data.length - 1, focus[0])),
      Math.max(0, Math.min(columns.length - 1, focus[1])),
    ],
    a: Point = [
      Math.max(0, Math.min(data.length - 1, anchor[0])),
      Math.max(0, Math.min(columns.length - 1, anchor[1])),
    ];
  const row = data[point[0]],
    column = columns[point[1]],
    present = row !== undefined && column !== undefined,
    range = (r: number, c: number) =>
      r >= Math.min(a[0], point[0]) &&
      r <= Math.max(a[0], point[0]) &&
      c >= Math.min(a[1], point[1]) &&
      c <= Math.max(a[1], point[1]);
  useEffect(() => {
    setDraft(present ? column.read(row) : '');
  }, [row, column?.id]);
  const size =
    (Math.abs(a[0] - point[0]) + 1) * (Math.abs(a[1] - point[1]) + 1);
  function move(r: number, c: number, extend = false) {
    const next: Point = [
      Math.max(0, Math.min(data.length - 1, r)),
      Math.max(0, Math.min(columns.length - 1, c)),
    ];
    if (!extend) setAnchor(next);
    setFocus(next);
    viewport.scrollToIndex(next[0], { align: 'auto' });
    scroll.current?.focus({ preventScroll: true });
  }
  async function publish(
    next: () => T[],
    mode: 'change' | 'undo' | 'redo' = 'change',
  ) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const result = next();
      if (sameValue(data, result)) return;
      await onCommit(result, data);
      if (mode === 'change') {
        setPast((old) => [...old, { before: [...data], after: result }]);
        setFuture([]);
      } else if (mode === 'undo') {
        const last = past.at(-1)!;
        setPast((old) => old.slice(0, -1));
        setFuture((old) => [last, ...old]);
      } else {
        const first = future[0]!;
        setFuture((old) => old.slice(1));
        setPast((old) => [...old, first]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const undo = () =>
    void publish(() => {
      const entry = past.at(-1);
      if (!entry || !sameValue(entry.after, data))
        throw new Error(
          t(
            'داده‌ها از خارج تغییر کرده‌اند.',
            'Data changed outside this grid.',
          ),
        );
      return entry.before;
    }, 'undo');
  const redo = () =>
    void publish(() => {
      const entry = future[0];
      if (!entry || !sameValue(entry.before, data))
        throw new Error(
          t(
            'داده‌ها از خارج تغییر کرده‌اند.',
            'Data changed outside this grid.',
          ),
        );
      return entry.after;
    }, 'redo');
  const run = (changes: () => GridChange[]) =>
    void publish(() =>
      applyGridChanges(data, columns, getRowId, changes(), validate),
    );
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== scroll.current || !present || busy) return;
    const delta: Record<string, Point> = {
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
      ArrowRight: [0, dir === 'rtl' ? -1 : 1],
      ArrowLeft: [0, dir === 'rtl' ? 1 : -1],
    };
    if (delta[e.key]) {
      e.preventDefault();
      const [r, c] = delta[e.key]!;
      move(point[0] + r, point[1] + c, e.shiftKey);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (e.key === 'Delete') {
      e.preventDefault();
      run(() => rangeChanges(data, columns, getRowId, a, point, ''));
    }
  }
  const virtual = viewport.getVirtualItems();
  return (
    <section className="data-grid-studio" dir={dir}>
      <header className="data-grid-tools">
        <strong>{t('ویرایش گروهی داده', 'Batch data editing')}</strong>
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          disabled={busy || !past.length}
          onClick={undo}
          aria-label={t('واگرد', 'Undo')}
        >
          <Undo2 size={16} />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          disabled={busy || !future.length}
          onClick={redo}
          aria-label={t('از نو', 'Redo')}
        >
          <Redo2 size={16} />
        </Button>
        <small>
          {present
            ? `${size} ${t('سلول', 'cells')}`
            : t('داده‌ای وجود ندارد', 'No data')}
        </small>
      </header>
      <div className="data-grid-editor">
        <div className="data-grid-field">
          <CellEditor
            kind={column?.editor ?? (column?.options ? 'select' : 'text')}
            label={column?.label ?? t('مقدار', 'Value')}
            value={draft}
            onChange={setDraft}
            options={column?.options}
            locale={locale}
            dir={dir}
            disabled={busy || !present || !column?.write}
            onEnter={() =>
              run(() => rangeChanges(data, columns, getRowId, a, point, draft))
            }
          />
        </div>
        <Button
          type="button"
          disabled={busy || !present || !column?.write}
          onClick={() =>
            run(() => rangeChanges(data, columns, getRowId, a, point, draft))
          }
        >
          <Check size={15} />
          {t('اعمال', 'Apply')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('لغو تغییر', 'Reset value')}
          onClick={() => setDraft(present ? column.read(row) : '')}
        >
          <X size={16} />
        </Button>
      </div>
      {error && (
        <p className="tpl-error" role="alert">
          {error}
        </p>
      )}
      <div
        className="data-grid-scroll"
        ref={scroll}
        role="grid"
        aria-label={t('جدول قابل ویرایش', 'Editable data grid')}
        aria-rowcount={data.length + 1}
        aria-colcount={columns.length}
        tabIndex={0}
        onKeyDown={key}
        onCopy={(e) => {
          if (e.target !== scroll.current || !present) return;
          e.preventDefault();
          const values = data
            .slice(Math.min(a[0], point[0]), Math.max(a[0], point[0]) + 1)
            .map((row) =>
              columns
                .slice(Math.min(a[1], point[1]), Math.max(a[1], point[1]) + 1)
                .map((c) => c.read(row))
                .join('\t'),
            );
          e.clipboardData.setData('text/plain', values.join('\n'));
        }}
        onPaste={(e) => {
          if (e.target !== scroll.current || !present || busy) return;
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          run(() => pasteGrid(data, columns, getRowId, point, text));
        }}
      >
        <table>
          <thead>
            <tr role="row">
              {columns.map((c) => (
                <th role="columnheader" key={c.id}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {virtual[0] && virtual[0].start > 0 && (
              <tr aria-hidden>
                <td
                  colSpan={columns.length}
                  style={{ height: virtual[0].start, padding: 0, border: 0 }}
                />
              </tr>
            )}
            {virtual.map((v) => (
              <tr
                role="row"
                aria-rowindex={v.index + 2}
                key={getRowId(data[v.index]!)}
                data-index={v.index}
                ref={viewport.measureElement}
              >
                {columns.map((c, i) => (
                  <td
                    role="gridcell"
                    aria-selected={range(v.index, i)}
                    aria-readonly={!c.write}
                    key={c.id}
                    data-active={v.index === point[0] && i === point[1]}
                    onPointerDown={(e) => {
                      if (!busy) move(v.index, i, e.shiftKey);
                    }}
                    onPointerEnter={(e) => {
                      if (e.buttons === 1 && !busy) move(v.index, i, true);
                    }}
                  >
                    {c.read(data[v.index]!) || '—'}
                  </td>
                ))}
              </tr>
            ))}
            {virtual.at(-1) && (
              <tr aria-hidden>
                <td
                  colSpan={columns.length}
                  style={{
                    height: Math.max(
                      0,
                      viewport.getTotalSize() - virtual.at(-1)!.end,
                    ),
                    padding: 0,
                    border: 0,
                  }}
                />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <footer>
        {t(
          'Shift برای انتخاب محدوده؛ Ctrl/Cmd+C و V برای کپی و جای‌گذاری؛ اعمال برای ذخیره همه سلول‌ها.',
          'Shift selects a range; Ctrl/Cmd+C and V copy/paste; Apply commits all selected cells.',
        )}
      </footer>
    </section>
  );
}
