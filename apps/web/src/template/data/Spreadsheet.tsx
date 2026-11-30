import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  ArrowDown,
  ArrowRight,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Plus,
  Trash2,
  Pin,
  PinOff,
  Merge,
  SplitSquareHorizontal,
  MoreHorizontal,
} from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';
import { evaluateSheet, type CellResult } from './sheet-formula';
import {
  applyFormat,
  clearCells,
  mergeSelection,
  unmergeSelection,
  expandMergedSelection,
  conditionalColor,
  intersects,
  displayCell,
  emptyLayout,
  fillCells,
  fitFrozen,
  offsets,
  pasteCells,
  rectangular,
  regionOf,
  revealOffset,
  visibleIndices,
  within,
  type CellFormat,
  type Point,
  type SheetLayout,
} from './worksheet-model';
import { ConditionalFormats } from './ConditionalFormats';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '../shadcn/dropdown-menu';
import './worksheet.css';
export type SheetMatrix = string[][];
function columnName(i: number) {
  let name = '';
  for (i++; i > 0; i = Math.floor((i - 1) / 26))
    name = String.fromCharCode(65 + ((i - 1) % 26)) + name;
  return name;
}
const HEADER_HEIGHT = 30,
  HEADER_WIDTH = 44;
export function Spreadsheet({
  value,
  onChange,
  locale = 'en',
  layout: controlledLayout,
  onLayoutChange,
  calculated: externalResults,
}: {
  value: SheetMatrix;
  onChange: (matrix: SheetMatrix) => void;
  locale?: string;
  layout?: SheetLayout;
  onLayoutChange?: (layout: SheetLayout) => void;
  calculated?: CellResult[][];
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const matrix = useMemo(() => rectangular(value), [value]),
    height = matrix.length,
    width = matrix[0]!.length;
  const results = useMemo(
    () => externalResults ?? evaluateSheet(matrix),
    [externalResults, matrix],
  );
  const [localLayout, setLocalLayout] = useState(emptyLayout),
    layout = controlledLayout ?? localLayout;
  const [resizePreview, setResizePreview] = useState<{
    axis: 'row' | 'column';
    index: number;
    size: number;
  } | null>(null);
  const [anchor, setAnchor] = useState<Point>([0, 0]),
    [focus, setFocus] = useState<Point>([0, 0]);
  const [edit, setEdit] = useState<{ point: Point; text: string } | null>(null);
  const [viewport, setViewport] = useState({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
  const grid = useRef<HTMLDivElement>(null),
    editor = useRef<HTMLInputElement>(null),
    editRef = useRef(edit),
    rootId = useId();
  const resizeRef = useRef<{
    axis: 'row' | 'column';
    index: number;
    start: number;
    initial: number;
    size: number;
  } | null>(null);
  editRef.current = edit;
  const rowOffsets = useMemo(
    () =>
      offsets(
        height,
        28,
        resizePreview?.axis === 'row'
          ? { ...layout.rowSizes, [resizePreview.index]: resizePreview.size }
          : layout.rowSizes,
      ),
    [height, layout.rowSizes, resizePreview],
  );
  const columnOffsets = useMemo(
    () =>
      offsets(
        width,
        112,
        resizePreview?.axis === 'column'
          ? { ...layout.columnSizes, [resizePreview.index]: resizePreview.size }
          : layout.columnSizes,
      ),
    [width, layout.columnSizes, resizePreview],
  );
  const paneBoundary = (axis: 'row' | 'column', count: number) => {
    let boundary = count;
    for (const m of layout.merges ?? []) {
      const start = axis === 'row' ? m.r0 : m.c0,
        end = axis === 'row' ? m.r1 : m.c1;
      if (start < boundary && end >= boundary) boundary = start;
    }
    return boundary;
  };
  const frozenRows = paneBoundary(
      'row',
      fitFrozen(rowOffsets, layout.freezeRows, viewport.height - HEADER_HEIGHT),
    ),
    frozenColumns = paneBoundary(
      'column',
      fitFrozen(
        columnOffsets,
        layout.freezeColumns,
        viewport.width - HEADER_WIDTH,
      ),
    );
  const baseRows = visibleIndices(
    rowOffsets,
    viewport.top,
    Math.max(0, viewport.height - HEADER_HEIGHT),
    frozenRows,
  );
  const baseColumns = visibleIndices(
    columnOffsets,
    viewport.left,
    Math.max(0, viewport.width - HEADER_WIDTH),
    frozenColumns,
  );
  const merges = layout.merges ?? [];
  const visibleMerges = merges.filter(
    (m) =>
      baseRows.some((r) => r >= m.r0 && r <= m.r1) &&
      baseColumns.some((c) => c >= m.c0 && c <= m.c1),
  );
  const visibleRows = [
      ...new Set([...baseRows, ...visibleMerges.map((m) => m.r0)]),
    ].sort((a, b) => a - b),
    visibleColumns = [
      ...new Set([...baseColumns, ...visibleMerges.map((m) => m.c0)]),
    ].sort((a, b) => a - b);
  const mergeAt = (r: number, c: number) => merges.find((m) => within(r, c, m));
  const [operationError, setOperationError] = useState('');
  const bounded: Point = [
      Math.min(focus[0], height - 1),
      Math.min(focus[1], width - 1),
    ],
    activeMerge = mergeAt(...bounded),
    point: Point = activeMerge ? [activeMerge.r0, activeMerge.c0] : bounded,
    region = expandMergedSelection(
      regionOf(
        [Math.min(anchor[0], height - 1), Math.min(anchor[1], width - 1)],
        bounded,
      ),
      merges,
    );
  const selectedFormat = layout.formats[`${point[0]}:${point[1]}`];
  const selectedName = `${columnName(point[1])}${point[0] + 1}`,
    cellId = (r: number, c: number) => `${rootId}-${r}-${c}`;
  const raw = matrix[point[0]]?.[point[1]] ?? '';
  const [formulaDraft, setFormulaDraft] = useState(raw),
    formulaDirty = useRef(false);
  useEffect(() => {
    setFormulaDraft(raw);
    formulaDirty.current = false;
  }, [point[0], point[1], raw]);
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    const update = () =>
      setViewport({
        left: element.scrollLeft,
        top: element.scrollTop,
        width: element.clientWidth,
        height: element.clientHeight,
      });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, []);
  const editorVisible =
    !!edit &&
    visibleRows.includes(edit.point[0]) &&
    visibleColumns.includes(edit.point[1]);
  useLayoutEffect(() => {
    if (editorVisible) editor.current?.focus({ preventScroll: true });
  }, [edit?.point[0], edit?.point[1], editorVisible]);
  function updateLayout(next: SheetLayout) {
    if (onLayoutChange) onLayoutChange(next);
    else setLocalLayout(next);
  }
  function change(r: number, c: number, text: string) {
    if (matrix[r]?.[c] === text) return;
    onChange(
      matrix.map((row, i) =>
        i === r ? row.map((v, j) => (j === c ? text : v)) : row,
      ),
    );
  }
  function move(r: number, c: number, extend = false) {
    r = Math.max(0, Math.min(height - 1, r));
    c = Math.max(0, Math.min(width - 1, c));
    const merged = mergeAt(r, c);
    if (merged) {
      r = merged.r0;
      c = merged.c0;
    }
    const next: Point = [r, c];
    if (!extend) setAnchor(next);
    setFocus(next);
    const element = grid.current;
    if (element) {
      element.scrollTop = revealOffset(
        rowOffsets,
        r,
        element.scrollTop,
        element.clientHeight - HEADER_HEIGHT,
        frozenRows,
      );
      element.scrollLeft = revealOffset(
        columnOffsets,
        c,
        element.scrollLeft,
        element.clientWidth - HEADER_WIDTH,
        frozenColumns,
      );
      setViewport({
        left: element.scrollLeft,
        top: element.scrollTop,
        width: element.clientWidth,
        height: element.clientHeight,
      });
      element.focus({ preventScroll: true });
    }
  }
  function startEdit(r: number, c: number, text?: string) {
    const merged = mergeAt(r, c);
    if (merged) {
      r = merged.r0;
      c = merged.c0;
    }
    text ??= matrix[r]?.[c] ?? '';
    move(r, c);
    const next = { point: [r, c] as Point, text };
    editRef.current = next;
    setEdit(next);
  }
  function finishEdit(commit: boolean) {
    const current = editRef.current;
    if (!current) return;
    editRef.current = null;
    setEdit(null);
    if (commit) change(...current.point, current.text);
  }
  // Scrolling an active edit outside the virtual window must not silently discard it.
  useEffect(() => {
    if (edit && !editorVisible) {
      const element = grid.current;
      if (element) {
        const [r, c] = edit.point;
        if (r >= height || c >= width) {
          finishEdit(false);
          return;
        }
        finishEdit(true);
      }
    }
  }, [editorVisible, viewport.left, viewport.top, height, width]);
  function commitFormula() {
    if (!formulaDirty.current) return;
    formulaDirty.current = false;
    change(...point, formulaDraft);
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== grid.current || event.nativeEvent.isComposing) return;
    const [r, c] = point,
      merged = mergeAt(r, c),
      delta: Record<string, Point> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      };
    if (event.key in delta) {
      event.preventDefault();
      const [dr, dc] = delta[event.key]!;
      move(
        (dr > 0 ? (merged?.r1 ?? r) : r) + dr,
        (dc > 0 ? (merged?.c1 ?? c) : c) + dc,
        event.shiftKey,
      );
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      move(
        event.ctrlKey ? (event.key === 'Home' ? 0 : height - 1) : r,
        event.key === 'Home' ? 0 : width - 1,
        event.shiftKey,
      );
    } else if (event.key === 'Enter' || event.key === 'F2') {
      event.preventDefault();
      startEdit(r, c);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      onChange(clearCells(matrix, region));
    } else if (
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === 'a'
    ) {
      event.preventDefault();
      setAnchor([0, 0]);
      setFocus([height - 1, width - 1]);
    } else if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      startEdit(r, c, event.key);
    }
  }
  function guarded(action: () => void) {
    try {
      action();
      setOperationError('');
    } catch (e) {
      setOperationError(e instanceof Error ? e.message : String(e));
    }
  }
  function fill(axis: 'down' | 'right') {
    guarded(() => {
      if (merges.some((m) => intersects(m, region)))
        throw new Error(
          t('ابتدا ادغام سلول‌ها را بردارید.', 'Unmerge cells before filling.'),
        );
      onChange(fillCells(matrix, region, axis));
    });
  }
  function freeze() {
    guarded(() => {
      if (
        merges.some(
          (m) =>
            (m.r0 < point[0] && m.r1 >= point[0]) ||
            (m.c0 < point[1] && m.c1 >= point[1]),
        )
      )
        throw new Error(
          t(
            'مرز ثابت‌سازی از میان سلول ادغام‌شده می‌گذرد.',
            'Frozen pane crosses a merged cell.',
          ),
        );
      updateLayout({
        ...layout,
        freezeRows: point[0],
        freezeColumns: point[1],
      });
    });
  }
  function format(change: CellFormat) {
    updateLayout(applyFormat(layout, region, change));
  }
  function sizeLimit(axis: 'row' | 'column', size: number) {
    return Math.max(
      axis === 'row' ? 28 : 72,
      Math.min(axis === 'row' ? 400 : 900, Math.round(size)),
    );
  }
  function setSize(axis: 'row' | 'column', index: number, size: number) {
    const key = axis === 'row' ? 'rowSizes' : 'columnSizes';
    updateLayout({
      ...layout,
      [key]: { ...layout[key], [index]: sizeLimit(axis, size) },
    });
  }
  function startResize(
    event: PointerEvent<HTMLButtonElement>,
    axis: 'row' | 'column',
    index: number,
  ) {
    event.stopPropagation();
    event.preventDefault();
    const points = axis === 'row' ? rowOffsets : columnOffsets,
      initial = points[index + 1]! - points[index]!;
    resizeRef.current = {
      axis,
      index,
      start: axis === 'row' ? event.clientY : event.clientX,
      initial,
      size: initial,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function resize(event: PointerEvent<HTMLButtonElement>) {
    const r = resizeRef.current;
    if (!r) return;
    r.size = sizeLimit(
      r.axis,
      r.initial + (r.axis === 'row' ? event.clientY : event.clientX) - r.start,
    );
    setResizePreview({ axis: r.axis, index: r.index, size: r.size });
  }
  function finishResize(commit: boolean) {
    const r = resizeRef.current;
    resizeRef.current = null;
    setResizePreview(null);
    if (commit && r && r.size !== r.initial) setSize(r.axis, r.index, r.size);
  }
  function resizeHandle(axis: 'row' | 'column', index: number) {
    return (
      <Button
        type="button"
        variant="ghost"
        className={`sheet-resize sheet-resize-${axis}`}
        aria-label={
          axis === 'row'
            ? `${t('ارتفاع ردیف', 'Row height')} ${index + 1}`
            : `${t('عرض ستون', 'Column width')} ${columnName(index)}`
        }
        onPointerDown={(e) => startResize(e, axis, index)}
        onPointerMove={resize}
        onPointerUp={() => finishResize(true)}
        onPointerCancel={() => finishResize(false)}
        onLostPointerCapture={() => finishResize(false)}
        onKeyDown={(e) => {
          const negative = axis === 'row' ? 'ArrowUp' : 'ArrowLeft',
            positive = axis === 'row' ? 'ArrowDown' : 'ArrowRight';
          if (e.key !== negative && e.key !== positive) return;
          e.preventDefault();
          const points = axis === 'row' ? rowOffsets : columnOffsets;
          setSize(
            axis,
            index,
            points[index + 1]! - points[index]! + (e.key === positive ? 8 : -8),
          );
        }}
      />
    );
  }
  const rowY = (r: number) =>
      HEADER_HEIGHT + rowOffsets[r]! + (r < frozenRows ? viewport.top : 0),
    colX = (c: number) =>
      HEADER_WIDTH +
      columnOffsets[c]! +
      (c < frozenColumns ? viewport.left : 0);
  return (
    <section className="sheet-editor" dir={dir}>
      <div className="sheet-ribbon">
        <div className="sheet-toolbar">
          <DropdownMenu dir={dir}>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" type="button">
                <Plus size={15} />
                {t('درج', 'Insert')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent style={{ direction: dir }} align="start">
              <DropdownMenuItem
                onSelect={() =>
                  onChange([...matrix, Array<string>(width).fill('')])
                }
              >
                {t('ردیف در انتها', 'Append row')}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => onChange(matrix.map((row) => [...row, '']))}
              >
                {t('ستون در انتها', 'Append column')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu dir={dir}>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" type="button">
                <MoreHorizontal size={15} />
                {t('سلول‌ها', 'Cells')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent style={{ direction: dir }} align="start">
              <DropdownMenuItem
                onSelect={() => onChange(clearCells(matrix, region))}
              >
                <Trash2 size={15} />
                {t('پاک‌کردن محتوا', 'Clear contents')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={region.r0 === region.r1}
                onSelect={() => fill('down')}
              >
                <ArrowDown size={15} />
                {t('پرکردن پایین', 'Fill down')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={region.c0 === region.c1}
                onSelect={() => fill('right')}
              >
                <ArrowRight size={15} />
                {t('پرکردن راست', 'Fill right')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={point[0] === 0 && point[1] === 0}
                onSelect={freeze}
              >
                <Pin size={15} />
                {t('ثابت تا سلول', 'Freeze before cell')}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!layout.freezeRows && !layout.freezeColumns}
                onSelect={() =>
                  updateLayout({ ...layout, freezeRows: 0, freezeColumns: 0 })
                }
              >
                <PinOff size={15} />
                {t('آزادسازی', 'Unfreeze')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            size="sm"
            variant="ghost"
            type="button"
            disabled={
              (region.r0 === region.r1 && region.c0 === region.c1) ||
              merges.some((m) => intersects(m, region))
            }
            onClick={() =>
              guarded(() =>
                updateLayout(mergeSelection(layout, matrix, region)),
              )
            }
          >
            <Merge size={15} />
            {t('ادغام', 'Merge')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            type="button"
            disabled={!merges.some((m) => intersects(m, region))}
            onClick={() => updateLayout(unmergeSelection(layout, region))}
          >
            <SplitSquareHorizontal size={15} />
            {t('جداسازی', 'Unmerge')}
          </Button>
          <ConditionalFormats
            region={region}
            layout={layout}
            rows={height}
            columns={width}
            locale={locale}
            onChange={updateLayout}
          />
        </div>
        <div className="sheet-formatbar">
          <div className="sheet-tools">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={t('پررنگ', 'Bold')}
              aria-pressed={!!selectedFormat?.bold}
              onClick={() => format({ bold: !selectedFormat?.bold })}
            >
              <Bold size={16} />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={t('مورب', 'Italic')}
              aria-pressed={!!selectedFormat?.italic}
              onClick={() => format({ italic: !selectedFormat?.italic })}
            >
              <Italic size={16} />
            </Button>
          </div>
          <div className="sheet-tools">
            {(
              [
                { value: 'left', Icon: AlignLeft, label: t('چپ', 'Left') },
                {
                  value: 'center',
                  Icon: AlignCenter,
                  label: t('وسط', 'Center'),
                },
                { value: 'right', Icon: AlignRight, label: t('راست', 'Right') },
              ] as const
            ).map(({ value, Icon, label }) => (
              <Button
                key={value}
                type="button"
                size="icon"
                variant="ghost"
                aria-label={label}
                aria-pressed={selectedFormat?.align === value}
                onClick={() => format({ align: value })}
              >
                <Icon size={16} />
              </Button>
            ))}
          </div>
          <SelectField
            dir={dir}
            label={t('قالب عدد', 'Number format')}
            value={selectedFormat?.number ?? 'general'}
            options={[
              { value: 'general', label: t('عمومی', 'General') },
              { value: 'number', label: t('عدد', 'Number') },
              { value: 'percent', label: t('درصد', 'Percent') },
            ]}
            onChange={(v) => format({ number: v as CellFormat['number'] })}
          />
          <SelectField
            dir={dir}
            label={t('اعشار', 'Decimals')}
            disabled={
              !selectedFormat?.number || selectedFormat.number === 'general'
            }
            value={String(selectedFormat?.decimals ?? 2)}
            options={Array.from({ length: 13 }, (_, i) => ({
              value: String(i),
              label: new Intl.NumberFormat(locale).format(i),
            }))}
            onChange={(v) => format({ decimals: Number(v) })}
          />
        </div>
      </div>
      {operationError && (
        <p role="alert" className="sheet-error">
          {operationError}
        </p>
      )}
      <div className="tpl-sheet-formula" dir="ltr">
        <strong>{selectedName}</strong>
        <span aria-hidden>fx</span>
        <Input
          aria-label={t('فرمول یا مقدار سلول', 'Cell formula or value')}
          dir="ltr"
          value={formulaDraft}
          onChange={(e) => {
            formulaDirty.current = true;
            setFormulaDraft(e.target.value);
          }}
          onBlur={commitFormula}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitFormula();
              grid.current?.focus();
            } else if (e.key === 'Escape') {
              formulaDirty.current = false;
              setFormulaDraft(raw);
              grid.current?.focus();
            }
          }}
        />
      </div>
      {(layout.freezeRows !== frozenRows ||
        layout.freezeColumns !== frozenColumns) && (
        <p className="sheet-hint" role="status">
          {t(
            'تعداد بخش‌های ثابت با توجه به اندازه صفحه کاهش یافته است.',
            'Frozen panes are reduced to fit the current viewport.',
          )}
        </p>
      )}
      <div
        ref={grid}
        className="sheet-viewport"
        dir="ltr"
        role="grid"
        aria-label={t('کاربرگ قابل ویرایش', 'Editable worksheet')}
        aria-rowcount={height + 1}
        aria-colcount={width + 1}
        aria-activedescendant={
          visibleRows.includes(point[0]) && visibleColumns.includes(point[1])
            ? cellId(...point)
            : undefined
        }
        tabIndex={0}
        onKeyDown={key}
        onCopy={(e) => {
          if (e.target !== grid.current) return;
          e.preventDefault();
          e.clipboardData.setData(
            'text/plain',
            matrix
              .slice(region.r0, region.r1 + 1)
              .map((row) => row.slice(region.c0, region.c1 + 1).join('\t'))
              .join('\n'),
          );
        }}
        onPaste={(e) => {
          if (e.target !== grid.current) return;
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          const cells = text
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .replace(/\n$/, '')
            .split('\n')
            .map((row) => row.split('\t'));
          const end: Point = [
            point[0] + cells.length - 1,
            point[1] + Math.max(...cells.map((row) => row.length)) - 1,
          ];
          guarded(() => {
            if (merges.some((m) => intersects(m, regionOf(point, end))))
              throw new Error(
                t(
                  'ابتدا ادغام سلول‌ها را بردارید.',
                  'Unmerge cells before pasting.',
                ),
              );
            onChange(pasteCells(matrix, point, cells));
            setAnchor(point);
            setFocus(end);
          });
        }}
      >
        <div
          className="sheet-canvas"
          style={{
            width: HEADER_WIDTH + columnOffsets[width]!,
            height: HEADER_HEIGHT + rowOffsets[height]!,
          }}
        >
          <div role="row" aria-rowindex={1} className="sheet-header-row">
            <div
              role="columnheader"
              className="sheet-corner"
              style={{
                left: viewport.left,
                top: viewport.top,
                width: HEADER_WIDTH,
                height: HEADER_HEIGHT,
              }}
            >
              <Button
                variant="ghost"
                type="button"
                tabIndex={-1}
                aria-label={t('انتخاب همه', 'Select all')}
                onClick={() => {
                  setAnchor([0, 0]);
                  setFocus([height - 1, width - 1]);
                  grid.current?.focus();
                }}
              >
                #
              </Button>
            </div>
            {visibleColumns.map((c) => (
              <div
                role="columnheader"
                aria-colindex={c + 2}
                key={c}
                className="sheet-column-header"
                data-frozen={c < frozenColumns}
                style={{
                  left: colX(c),
                  top: viewport.top,
                  width: columnOffsets[c + 1]! - columnOffsets[c]!,
                  height: HEADER_HEIGHT,
                }}
              >
                <Button
                  variant="ghost"
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setAnchor([0, c]);
                    setFocus([height - 1, c]);
                    grid.current?.focus();
                  }}
                >
                  {columnName(c)}
                </Button>
                {resizeHandle('column', c)}
              </div>
            ))}
          </div>
          {visibleRows.map((r) => (
            <div
              role="row"
              aria-rowindex={r + 2}
              key={r}
              className="sheet-grid-row"
            >
              <div
                role="rowheader"
                className="sheet-row-header"
                data-frozen={r < frozenRows}
                style={{
                  left: viewport.left,
                  top: rowY(r),
                  width: HEADER_WIDTH,
                  height: rowOffsets[r + 1]! - rowOffsets[r]!,
                }}
              >
                <Button
                  variant="ghost"
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setAnchor([r, 0]);
                    setFocus([r, width - 1]);
                    grid.current?.focus();
                  }}
                >
                  {r + 1}
                </Button>
                {resizeHandle('row', r)}
              </div>
              {visibleColumns.map((c) => {
                const merged = mergeAt(r, c);
                if (merged && (merged.r0 !== r || merged.c0 !== c)) return null;
                const id = `${r}:${c}`,
                  active = r === point[0] && c === point[1],
                  format = layout.formats[id],
                  selected = within(r, c, region),
                  editing = edit?.point[0] === r && edit.point[1] === c;
                const result = results[r]?.[c] ?? matrix[r]?.[c] ?? '',
                  color = conditionalColor(layout.rules ?? [], r, c, result),
                  error =
                    matrix[r]?.[c]?.startsWith('=') &&
                    typeof result === 'string' &&
                    result.startsWith('#');
                return (
                  <div
                    role="gridcell"
                    id={cellId(r, c)}
                    key={c}
                    aria-colindex={c + 2}
                    aria-rowspan={
                      merged ? merged.r1 - merged.r0 + 1 : undefined
                    }
                    aria-colspan={
                      merged ? merged.c1 - merged.c0 + 1 : undefined
                    }
                    aria-selected={selected}
                    aria-invalid={error || undefined}
                    className="sheet-cell"
                    data-active={active}
                    data-selected={selected}
                    data-frozen-row={r < frozenRows}
                    data-frozen-column={c < frozenColumns}
                    style={{
                      left: colX(c),
                      top: rowY(r),
                      width:
                        columnOffsets[(merged?.c1 ?? c) + 1]! -
                        columnOffsets[c]!,
                      height:
                        rowOffsets[(merged?.r1 ?? r) + 1]! - rowOffsets[r]!,
                      backgroundColor: color,
                      color: color
                        ? (parseInt(color.slice(1, 3), 16) * 299 +
                            parseInt(color.slice(3, 5), 16) * 587 +
                            parseInt(color.slice(5, 7), 16) * 114) /
                            1000 >=
                          140
                          ? '#111827'
                          : '#ffffff'
                        : undefined,
                      fontWeight: format?.bold ? 700 : undefined,
                      fontStyle: format?.italic ? 'italic' : undefined,
                      textAlign: format?.align,
                    }}
                    onPointerDown={(e) => {
                      if (editing) return;
                      finishEdit(true);
                      move(r, c, e.shiftKey);
                    }}
                    onPointerEnter={(e) => {
                      if (e.buttons === 1 && !editRef.current) move(r, c, true);
                    }}
                    onDoubleClick={() => startEdit(r, c)}
                  >
                    {editing ? (
                      <Input
                        ref={editor}
                        aria-label={`${columnName(c)}${r + 1}`}
                        dir="auto"
                        value={edit.text}
                        onChange={(e) => {
                          const next = {
                            point: edit.point,
                            text: e.target.value,
                          };
                          editRef.current = next;
                          setEdit(next);
                        }}
                        onBlur={() => finishEdit(true)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            finishEdit(false);
                            grid.current?.focus();
                          } else if (e.key === 'Enter' || e.key === 'Tab') {
                            e.preventDefault();
                            finishEdit(true);
                            move(
                              (e.key === 'Enter' && !e.shiftKey
                                ? (merged?.r1 ?? r)
                                : r) +
                                (e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0),
                              (e.key === 'Tab' && !e.shiftKey
                                ? (merged?.c1 ?? c)
                                : c) +
                                (e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0),
                            );
                          }
                        }}
                      />
                    ) : (
                      <span dir="auto">
                        {displayCell(result, format, locale)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <footer className="sheet-status">
        <span dir="ltr">
          {columnName(region.c0)}
          {region.r0 + 1}:{columnName(region.c1)}
          {region.r1 + 1}
        </span>
        <span>
          {new Intl.NumberFormat(locale).format(height)} ×{' '}
          {new Intl.NumberFormat(locale).format(width)}
        </span>
        <span>
          {t(
            'کلیدهای جهت، Shift برای انتخاب، Enter یا F2 برای ویرایش',
            'Arrows, Shift to select, Enter or F2 to edit',
          )}
        </span>
      </footer>
    </section>
  );
}
