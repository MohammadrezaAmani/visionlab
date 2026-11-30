import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import { gridColumns, gridRowRange } from './grid-layout';
import './virtual-grid.css';
/** Responsive card grid with variable-height virtual rows. Grouped/full-width cards belong to the caller's ordinary grid. */
export function VirtualGrid<T>({
  items,
  getKey,
  renderItem,
  label,
  minCardWidth = 260,
  gap = 12,
  height = 520,
  estimateHeight = 220,
}: {
  items: readonly T[];
  getKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  label: string;
  minCardWidth?: number;
  gap?: number;
  height?: number;
  estimateHeight?: number;
}) {
  const scroll = useRef<HTMLDivElement>(null),
    [width, setWidth] = useState(0),
    [focused, setFocused] = useState<string | null>(null);
  const columns = gridColumns(width, items.length, minCardWidth, gap),
    rowCount = Math.ceil(items.length / columns),
    virtualized = rowCount * estimateHeight > height;
  const focusedIndex =
      focused === null
        ? -1
        : items.findIndex((item) => getKey(item) === focused),
    focusedRow = focusedIndex < 0 ? -1 : Math.floor(focusedIndex / columns);
  const v = useVirtualizer({
    count: virtualized ? rowCount : 0,
    getScrollElement: () => scroll.current,
    estimateSize: () => estimateHeight + gap,
    overscan: 3,
    initialRect: { width: 0, height },
    getItemKey: (index) => {
      const item = items[index * columns];
      return item === undefined ? index : `${columns}:${getKey(item)}`;
    },
    rangeExtractor: (range) =>
      [
        ...new Set([
          ...defaultRangeExtractor(range),
          ...(focusedRow >= 0 ? [focusedRow] : []),
        ]),
      ].sort((a, b) => a - b),
  });
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(measure);
    observer?.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  useLayoutEffect(() => {
    v.measure();
  }, [columns, width, estimateHeight, gap]);
  function renderRow(index: number) {
    const { start, end } = gridRowRange(index, columns, items.length);
    return (
      <div
        className="ds-virtual-grid-row"
        style={{ gridTemplateColumns: `repeat(${columns},minmax(0,1fr))`, gap }}
      >
        {items.slice(start, end).map((item, i) => (
          <div
            key={getKey(item)}
            role="listitem"
            aria-posinset={start + i + 1}
            aria-setsize={items.length}
            data-card-key={getKey(item)}
            className="ds-virtual-grid-item"
          >
            {renderItem(item, start + i)}
          </div>
        ))}
      </div>
    );
  }
  const measured = v.getVirtualItems();
  // Portal or first-frame measurement may not yet exist; render a finite initial window instead of a blank list.
  const fallback = Array.from(
    {
      length: Math.min(
        rowCount,
        Math.ceil(height / Math.max(1, estimateHeight)) + 3,
      ),
    },
    (_, index) => ({
      index,
      start: index * (estimateHeight + gap),
      key: index,
    }),
  );
  return (
    <div
      ref={scroll}
      className="ds-virtual-grid"
      role="list"
      aria-label={label}
      style={{ maxHeight: virtualized ? height : undefined }}
      onFocusCapture={(e) => {
        const target = (e.target as HTMLElement).closest<HTMLElement>(
          '[data-card-key]',
        );
        if (target?.dataset.cardKey) setFocused(target.dataset.cardKey);
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setFocused(null);
      }}
    >
      {virtualized ? (
        <div
          style={{
            height: Math.max(
              v.getTotalSize(),
              measured.length ? 0 : rowCount * (estimateHeight + gap),
            ),
            position: 'relative',
          }}
        >
          {(measured.length ? measured : fallback).map((row) => (
            <div
              key={row.key}
              data-index={row.index}
              ref={v.measureElement}
              className="ds-virtual-grid-position"
              style={{ top: row.start, paddingBlockEnd: gap }}
            >
              {renderRow(row.index)}
            </div>
          ))}
        </div>
      ) : (
        <div className="ds-virtual-grid-static" style={{ gap }}>
          {Array.from({ length: rowCount }, (_, index) => (
            <div key={index}>{renderRow(index)}</div>
          ))}
        </div>
      )}
    </div>
  );
}
