import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button } from './Button';
import { Input } from './Input';
import { Checkbox } from './checkbox';
import { Highlight } from './Content';
import {
  visibleTree,
  toggleTreeSelection,
  type TreeOption,
  type VisibleTreeNode,
} from '../forms/hierarchy';
import { indexTree, selectionState } from '../forms/tree-edit';
import './tree-view.css';

export type TreeViewProps = {
  nodes: readonly TreeOption[];
  value: readonly string[];
  onChange: (value: string[]) => void;
  label: string;
  locale?: string;
  disabled?: boolean;
  multiple?: boolean;
  includeBranches?: boolean;
  searchable?: boolean;
  id?: string;
  onActivate?: (node: TreeOption) => void;
  renderActions?: (node: TreeOption) => ReactNode;
};
/** Shared tree for both embedded explorers and tree-selection dialogs.
 * Only enabled targets participate in tri-state selection. Focus is independent of selection. */
export function TreeView({
  nodes,
  value,
  onChange,
  label,
  locale = 'en',
  disabled = false,
  multiple = false,
  includeBranches = false,
  searchable = true,
  id,
  onActivate,
  renderActions,
}: TreeViewProps) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const generated = useId(),
    treeId = id ?? generated;
  const [query, setQuery] = useState(''),
    [expanded, setExpanded] = useState<Set<string>>(() => new Set()),
    [active, setActive] = useState('');
  const index = useMemo(() => indexTree(nodes), [nodes]);
  const rows = useMemo(
    () => visibleTree(nodes, expanded, query, includeBranches, locale),
    [nodes, expanded, query, includeBranches, locale],
  );
  const selected = useMemo(() => new Set(value), [value]);
  const refs = useRef(new Map<string, HTMLDivElement>());
  const focused = rows.some((row) => row.id === active) ? active : rows[0]?.id;
  useEffect(() => {
    if (active && !index.has(active)) setActive('');
  }, [active, index]);
  function expand(nodeId: string, next: boolean) {
    setExpanded((old) => {
      const copy = new Set(old);
      if (next) copy.add(nodeId);
      else copy.delete(nodeId);
      return copy;
    });
  }
  function targets(row: VisibleTreeNode) {
    return row.disabled
      ? []
      : row.branch && multiple && !includeBranches
        ? row.leafIds
        : row.selectable
          ? [row.id]
          : [];
  }
  function select(row: VisibleTreeNode) {
    const ids = targets(row);
    if (disabled || !ids.length) return;
    onChange(
      multiple
        ? toggleTreeSelection(
            value,
            ids,
            selectionState(selected, ids) !== true,
          )
        : ids,
    );
    if (!multiple) onActivate?.(index.get(row.id)!.node);
  }
  function focus(nodeId: string | undefined) {
    if (!nodeId) return;
    setActive(nodeId);
    refs.current.get(nodeId)?.focus();
  }
  function keyDown(e: KeyboardEvent<HTMLDivElement>, row: VisibleTreeNode) {
    if (e.target !== e.currentTarget) return;
    const position = rows.findIndex((item) => item.id === row.id);
    switch (e.key) {
      case 'ArrowDown':
        focus(rows[position + 1]?.id);
        break;
      case 'ArrowUp':
        focus(rows[position - 1]?.id);
        break;
      case 'Home':
        focus(rows[0]?.id);
        break;
      case 'End':
        focus(rows.at(-1)?.id);
        break;
      case 'ArrowRight':
      case 'ArrowLeft': {
        const forward = e.key === (dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
        if (forward) {
          if (row.branch && !row.expanded && !query.trim())
            expand(row.id, true);
          else if (row.branch && rows[position + 1]?.depth === row.depth + 1)
            focus(rows[position + 1]?.id);
        } else if (row.expanded && !query.trim()) expand(row.id, false);
        else focus(index.get(row.id)?.parentId ?? undefined);
        break;
      }
      case ' ':
      case 'Enter':
        select(row);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
  return (
    <div className="ds-tree" dir={dir}>
      {searchable && (
        <div className="tpl-search">
          <Search size={16} />
          <Input
            aria-label={t('جست‌وجوی درخت', 'Search tree')}
            placeholder={t('جست‌وجو…', 'Search…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}
      <div className="ds-tree-toolbar">
        <span>
          {new Intl.NumberFormat(locale).format(index.size)} {t('گره', 'nodes')}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!!query.trim() || !index.size}
          onClick={() =>
            setExpanded(
              new Set(
                [...index]
                  .filter(([, entry]) => entry.node.children?.length)
                  .map(([key]) => key),
              ),
            )
          }
        >
          {t('باز کردن همه', 'Expand all')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!!query.trim() || !expanded.size}
          onClick={() => setExpanded(new Set())}
        >
          {t('بستن همه', 'Collapse all')}
        </Button>
      </div>
      <div
        id={treeId}
        className="ds-tree-scroll"
        role="tree"
        aria-label={label}
        aria-multiselectable={multiple || undefined}
      >
        {rows.map((row) => {
          const ids = targets(row),
            checked = selectionState(selected, ids),
            entry = index.get(row.id)!;
          return (
            <div
              key={row.id}
              ref={(el) => {
                if (el) refs.current.set(row.id, el);
                else refs.current.delete(row.id);
              }}
              role="treeitem"
              aria-level={row.depth + 1}
              aria-expanded={row.branch ? row.expanded : undefined}
              aria-selected={
                !multiple && ids.length ? checked === true : undefined
              }
              aria-checked={
                multiple && ids.length
                  ? checked === 'indeterminate'
                    ? 'mixed'
                    : checked
                  : undefined
              }
              aria-disabled={disabled || row.disabled || undefined}
              tabIndex={focused === row.id ? 0 : -1}
              onFocus={() => setActive(row.id)}
              onKeyDown={(e) => keyDown(e, row)}
              className="ds-tree-row"
              data-selected={checked === true}
              style={{
                paddingInlineStart: `${Math.min(row.depth, 16) * 14 + 4}px`,
              }}
            >
              {row.branch ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  tabIndex={-1}
                  aria-label={
                    row.expanded
                      ? t('بستن شاخه', 'Collapse branch')
                      : t('باز کردن شاخه', 'Expand branch')
                  }
                  disabled={!!query.trim()}
                  onClick={() => expand(row.id, !row.expanded)}
                >
                  {row.expanded ? (
                    <ChevronDown size={15} />
                  ) : dir === 'rtl' ? (
                    <ChevronLeft size={15} />
                  ) : (
                    <ChevronRight size={15} />
                  )}
                </Button>
              ) : (
                <span className="ds-tree-spacer" />
              )}
              {multiple && (
                <Checkbox
                  tabIndex={-1}
                  checked={checked}
                  disabled={disabled || !ids.length}
                  aria-label={row.label}
                  onCheckedChange={() => select(row)}
                />
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ds-tree-label"
                tabIndex={-1}
                disabled={disabled || !ids.length}
                onClick={() => select(row)}
              >
                <Highlight text={row.label} query={query.trim()} />
              </Button>
              {renderActions && (
                <div className="ds-tree-actions">
                  {renderActions(entry.node)}
                </div>
              )}
            </div>
          );
        })}
        {!rows.length && (
          <div className="tpl-empty" role="status">
            {t('گرهی یافت نشد.', 'No nodes found.')}
          </div>
        )}
      </div>
    </div>
  );
}
