import { xlsxExporter } from '@/template/data/xlsx-export-profile';
import {
  ExportDialog,
  TablePrintPreview,
  type ExportKind,
  type ExportRequest,
  type PrintSnapshot,
} from './ExportDialog';
import { ImportHistory } from './ImportHistory';
import {
  validateExportColumns,
  appendImportHistory,
  autoImportMapping,
} from './transfer-config';
import { VirtualGrid } from '../ui/VirtualGrid';
import {
  canStreamToFile,
  openExportSink,
  writeTabularStream,
} from './stream-export';
import type { RemoteFacets } from './remote-source';
import { SavedViews } from './SavedViews';
import { CellEditor } from './CellEditor';
import { DataGrid } from './DataGrid';
import { validateCellText, type GridColumn } from './grid-model';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import { ImportDialog, type ImportPolicy } from './ImportDialog';
import type { MergeMode } from './import-model';
import { lazy, Suspense } from 'react';
import {
  evaluateAdvancedFilter,
  validateAdvancedFilter,
  type FilterGroup,
  type AdvancedField,
} from './advanced-filter';
import { ActionButton } from '@/template/ui/action-button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/template/shadcn/dropdown-menu';
import { SelectField } from '../ui/SelectField';
import { Checkbox } from '@/template/ui/checkbox';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getGroupedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnOrderState,
  type ColumnPinningState,
  type ColumnSizingState,
  type ExpandedState,
  type GroupingState,
  type PaginationState,
  type Row,
  type RowSelectionState,
  type SortingState,
  type Table,
  type VisibilityState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Download,
  List,
  LayoutGrid,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/template/ui/Button';
import { Input } from '@/template/ui/Input';
import { ColumnSettings } from './ColumnSettings';
import {
  ActionConfirmDialog,
  RowActions,
  type ActionConfirmation,
  type RowAction,
} from './RowActions';
import { resolveRowAction } from './row-action-model';
import './table-layout.css';
import {
  ActiveTableFilters,
  TableFilters,
  type FilterField,
} from './TableFilters';
import { matchesFilter, encodeCSV, type FilterValue } from './model';
import {
  moveBefore,
  pinRecord,
  partitionRows,
  selectRange,
  selectionForPage,
  updateQuerySelection,
  type RowPins,
  type QuerySelection,
} from './table-operations';
import { PageJump } from './PageJump';
// The product build decides whether optional table file transfers are reachable.
// The full template can still opt in without modifying the table implementation.
const ImportSourceDialog =
  import.meta.env.VITE_TEMPLATE_FULL_FEATURES === '1'
    ? /* @__PURE__ */ lazy(() =>
        import('./ImportSourceDialog').then((module) => ({
          default: module.ImportSourceDialog,
        })),
      )
    : null;
export type TableColumn<T> = ColumnDef<T, unknown> & {
  id: string;
  meta?: {
    label?: string;
    /** Disable export for non-exportable or sensitive data columns. */
    exportable?: boolean;
    /** Card title, ordinary field or full-width field. All visible columns remain rendered. */
    cardRole?: 'title' | 'detail' | 'wide';
    filter?: 'text' | 'number' | 'date' | 'set';
    editor?: 'text' | 'number' | 'date' | 'select' | 'boolean' | 'color';
    advancedKind?: AdvancedField['kind'];
    options?: {
      value: string;
      label: string;
    }[];
  };
};
export type TableQuery = {
  search: string;
  advanced?: FilterGroup;
  sorting: SortingState;
  filters: ColumnFiltersState;
  pagination: PaginationState;
};
export type RemoteTable<T = unknown> = {
  facets?: RemoteFacets;
  streamRows?: (
    query: TableQuery,
    context: {
      signal: AbortSignal;
      excludedIds: string[];
      onProgress: (loaded: number, total?: number) => void;
    },
  ) => AsyncIterable<T>;
  exportRows?: (
    query: TableQuery,
    context: {
      signal: AbortSignal;
      excludedIds: string[];
      onProgress: (loaded: number, total?: number) => void;
    },
  ) => Promise<T[]>;
  query: TableQuery;
  onQueryChange: (query: TableQuery) => void;
  rowCount?: number;
  /** Enable only if the server implements the same advanced filter contract. */
  supportsAdvancedFilters?: boolean;
  cursor?: {
    hasNext: boolean;
    hasPrevious: boolean;
    next: () => void;
    previous: () => void;
  };
  loading?: boolean;
  error?: string;
  retry?: () => void;
};
export type QueryScope = Omit<TableQuery, 'pagination'>;
export type BulkTarget<T> =
  | { kind: 'rows'; rows: T[] }
  | { kind: 'query'; query: QueryScope; excludedIds: string[] };
export type BulkAction<T> = {
  id: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  /** Enable only if the application/server supports the complete query and exclusions contract. */
  supportsQuerySelection?: boolean;
  disabled?: (target: BulkTarget<T>) => boolean;
  confirmation?: ActionConfirmation;
  successMessage?: string;
  onRun: (target: BulkTarget<T>) => void | Promise<void>;
};
export type DataTableProps<T> = {
  data: T[];
  columns: TableColumn<T>[];
  getRowId: (row: T) => string;
  getSubRows?: (row: T) => T[] | undefined;
  hasTreeChildren?: (row: T) => boolean;
  onTreeExpand?: (row: T) => void;
  treeStatus?: (
    row: T,
  ) =>
    | { loading?: boolean; error?: string; loaded?: boolean; hasMore?: boolean }
    | undefined;
  onTreeLoadMore?: (row: T) => void;
  onTreeRefresh?: (row: T) => void;
  locale?: string;
  /** Override the locale-derived layout direction for embedded tables. */
  dir?: 'rtl' | 'ltr';
  persistenceKey?: string;
  remote?: RemoteTable<T>;
  virtual?: boolean;
  pageSizes?: number[];
  bulkActions?: readonly BulkAction<T>[];
  /** Pin visible-page leaf records; disabled during grouping/tree display. */
  rowPinning?: boolean;
  onBulkAction?: (rows: T[]) => void | Promise<void>;
  bulkLabel?: string;
  bulkConfirmation?: ActionConfirmation;
  /** Return only operations applicable to this record. Synthetic group rows never get actions. */
  rowActions?: (row: T) => readonly RowAction<T>[];
  getRowLabel?: (row: T) => string;
  validateImport?: (
    row: Record<string, string>,
    sourceRow: number,
  ) => string | undefined;
  onImport?: (
    mapped: Record<string, string>[],
    mode: MergeMode,
  ) => void | Promise<void>;
  importPolicy?: ImportPolicy;
  renderCard?: (row: T) => ReactNode;
  emptyText?: string;
  onEdit?: (row: T, columnId: string, value: string) => void | Promise<void>;
  editableColumns?: string[];
  /** Atomic batch editing of the selected page snapshot. The consumer must validate and persist before resolving. */
  batchEdit?: {
    write: (row: T, columnId: string, value: string) => T;
    validate?: (row: T) => T;
    onCommit: (
      before: readonly T[],
      after: readonly T[],
    ) => void | Promise<void>;
  };
};
const resolve = <T,>(updater: T | ((prev: T) => T), old: T): T =>
  typeof updater === 'function' ? (updater as (p: T) => T)(old) : updater;
const initialQuery: TableQuery = {
  search: '',
  sorting: [],
  filters: [],
  pagination: { pageIndex: 0, pageSize: 25 },
};
function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function SelectionBox({
  checked,
  mixed,
  onChange,
  label,
}: {
  checked: boolean;
  mixed?: boolean;
  onChange: (value: boolean, extend?: boolean) => void;
  label: string;
}) {
  const extend = useRef(false);
  return (
    <Checkbox
      checked={mixed && !checked ? 'indeterminate' : checked}
      aria-label={label}
      onClickCapture={(event) => {
        extend.current = event.shiftKey;
      }}
      onCheckedChange={(v) => {
        onChange(v === true, extend.current);
        extend.current = false;
      }}
    />
  );
}
function readView(key?: string) {
  try {
    if (!key) return;
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (raw?.version !== 1) return;
    const strings = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((x): x is string => typeof x === 'string')
        : [];
    const object = (v: unknown): Record<string, unknown> =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? (v as Record<string, unknown>)
        : {};
    const visibility = Object.fromEntries(
      Object.entries(object(raw.visibility)).filter(
        (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
      ),
    );
    const sizing = Object.fromEntries(
      Object.entries(object(raw.sizing)).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === 'number' &&
          Number.isFinite(entry[1]) &&
          entry[1] > 0,
      ),
    );
    const pin = object(raw.pinning);
    return {
      visibility,
      order: strings(raw.order),
      pinning: { left: strings(pin.left), right: strings(pin.right) },
      sizing,
      grouping: strings(raw.grouping),
      view: (raw.view === 'cards' || raw.view === 'compact'
        ? raw.view
        : 'table') as 'table' | 'cards' | 'compact',
    };
  } catch {
    return undefined;
  }
}
function EditableCell<T>({
  row,
  columnId,
  value,
  onEdit,
  t,
  editor,
  locale,
  dir,
  display,
}: {
  row: T;
  columnId: string;
  value: unknown;
  onEdit: NonNullable<DataTableProps<T>['onEdit']>;
  editor?: TableColumn<T>['meta'];
  locale: string;
  dir: 'rtl' | 'ltr';
  display: ReactNode;
  t: (a: string, b: string) => string;
}) {
  const [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  if (!editing)
    return (
      <ActionButton
        type="button"
        className="tpl-edit-cell"
        onClick={() => {
          setDraft(String(value ?? ''));
          setError('');
          setEditing(true);
        }}
      >
        {value === '' || value == null ? '—' : display}{' '}
        <span aria-hidden>✎</span>
      </ActionButton>
    );
  const kind = editor?.editor ?? 'text';
  return (
    <div className="tpl-cell-editor">
      <CellEditor
        kind={kind}
        label={editor?.label ?? columnId}
        locale={locale}
        dir={dir}
        disabled={busy}
        value={draft}
        onChange={setDraft}
        options={editor?.options}
        autoFocus
        onEnter={() => void save()}
        onEscape={() => setEditing(false)}
      />
      <Button
        type="button"
        size="sm"
        disabled={busy}
        onClick={() => void save()}
      >
        {t('ذخیره', 'Save')}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => setEditing(false)}
      >
        {t('لغو', 'Cancel')}
      </Button>
      {error && <small role="alert">{error}</small>}
    </div>
  );
  async function save() {
    if (busy) return;
    try {
      validateCellText(
        {
          label: editor?.label ?? columnId,
          editor: kind,
          options: editor?.options,
        },
        draft,
      );
    } catch {
      setError(t('مقدار معتبر نیست', 'Invalid value'));
      return;
    }
    setBusy(true);
    try {
      await onEdit(row, columnId, draft);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
}
export function DataTable<T>({
  data,
  columns,
  getRowId,
  getSubRows,
  hasTreeChildren,
  onTreeExpand,
  treeStatus,
  onTreeLoadMore,
  onTreeRefresh,
  locale = 'en',
  dir = /^(fa|ar|he|ur|ckb|ku-Arab)(-|$)/i.test(locale) ? 'rtl' : 'ltr',
  persistenceKey,
  remote,
  virtual = false,
  pageSizes = [10, 25, 50, 100],
  onBulkAction,
  bulkLabel,
  bulkConfirmation,
  bulkActions = [],
  rowPinning = true,
  rowActions,
  getRowLabel,
  validateImport,
  onImport,
  importPolicy,
  renderCard,
  emptyText,
  onEdit,
  editableColumns = [],
  batchEdit,
}: DataTableProps<T>) {
  const rtl = dir === 'rtl',
    fa = locale.startsWith('fa'),
    t = (a: string, b: string) => (fa ? a : b),
    format = (n: number) => new Intl.NumberFormat(locale).format(n);
  const [local, setLocal] = useState(initialQuery);
  const [batchIds, setBatchIds] = useState<string[] | null>(null);
  const query = remote?.query ?? local;
  const change = (next: TableQuery) =>
    remote ? remote.onQueryChange(next) : setLocal(next);
  const update = <K extends keyof TableQuery>(
    key: K,
    updater: TableQuery[K] | ((v: TableQuery[K]) => TableQuery[K]),
  ) => {
    const next = { ...query, [key]: resolve(updater, query[key]) };
    if (key !== 'pagination')
      next.pagination = { ...next.pagination, pageIndex: 0 };
    change(next);
  };
  const [saved] = useState(() => {
    const raw = readView(persistenceKey);
    if (!raw) return undefined;
    const ids = new Set(columns.map((c) => c.id));
    return {
      ...raw,
      visibility: Object.fromEntries(
        Object.entries(raw.visibility).filter(([id]) => ids.has(id)),
      ),
      order: raw.order.filter((id) => ids.has(id) || id === '__selection'),
      pinning: {
        left: raw.pinning.left.filter((id) => ids.has(id)),
        right: raw.pinning.right.filter((id) => ids.has(id)),
      },
      sizing: Object.fromEntries(
        Object.entries(raw.sizing).filter(([id]) => ids.has(id)),
      ),
      grouping: raw.grouping.filter((id) => ids.has(id)),
    };
  });
  const [visibility, setVisibility] = useState<VisibilityState>(
    saved?.visibility ?? {},
  );
  const [order, setOrder] = useState<ColumnOrderState>(saved?.order ?? []);
  const [pinning, setPinning] = useState<ColumnPinningState>(
    saved?.pinning ?? {},
  );
  const [sizing, setSizing] = useState<ColumnSizingState>(saved?.sizing ?? {});
  const [grouping, setGrouping] = useState<GroupingState>(
    remote ? [] : (saved?.grouping ?? []),
  );
  const [view, setView] = useState<'table' | 'cards' | 'compact'>(
    saved?.view ?? 'table',
  );
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [pins, setPins] = useState<RowPins>({ top: [], bottom: [] });
  const [querySelection, setQuerySelection] = useState<QuerySelection | null>(
    null,
  );
  const { pagination: _pagination, ...scope } = query;
  const scopeKey = JSON.stringify(scope);
  const activeAll =
    remote && querySelection?.scope === scopeKey ? querySelection : null;
  const pageIds = useMemo(() => {
    const ids: string[] = [];
    const visit = (items: T[]) => {
      for (const row of items) {
        ids.push(getRowId(row));
        const children = getSubRows?.(row);
        if (children?.length) visit(children);
      }
    };
    visit(data);
    return ids;
  }, [data, getRowId, getSubRows]);
  const selectedState = activeAll
    ? selectionForPage(pageIds, activeAll)
    : selection;
  function changeSelection(
    updater:
      RowSelectionState | ((old: RowSelectionState) => RowSelectionState),
  ) {
    if (activeAll) {
      setQuerySelection((old) =>
        old?.scope === scopeKey
          ? updateQuerySelection(
              old,
              pageIds,
              resolve(updater, selectionForPage(pageIds, old)),
            )
          : old,
      );
    } else setSelection(updater);
  }
  function clearSelection() {
    setSelection({});
    setQuerySelection(null);
  }
  const selectionAnchor = useRef<string | null>(null);
  const pinEnabled = rowPinning && !getSubRows && !grouping.length;
  const pinsRef = useRef(pins);
  pinsRef.current = pinEnabled ? pins : { top: [], bottom: [] };
  const hasActions = !!rowActions || pinEnabled;
  function toggleRow(
    table: Table<T>,
    id: string,
    checked: boolean,
    extend?: boolean,
  ) {
    const visibleRows = table
      .getRowModel()
      .rows.filter((r) => r.getCanSelect());
    const parts = partitionRows(visibleRows, (r) => r.id, pinsRef.current);
    const ids = [...parts.top, ...parts.center, ...parts.bottom].map(
      (r) => r.id,
    );
    if (extend)
      table.setRowSelection((old) =>
        selectRange(ids, selectionAnchor.current, id, checked, old),
      );
    else {
      selectionAnchor.current = id;
      table.getRow(id).toggleSelected(checked);
    }
  }
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    | {
        rowId: string;
        actionId: string;
        confirmation: ActionConfirmation;
        destructive?: boolean;
      }
    | {
        bulkTarget:
          | { kind: 'rows'; ids: string[] }
          | {
              kind: 'query';
              query: QueryScope;
              scope: string;
              excludedIds: string[];
            };
        bulkActionId: string;
        confirmation: ActionConfirmation;
        destructive?: boolean;
      }
    | null
  >(null);
  const [actionBusy, setActionBusy] = useState(false);
  const actionLock = useRef(false);
  const [actionError, setActionError] = useState('');
  const [exportOpen, setExportOpen] = useState(false),
    [printSnapshot, setPrintSnapshot] = useState<PrintSnapshot | null>(null);
  const [importRows, setImportRows] = useState<string[][] | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importName, setImportName] = useState('');
  const importLock = useRef(false);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  useEffect(() => {
    if (persistenceKey)
      try {
        localStorage.setItem(
          persistenceKey,
          JSON.stringify({
            version: 1,
            visibility,
            order,
            pinning,
            sizing,
            grouping,
            view,
          }),
        );
      } catch {}
  }, [persistenceKey, visibility, order, pinning, sizing, grouping, view]);
  const remoteQueryKey = remote ? JSON.stringify(remote.query) : null;
  useEffect(() => {
    if (remoteQueryKey !== null) {
      setSelection({});
      selectionAnchor.current = null;
    }
  }, [remoteQueryKey]);
  useEffect(() => {
    if (!remote || querySelection?.scope !== scopeKey) setQuerySelection(null);
  }, [scopeKey, !!remote]);
  const advancedFields: AdvancedField[] = useMemo(
    () =>
      columns
        .filter(
          (c) =>
            c.enableColumnFilter !== false &&
            ('accessorKey' in c || 'accessorFn' in c),
        )
        .map((c) => ({
          id: c.id,
          label: c.meta?.label ?? c.id,
          kind: c.meta?.advancedKind ?? c.meta?.filter ?? 'text',
          options: c.meta?.options,
        })),
    [columns],
  );
  const advancedId = '__template_advanced_filter';
  const effectiveFilters = useMemo(
    () =>
      query.advanced?.children.length
        ? [
            ...query.filters.filter((f) => f.id !== advancedId),
            { id: advancedId, value: query.advanced },
          ]
        : query.filters,
    [query.advanced, query.filters],
  );
  const defs = useMemo<ColumnDef<T, unknown>[]>(
    () => [
      {
        id: '__selection',
        header: ({ table }) => (
          <SelectionBox
            label={t('انتخاب صفحه', 'Select page')}
            checked={table.getIsAllPageRowsSelected()}
            mixed={table.getIsSomePageRowsSelected()}
            onChange={table.toggleAllPageRowsSelected}
          />
        ),
        cell: ({ row, table }) =>
          row.getCanSelect() ? (
            <SelectionBox
              label={t('انتخاب ردیف', 'Select row') + ' ' + row.id}
              checked={row.getIsSelected()}
              mixed={row.getIsSomeSelected()}
              onChange={(checked, extend) =>
                toggleRow(table, row.id, checked, extend)
              }
            />
          ) : null,
        enableSorting: false,
        enableHiding: false,
        enableGrouping: false,
        enableResizing: false,
        enableColumnFilter: false,
        enableGlobalFilter: false,
        size: 44,
        minSize: 44,
        maxSize: 44,
      },
      ...columns.map((c) => ({
        ...c,
        filterFn: (row: Row<T>, id: string, value: FilterValue) =>
          matchesFilter(row.getValue(id), value),
      })),
      {
        id: advancedId,
        accessorFn: () => null,
        enableSorting: false,
        enableGrouping: false,
        enableHiding: false,
        enableGlobalFilter: false,
        filterFn: (row: Row<T>, _id: string, group: FilterGroup) =>
          validateAdvancedFilter(group, advancedFields) &&
          evaluateAdvancedFilter(group, advancedFields, (id) =>
            row.getValue(id),
          ),
      },
      ...(hasActions
        ? [
            {
              id: '__actions',
              header: t('عملیات', 'Actions'),
              enableSorting: false,
              enableHiding: false,
              enableGrouping: false,
              enableResizing: false,
              enableColumnFilter: false,
              enableGlobalFilter: false,
              enablePinning: false,
              size: 100,
              minSize: 100,
              maxSize: 100,
            },
          ]
        : []),
    ],
    [columns, advancedFields, fa, hasActions],
  );
  const table = useReactTable<T>({
    data,
    columns: defs,
    getRowId,
    getSubRows,
    getRowCanExpand: (row) =>
      row.getIsGrouped()
        ? !!row.subRows.length
        : (hasTreeChildren?.(row.original) ?? !!row.subRows.length),
    filterFromLeafRows: !!getSubRows,
    state: {
      globalFilter: query.search,
      sorting: query.sorting,
      columnFilters: effectiveFilters,
      pagination: query.pagination,
      columnVisibility: { ...visibility, [advancedId]: false },
      columnOrder: order,
      columnPinning: {
        left: (pinning.left ?? []).filter((id) => id !== '__actions'),
        right: [
          ...(pinning.right ?? []).filter((id) => id !== '__actions'),
          ...(hasActions ? ['__actions'] : []),
        ],
      },
      columnSizing: sizing,
      grouping,
      rowSelection: selectedState,
      expanded,
    },
    onGlobalFilterChange: (v) => update('search', v),
    onSortingChange: (v) => update('sorting', v),
    onColumnFiltersChange: (v) =>
      update(
        'filters',
        resolve(v, effectiveFilters).filter((f) => f.id !== advancedId),
      ),
    onPaginationChange: (v) => update('pagination', v),
    onColumnVisibilityChange: (updater) =>
      setVisibility((old) => {
        const next = resolve(updater, old);
        const { [advancedId]: _hidden, ...rest } = next;
        return rest;
      }),
    onColumnOrderChange: setOrder,
    onColumnPinningChange: (updater) =>
      setPinning((old) => {
        const next = resolve(updater, old);
        return {
          left: (next.left ?? []).filter((id) => id !== '__actions'),
          right: (next.right ?? []).filter((id) => id !== '__actions'),
        };
      }),
    onColumnSizingChange: setSizing,
    onGroupingChange: setGrouping,
    onRowSelectionChange: changeSelection,
    onExpandedChange: setExpanded,
    enableRowSelection: (row) => !row.getIsGrouped(),
    enableSubRowSelection: false,
    columnResizeMode: 'onChange',
    columnResizeDirection: rtl ? 'rtl' : 'ltr',
    manualFiltering: !!remote,
    manualSorting: !!remote,
    manualPagination: !!remote,
    manualGrouping: !!remote,
    paginateExpandedRows: !getSubRows,
    rowCount: remote?.rowCount,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getSortedRowModel: getSortedRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getColumnCanGlobalFilter: (column) =>
      column.id !== '__selection' &&
      column.id !== '__actions' &&
      column.columnDef.enableGlobalFilter !== false,
    globalFilterFn: (row, id, value) =>
      String(row.getValue(id) ?? '')
        .toLocaleLowerCase()
        .includes(String(value).toLocaleLowerCase()),
    defaultColumn: { size: 180, minSize: 70, maxSize: 900 },
    autoResetPageIndex: false,
  });
  useEffect(() => {
    if (remote) return;
    const current = table.getCoreRowModel().rowsById;
    setSelection((old) => {
      const next = Object.fromEntries(
        Object.entries(old).filter(([id]) => Object.hasOwn(current, id)),
      );
      return Object.keys(next).length === Object.keys(old).length ? old : next;
    });
  }, [data, remote, table]);
  const pageRows = table.getRowModel().rows;
  const {
    top: topRows,
    center: rows,
    bottom: bottomRows,
  } = partitionRows(
    pageRows,
    (row) => row.id,
    pinEnabled ? pins : { top: [], bottom: [] },
  );
  const displayRows = [...topRows, ...rows, ...bottomRows];
  const headerRef = useRef<HTMLTableSectionElement>(null),
    pinnedTopRef = useRef<HTMLTableSectionElement>(null);
  const [heights, setHeights] = useState({ header: 0, top: 0 });
  useEffect(() => {
    const update = () => {
      const header = headerRef.current?.getBoundingClientRect().height ?? 0,
        top = pinnedTopRef.current?.getBoundingClientRect().height ?? 0;
      setHeights((old) =>
        old.header === header && old.top === top ? old : { header, top },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    if (headerRef.current) observer.observe(headerRef.current);
    if (pinnedTopRef.current) observer.observe(pinnedTopRef.current);
    return () => observer.disconnect();
  }, [view, !!pageRows.length, !!topRows.length, remote?.loading]);
  const visible = table.getVisibleLeafColumns();
  const scrollRef = useRef<HTMLDivElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const useVirtual = virtual && view !== 'cards';
  const virtualizer = useVirtualizer({
    count: useVirtual ? rows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => (view === 'compact' ? 38 : 52),
    overscan: 8,
    scrollMargin: heights.header + heights.top,
    getItemKey: (index) => rows[index]?.id ?? index,
  });
  const virtualItems = useVirtual ? virtualizer.getVirtualItems() : [];
  const selected = table
    .getSelectedRowModel()
    .flatRows.filter((r) => !r.getIsGrouped())
    .map((r) => r.original);
  const orderedIds = [
    ...new Set([...order, ...columns.map((c) => c.id)]),
  ].filter((id) => columns.some((c) => c.id === id));
  const managedColumns = orderedIds.flatMap((id) => {
    const column = table.getColumn(id);
    return column ? [column] : [];
  });
  const label = (id: string) =>
    columns.find((c) => c.id === id)?.meta?.label ?? id;
  const batchData =
    batchIds?.flatMap((id) => {
      const row = table.getCoreRowModel().rowsById[id];
      return row ? [row.original] : [];
    }) ?? [];
  const batchColumns: GridColumn<T>[] = visible.flatMap((column) => {
    const meta = columns.find((c) => c.id === column.id)?.meta,
      read = column.accessorFn;
    if (!read) return [];
    return [
      {
        id: column.id,
        label: label(column.id),
        editor: meta?.editor,
        options: meta?.options,
        read: (row: T) =>
          String(
            read(
              row,
              table.getCoreRowModel().rowsById[getRowId(row)]?.index ?? 0,
            ) ?? '',
          ),
        write:
          batchEdit && editableColumns.includes(column.id)
            ? (row: T, value: string) => batchEdit.write(row, column.id, value)
            : undefined,
      },
    ];
  });
  const batchAvailable =
    !!batchEdit &&
    !getSubRows &&
    !grouping.length &&
    displayRows.length > 0 &&
    batchColumns.some((c) => c.write);

  const filterFields: FilterField[] = columns
    .filter((c) => table.getColumn(c.id)?.getCanFilter())
    .map((c) => {
      const column = table.getColumn(c.id)!;
      const kind = c.meta?.filter ?? 'text';
      if (kind !== 'set')
        return { id: c.id, label: label(c.id), kind, options: c.meta?.options };
      if (remote) {
        const items = remote.facets?.[c.id];
        if (!items)
          return {
            id: c.id,
            label: label(c.id),
            kind,
            options: c.meta?.options,
          };
        const map = new Map(items.map((o) => [o.value, o]));
        const choices = new Map(
          (c.meta?.options ?? []).map((o) => [o.value, o.label]),
        );
        for (const item of items)
          if (!choices.has(item.value))
            choices.set(item.value, item.label ?? item.value);
        return {
          id: c.id,
          label: label(c.id),
          kind,
          options: [...choices].map(([value, label]) => ({
            value,
            label,
            count: map.get(value)?.count ?? 0,
          })),
        };
      }
      const counts = new Map<string, number>();
      for (const [value, n] of column.getFacetedUniqueValues()) {
        if (value != null) {
          const k = String(value);
          counts.set(k, (counts.get(k) ?? 0) + n);
        }
      }
      const options = (
        c.meta?.options ??
        [...counts.keys()].map((value) => ({ value, label: value }))
      ).map((o) => ({ ...o, count: counts.get(o.value) ?? 0 }));
      return { id: c.id, label: label(c.id), kind, options };
    });
  const count = remote?.rowCount ?? table.getFilteredRowModel().flatRows.length;
  useEffect(() => {
    if (
      !remote &&
      query.pagination.pageIndex > 0 &&
      query.pagination.pageIndex >= table.getPageCount()
    )
      update('pagination', {
        ...query.pagination,
        pageIndex: Math.max(0, table.getPageCount() - 1),
      });
  }, [count, query.pagination.pageIndex, query.pagination.pageSize, remote]);
  const pinStyle = (c: Column<T, unknown>): CSSProperties => {
    const pin = c.getIsPinned();
    return {
      width: c.getSize(),
      minWidth: c.getSize(),
      ...(pin
        ? {
            position: 'sticky',
            ...(pin === 'left'
              ? rtl
                ? { right: c.getStart('left') }
                : { left: c.getStart('left') }
              : rtl
                ? { left: c.getAfter('right') }
                : { right: c.getAfter('right') }),
            zIndex: 2,
            background: 'var(--surface)',
          }
        : {}),
    };
  };
  const exportRows = () => {
    const chosen = selected.length
      ? table.getSelectedRowModel().flatRows
      : remote
        ? table.getCoreRowModel().flatRows
        : table.getPreGroupedRowModel().flatRows;
    return chosen.filter((r) => !r.getIsGrouped());
  };
  const exportable = orderedIds.flatMap((id) => {
    const column = table.getColumn(id);
    return column?.accessorFn &&
      columns.find((c) => c.id === id)?.meta?.exportable !== false
      ? [column]
      : [];
  });
  const exportColumnIds = exportable.map((c) => c.id);
  const exportColumns = (ids: string[]) =>
    validateExportColumns(ids, exportColumnIds).map((id) =>
      exportable.find((c) => c.id === id)!,
    );
  const exportController = useRef<AbortController | null>(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  useEffect(() => () => exportController.current?.abort(), []);
  async function exportData(kind: ExportKind, ids: string[], all = false) {
    if (exportController.current) return;
    setMessage('');
    setBusy(true);
    const controller = new AbortController();
    exportController.current = controller;
    try {
      const cols = exportColumns(ids);
      let values: unknown[][];
      if (all) {
        if (!remote?.exportRows)
          throw new Error(
            t('خروجی سراسری در دسترس نیست', 'All-results export unavailable'),
          );
        setExportProgress(t('دریافت داده‌ها…', 'Loading records…'));
        const records = await remote.exportRows(query, {
          signal: controller.signal,
          excludedIds: activeAll?.excludedIds ?? [],
          onProgress: (loaded, total) =>
            setExportProgress(
              `${format(loaded)}${total === undefined ? '' : ` / ${format(total)}`}`,
            ),
        });
        controller.signal.throwIfAborted();
        values = records.map((record, index) =>
          cols.map((c) => c.accessorFn?.(record, index)),
        );
      } else
        values = exportRows().map((r) => cols.map((c) => r.getValue(c.id)));
      const headers = cols.map((c) => label(c.id));
      if (kind === 'print') setPrintSnapshot({ headers, rows: values });
      else if (kind === 'csv')
        download(
          'data.csv',
          encodeCSV(headers, values),
          'text/csv;charset=utf-8',
        );
      else if (kind === 'json')
        download(
          'data.json',
          JSON.stringify(
            values.map((v) =>
              Object.fromEntries(cols.map((c, i) => [c.id, v[i]])),
            ),
            null,
            2,
          ),
          'application/json',
        );
      else if (kind === 'xlsx' && xlsxExporter) {
        const buffer = await xlsxExporter(headers, values);
        controller.signal.throwIfAborted();
        download(
          'data.xlsx',
          buffer,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
      } else {
        throw new Error('Unsupported export format');
      }
    } catch (e) {
      if (!controller.signal.aborted) setMessage(String(e));
    } finally {
      exportController.current = null;
      setExportProgress(null);
      setBusy(false);
    }
  }
  async function streamExport(kind: 'csv' | 'json', ids: string[]) {
    if (exportController.current || !remote?.streamRows) return;
    const controller = new AbortController();
    exportController.current = controller;
    setMessage('');
    setBusy(true);
    let sink: WritableStream<Uint8Array> | undefined;
    try {
      sink = await openExportSink(kind);
      controller.signal.throwIfAborted();
      setExportProgress(t('دریافت داده‌ها…', 'Loading records…'));
      const cols = exportColumns(ids);
      const rows = remote.streamRows(query, {
        signal: controller.signal,
        excludedIds: activeAll?.excludedIds ?? [],
        onProgress: (loaded, total) =>
          setExportProgress(
            `${format(loaded)}${total === undefined ? '' : ` / ${format(total)}`}`,
          ),
      });
      const count = await writeTabularStream(
        rows,
        cols.map((c) => ({
          id: c.id,
          label: label(c.id),
          read: (record: T, index: number) => c.accessorFn?.(record, index),
        })),
        kind,
        sink,
        controller.signal,
      );
      setMessage(`${t('ردیف‌های صادرشده', 'Exported rows')}: ${format(count)}`);
    } catch (error) {
      if (sink && !sink.locked) await sink.abort(error).catch(() => {});
      if (
        !controller.signal.aborted &&
        !(error instanceof DOMException && error.name === 'AbortError')
      )
        setMessage(String(error));
    } finally {
      exportController.current = null;
      setExportProgress(null);
      setBusy(false);
    }
  }
  function runExport(request: ExportRequest) {
    const { kind, scope, columns: ids } = request;
    exportColumns(ids);
    if (kind === 'xlsx' && !xlsxExporter)
      throw new Error('Unsupported export format');
    if (scope === 'stream' && kind !== 'csv' && kind !== 'json')
      throw new Error('Unsupported streaming format');
    setExportOpen(false);
    if (scope === 'stream' && (kind === 'csv' || kind === 'json'))
      void streamExport(kind, ids);
    else void exportData(kind, ids, scope === 'server' || !!activeAll);
  }
  function loadImport(file: File) {
    setImportName(file.name);
    setImportFile(file);
    setMessage('');
  }
  function acceptImport(parsed: string[][]) {
    setImportFile(null);
    setImportRows(parsed);
    setMapping(
      autoImportMapping(
        parsed[0] ?? [],
        columns.map((c) => ({ id: c.id, label: label(c.id) })),
      ),
    );
    setMessage('');
  }
  async function commitImport(
    mapped: Record<string, string>[],
    mode: MergeMode,
  ) {
    if (!importRows || !onImport || importLock.current) return;
    importLock.current = true;
    setBusy(true);
    let outcome: 'committed' | 'failed' = 'failed',
      attempted = false,
      result = '';
    try {
      if (!Object.keys(mapping).length)
        throw new Error(t('ستون‌ها را تطبیق دهید', 'Map at least one column'));
      attempted = true;
      await onImport(mapped, mode);
      outcome = 'committed';
      setImportRows(null);
      result = t('ورود داده موفق بود', 'Import complete');
    } catch (e) {
      result = String(e);
    } finally {
      if (persistenceKey && attempted) {
        try {
          const key = `${persistenceKey}.import-history`;
          const entries = appendImportHistory(
            JSON.parse(localStorage.getItem(key) ?? '[]'),
            {
              id: crypto.randomUUID(),
              at: new Date().toISOString(),
              filename: importName || 'data',
              mode,
              submitted: mapped.length,
              status: outcome,
            },
          );
          localStorage.setItem(key, JSON.stringify(entries));
        } catch (e) {
          result += ` · ${t('ذخیره تاریخچه ناموفق بود', 'History could not be saved')}: ${String(e)}`;
        }
      }
      setMessage(result);
      importLock.current = false;
      setBusy(false);
    }
  }
  function moveColumn(id: string, delta: number) {
    const current = [...orderedIds];
    const i = current.indexOf(id);
    if (i < 0 || i + delta < 0 || i + delta >= current.length) return;
    [current[i], current[i + delta]] = [current[i + delta]!, current[i]!];
    setOrder(['__selection', ...current]);
  }
  function reorderColumn(source: string, target: string) {
    setOrder(['__selection', ...moveBefore(orderedIds, source, target)]);
  }
  const getActionRow = (id: string) =>
    table.getCoreRowModel().rowsById[id]?.original;
  const unavailable = () =>
    new Error(
      t(
        'رکورد یا عملیات دیگر در دسترس نیست.',
        'This record or action is no longer available.',
      ),
    );
  async function executeAction(
    run: () => void | Promise<void>,
    success?: string,
    confirmed = false,
  ) {
    if (actionLock.current) return;
    actionLock.current = true;
    setActionBusy(true);
    setActionError('');
    setMessage('');
    try {
      await run();
      setPendingAction(null);
      if (success) setMessage(success);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      if (confirmed) setActionError(text);
      else setMessage(text);
    } finally {
      actionLock.current = false;
      setActionBusy(false);
    }
  }
  function availableActions(record: T): readonly RowAction<T>[] {
    const user = rowActions?.(record) ?? [];
    if (!pinEnabled) return user;
    const id = getRowId(record),
      side = pins.top.includes(id)
        ? 'top'
        : pins.bottom.includes(id)
          ? 'bottom'
          : undefined;
    const pinActions: RowAction<T>[] = [
      ...(['top', 'bottom'] as const)
        .filter((next) => next !== side)
        .map((next) => ({
          id: `__pin_${next}`,
          label:
            next === 'top'
              ? t('ثابت در بالا', 'Pin to top')
              : t('ثابت در پایین', 'Pin to bottom'),
          icon: <Pin size={16} />,
          onRun: () => {
            setPins((old) => pinRecord(old, id, next));
          },
        })),
      ...(side
        ? [
            {
              id: '__unpin',
              label: t('حذف ثابت‌سازی', 'Unpin'),
              icon: <PinOff size={16} />,
              onRun: () => {
                setPins((old) => pinRecord(old, id));
              },
            },
          ]
        : []),
    ];
    return [...user, ...pinActions];
  }
  function chooseAction(rowId: string, actionId: string) {
    if (!hasActions || actionLock.current || pendingAction || busy) return;
    const resolved = resolveRowAction(
      rowId,
      actionId,
      getActionRow,
      availableActions,
    );
    if (!resolved) {
      setMessage(unavailable().message);
      return;
    }
    const { action, row } = resolved;
    const confirmation =
      action.confirmation ??
      (action.destructive
        ? {
            title: action.label,
            description: t(
              'این عملیات ممکن است قابل بازگشت نباشد. ادامه می‌دهید؟',
              'This operation may not be reversible. Continue?',
            ),
          }
        : undefined);
    if (confirmation) {
      setActionError('');
      setPendingAction({
        rowId,
        actionId,
        confirmation,
        destructive: action.destructive,
      });
    } else void executeAction(() => action.onRun(row), action.successMessage);
  }
  function renderActions(row: Row<T>) {
    if (!hasActions || row.getIsGrouped()) return null;
    return (
      <RowActions
        actions={availableActions(row.original)}
        rowLabel={getRowLabel?.(row.original) ?? row.id}
        locale={locale}
        dir={dir}
        busy={busy || actionBusy || !!pendingAction}
        onAction={(id) => chooseAction(row.id, id)}
      />
    );
  }
  const configuredBulk: readonly BulkAction<T>[] = [
    ...(onBulkAction
      ? [
          {
            id: '__legacy',
            label: bulkLabel ?? t('عملیات گروهی', 'Bulk action'),
            destructive: !!bulkConfirmation,
            confirmation: bulkConfirmation,
            onRun: (target: BulkTarget<T>) => {
              if (target.kind !== 'rows') throw unavailable();
              return onBulkAction(target.rows);
            },
          },
        ]
      : []),
    ...bulkActions,
  ];
  const supportsQuery =
    !!remote && configuredBulk.some((action) => action.supportsQuerySelection);
  const bulkTarget: BulkTarget<T> = activeAll
    ? { kind: 'query', query: scope, excludedIds: activeAll.excludedIds }
    : { kind: 'rows', rows: selected };
  const selectedCount = activeAll
    ? Math.max(0, (remote?.rowCount ?? 0) - activeAll.excludedIds.length)
    : selected.length;
  function availableBulk(action: BulkAction<T>, target: BulkTarget<T>) {
    return (
      (target.kind === 'rows'
        ? target.rows.length > 0
        : !!remote && !!action.supportsQuerySelection) &&
      !action.disabled?.(target)
    );
  }
  function chooseBulk(id: string) {
    if (busy || actionLock.current || pendingAction) return;
    const action = configuredBulk.find((a) => a.id === id);
    if (!action || !availableBulk(action, bulkTarget)) return;
    const target =
      bulkTarget.kind === 'rows'
        ? { kind: 'rows' as const, ids: bulkTarget.rows.map(getRowId) }
        : {
            kind: 'query' as const,
            query: structuredClone(scope),
            scope: scopeKey,
            excludedIds: [...bulkTarget.excludedIds],
          };
    const confirmation =
      action.confirmation ??
      (action.destructive
        ? {
            title: action.label,
            description: t(
              'این عملیات روی تمام رکوردهای انتخابی اجرا می‌شود. ادامه می‌دهید؟',
              'This operation affects all selected records. Continue?',
            ),
          }
        : undefined);
    if (confirmation) {
      setActionError('');
      setPendingAction({
        bulkTarget: target,
        bulkActionId: id,
        confirmation,
        destructive: action.destructive,
      });
    } else
      void executeAction(async () => {
        await action.onRun(bulkTarget);
        clearSelection();
      }, action.successMessage);
  }
  function confirmAction() {
    if (!pendingAction || actionLock.current) return;
    if ('bulkTarget' in pendingAction) {
      const action = configuredBulk.find(
          (a) => a.id === pendingAction.bulkActionId,
        ),
        snapshot = pendingAction.bulkTarget;
      if (!action) {
        setActionError(unavailable().message);
        return;
      }
      let target: BulkTarget<T>;
      if (snapshot.kind === 'rows') {
        const current = snapshot.ids.map(getActionRow);
        if (current.some((row) => row === undefined)) {
          setActionError(unavailable().message);
          return;
        }
        target = { kind: 'rows', rows: current as T[] };
      } else {
        if (
          !activeAll ||
          snapshot.scope !== scopeKey ||
          JSON.stringify(snapshot.excludedIds) !==
            JSON.stringify(activeAll.excludedIds)
        ) {
          setActionError(unavailable().message);
          return;
        }
        target = {
          kind: 'query',
          query: snapshot.query,
          excludedIds: snapshot.excludedIds,
        };
      }
      if (!availableBulk(action, target)) {
        setActionError(unavailable().message);
        return;
      }
      void executeAction(
        async () => {
          await action.onRun(target);
          clearSelection();
        },
        action.successMessage,
        true,
      );
      return;
    }
    const { rowId, actionId } = pendingAction;
    const resolved =
      hasActions &&
      resolveRowAction(rowId, actionId, getActionRow, availableActions);
    if (!resolved) {
      setActionError(unavailable().message);
      return;
    }
    void executeAction(
      () => resolved.action.onRun(resolved.row),
      resolved.action.successMessage,
      true,
    );
  }
  function renderCell(
    row: Row<T>,
    cell: ReturnType<Row<T>['getVisibleCells']>[number],
  ) {
    if (cell.column.id === '__actions') return renderActions(row);
    const context = cell.getContext();
    if (cell.getIsPlaceholder()) return null;
    if (cell.getIsGrouped())
      return (
        <ActionButton
          type="button"
          className="tpl-group"
          onClick={row.getToggleExpandedHandler()}
          aria-expanded={row.getIsExpanded()}
        >
          {row.getIsExpanded() ? (
            <ChevronUp size={15} />
          ) : (
            <ChevronDown size={15} />
          )}{' '}
          {flexRender(cell.column.columnDef.cell, context)} (
          {row.subRows.length})
        </ActionButton>
      );
    if (cell.getIsAggregated())
      return cell.column.columnDef.aggregatedCell
        ? flexRender(cell.column.columnDef.aggregatedCell, context)
        : cell.column.columnDef.aggregationFn
          ? String(cell.getValue() ?? '—')
          : null;
    return onEdit && editableColumns.includes(cell.column.id) ? (
      <EditableCell
        row={row.original}
        columnId={cell.column.id}
        value={cell.getValue()}
        onEdit={onEdit}
        t={t}
        editor={columns.find((c) => c.id === cell.column.id)?.meta}
        locale={locale}
        dir={dir}
        display={flexRender(cell.column.columnDef.cell, context)}
      />
    ) : (
      flexRender(cell.column.columnDef.cell, context)
    );
  }
  function treeToggle(row: Row<T>) {
    const status = treeStatus?.(row.original);
    if (!row.getIsExpanded()) {
      onTreeExpand?.(row.original);
      row.toggleExpanded();
    } else if (status?.error && !status.loaded) {
      onTreeExpand?.(row.original);
    } else row.toggleExpanded();
  }
  function renderTreeControls(row: Row<T>) {
    const status = treeStatus?.(row.original),
      expanded = row.getIsExpanded();
    if (row.getIsGrouped() || (!row.getCanExpand() && !status?.loaded))
      return null;
    const moreLabel = t('بارگذاری فرزندان بیشتر', 'Load more children'),
      refreshLabel = t('بارگذاری مجدد شاخه', 'Refresh branch');
    return (
      <span
        className="tpl-tree-controls"
        style={{ marginInlineStart: row.depth * 12 }}
      >
        {row.getCanExpand() && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('زیرردیف‌ها', 'Child rows')}
            aria-expanded={expanded}
            title={status?.error && !status.loaded ? status.error : undefined}
            disabled={status?.loading}
            onClick={() => treeToggle(row)}
          >
            {status?.loading && !status.loaded ? (
              '…'
            ) : status?.error && !status.loaded ? (
              '!'
            ) : expanded ? (
              <ChevronUp size={15} />
            ) : (
              <ChevronDown size={15} />
            )}
          </Button>
        )}
        {expanded && status?.hasMore && onTreeLoadMore && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={moreLabel}
            title={moreLabel}
            disabled={status.loading}
            onClick={() => onTreeLoadMore(row.original)}
          >
            {status.loading ? '…' : t('بیشتر', 'More')}
          </Button>
        )}
        {status?.loaded && onTreeRefresh && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            title={refreshLabel}
            aria-label={refreshLabel}
            disabled={status.loading}
            onClick={() => onTreeRefresh(row.original)}
          >
            <RefreshCw size={14} />
          </Button>
        )}
        {status?.error && (
          <small role="alert" className="tpl-tree-error">
            {status.error}
          </small>
        )}
      </span>
    );
  }
  function renderRow(row: Row<T>, index?: number) {
    const firstData = row
      .getVisibleCells()
      .find(
        (c) => c.column.id !== '__selection' && c.column.id !== '__actions',
      );
    return (
      <tr
        key={row.id}
        data-index={index}
        ref={index === undefined ? undefined : virtualizer.measureElement}
        data-selected={row.getIsSelected()}
      >
        {row.getVisibleCells().map((cell) => (
          <td
            key={cell.id}
            data-action-column={cell.column.id === '__actions' || undefined}
            style={pinStyle(cell.column)}
          >
            {cell.id === firstData?.id && renderTreeControls(row)}
            {renderCell(row, cell)}
          </td>
        ))}
      </tr>
    );
  }
  function renderRecord(row: Row<T>) {
    const cells = row
      .getAllCells()
      .filter(
        (cell) =>
          cell.column.id !== '__selection' &&
          cell.column.id !== '__actions' &&
          cell.column.getIsVisible() &&
          !cell.getIsPlaceholder(),
      );
    const role = (id: string) =>
      columns.find((c) => c.id === id)?.meta?.cardRole;
    const grouped = row.getIsGrouped();
    const titleCell = grouped
      ? cells.find((cell) => cell.getIsGrouped())
      : (cells.find((cell) => role(cell.column.id) === 'title') ??
        cells.find((cell) => role(cell.column.id) !== 'wide') ??
        cells[0]);
    const custom = !grouped && !!renderCard;
    const hiddenGroupId =
      grouped && !titleCell ? row.groupingColumnId : undefined;
    const details = cells.filter((cell) => cell !== titleCell);
    return (
      <article
        className="tpl-record tpl-record-layout"
        key={row.id}
        data-selected={row.getIsSelected()}
        data-grouped={grouped}
        data-custom={custom}
      >
        <header className="tpl-record-header">
          {!custom && titleCell && (
            <div className="tpl-record-title">
              <small>{label(titleCell.column.id)}</small>
              <div>{renderCell(row, titleCell)}</div>
            </div>
          )}
          {hiddenGroupId && (
            <div className="tpl-record-title">
              <small>{label(hiddenGroupId)}</small>
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  aria-expanded={row.getIsExpanded()}
                  onClick={row.getToggleExpandedHandler()}
                >
                  {row.getIsExpanded() ? (
                    <ChevronUp size={16} />
                  ) : (
                    <ChevronDown size={16} />
                  )}{' '}
                  {String(row.getValue(hiddenGroupId) ?? '—')} (
                  {format(row.subRows.length)})
                </Button>
              </div>
            </div>
          )}
          <div className="tpl-record-actions">
            {renderTreeControls(row)}
            {renderActions(row)}
            {row.getCanSelect() && (
              <SelectionBox
                label={`${t('انتخاب ردیف', 'Select row')} ${row.id}`}
                checked={row.getIsSelected()}
                mixed={row.getIsSomeSelected()}
                onChange={(checked, extend) =>
                  toggleRow(table, row.id, checked, extend)
                }
              />
            )}
          </div>
        </header>
        {custom ? (
          <div className="tpl-record-custom">{renderCard?.(row.original)}</div>
        ) : (
          details.length > 0 && (
            <dl className="tpl-record-fields">
              {details.map((cell) => (
                <div
                  key={cell.id}
                  className="tpl-record-field"
                  data-wide={role(cell.column.id) === 'wide'}
                >
                  <dt>{label(cell.column.id)}</dt>
                  <dd>{renderCell(row, cell)}</dd>
                </div>
              ))}
            </dl>
          )
        )}
      </article>
    );
  }
  return (
    <section className="tpl-table" dir={dir} data-view={view}>
      <Dialog
        open={batchIds !== null}
        onOpenChange={(open) => {
          if (!open) setBatchIds(null);
        }}
      >
        <DialogContent
          className="tpl-select-dialog tpl-batch-grid-dialog"
          dir={dir}
        >
          <DialogTitle>
            {t('ویرایش گروهی صفحه', 'Edit page in bulk')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'ردیف‌های همین صفحه در زمان باز شدن ویرایشگر. تغییرات فقط با اعمال ذخیره می‌شوند.',
              'Rows from this page when the editor was opened. Changes are committed with Apply.',
            )}
          </DialogDescription>
          {batchIds && batchData.length === batchIds.length && batchEdit ? (
            <DataGrid
              data={batchData}
              columns={batchColumns}
              getRowId={getRowId}
              locale={locale}
              validate={batchEdit.validate}
              onCommit={(after, before) => batchEdit.onCommit(before, after)}
            />
          ) : (
            <p role="alert">
              {t(
                'مجموعه ردیف‌ها تغییر کرده است؛ ویرایشگر را دوباره باز کنید.',
                'Rows changed; reopen the editor.',
              )}
            </p>
          )}
        </DialogContent>
      </Dialog>

      <ActionConfirmDialog
        confirmation={pendingAction?.confirmation ?? null}
        destructive={pendingAction?.destructive}
        busy={actionBusy}
        error={actionError}
        locale={locale}
        dir={dir}
        onCancel={() => {
          setPendingAction(null);
          setActionError('');
        }}
        onConfirm={confirmAction}
      />
      <div className="tpl-table-toolbar">
        <div className="tpl-search">
          <Search size={17} />
          <Input
            aria-label={t('جستجوی جدول', 'Search table')}
            placeholder={t('جست‌وجو در داده‌ها…', 'Search records…')}
            value={query.search}
            onChange={(e) => update('search', e.target.value)}
          />
        </div>
        <TableFilters
          fields={filterFields}
          filters={query.filters}
          locale={locale}
          dir={dir}
          advanced={query.advanced}
          advancedFields={
            !remote || remote.supportsAdvancedFilters
              ? advancedFields
              : undefined
          }
          persistenceKey={
            persistenceKey ? `${persistenceKey}.filters` : undefined
          }
          onApply={(filters, advanced) =>
            change({
              ...query,
              filters,
              advanced,
              pagination: { ...query.pagination, pageIndex: 0 },
            })
          }
        />
        {batchEdit && (
          <Button
            type="button"
            variant="outline"
            disabled={!batchAvailable}
            onClick={() => setBatchIds(displayRows.map((row) => row.id))}
          >
            {t('ویرایش گروهی', 'Batch edit')}
          </Button>
        )}
        <ColumnSettings
          columns={managedColumns}
          label={label}
          locale={locale}
          dir={dir}
          allowGrouping={!remote}
          onMove={moveColumn}
          onReorder={reorderColumn}
          onReset={() => {
            setVisibility({});
            setOrder([]);
            setPinning({});
            setSizing({});
            setGrouping([]);
          }}
        />
        {persistenceKey && (
          <SavedViews
            storageKey={`${persistenceKey}.views`}
            ids={columns.map((c) => c.id)}
            schema={{
              filters: filterFields,
              advancedFields:
                !remote || remote.supportsAdvancedFilters
                  ? advancedFields
                  : undefined,
              sortableIds: columns
                .filter((c) => table.getColumn(c.id)?.getCanSort())
                .map((c) => c.id),
            }}
            current={{
              visibility,
              order,
              pinning: { left: pinning.left ?? [], right: pinning.right ?? [] },
              sizing,
              grouping,
              view,
              query: {
                search: query.search,
                filters: query.filters,
                advanced: query.advanced,
                sorting: query.sorting,
                pageSize: query.pagination.pageSize,
              },
            }}
            onApply={(saved) => {
              setVisibility(saved.visibility);
              setOrder(['__selection', ...saved.order]);
              setPinning(saved.pinning);
              setSizing(saved.sizing);
              setGrouping(remote ? [] : saved.grouping);
              setView(saved.view);
              if (saved.query) {
                const { pageSize, ...rest } = saved.query;
                change({ ...rest, pagination: { pageIndex: 0, pageSize } });
              }
            }}
            locale={locale}
            dir={dir}
          />
        )}
        <div className="tpl-segment" aria-label={t('نوع نمایش', 'View')}>
          <ActionButton
            type="button"
            aria-pressed={view === 'table'}
            onClick={() => setView('table')}
            title={t('جدول', 'Table')}
          >
            <List size={17} />
          </ActionButton>
          <ActionButton
            type="button"
            aria-pressed={view === 'compact'}
            onClick={() => setView('compact')}
            title={t('فشرده', 'Compact')}
          >
            ≡
          </ActionButton>
          <ActionButton
            type="button"
            aria-pressed={view === 'cards'}
            onClick={() => setView('cards')}
            title={t('کارت', 'Cards')}
          >
            <LayoutGrid size={17} />
          </ActionButton>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy || !exportable.length}
          onClick={() => setExportOpen(true)}
        >
          <Download size={16} />
          {t('خروجی', 'Export')}
        </Button>
        {ImportSourceDialog && onImport && (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => importInput.current?.click()}
              disabled={busy}
            >
              <Upload size={16} />
              {t('ورود داده', 'Import data')}
            </Button>
            <input
              ref={importInput}
              hidden
              type="file"
              accept=".csv,.tsv,.txt,.json,.jsonl,.ndjson,.xml,.xlsx"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void loadImport(file);
                e.target.value = '';
              }}
            />
            {persistenceKey && (
              <ImportHistory
                storageKey={`${persistenceKey}.import-history`}
                locale={locale}
                dir={dir}
              />
            )}
          </>
        )}
      </div>
      {exportProgress !== null && (
        <div className="tpl-row" role="status">
          <span>{exportProgress}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportController.current?.abort()}
          >
            {t('لغو خروجی', 'Cancel export')}
          </Button>
        </div>
      )}
      <ActiveTableFilters
        fields={filterFields}
        filters={query.filters}
        locale={locale}
        onChange={(filters) => update('filters', filters)}
        extra={
          query.advanced?.children.length ? (
            <ActionButton
              type="button"
              className="tpl-active-filter"
              aria-label={t('حذف فیلتر پیشرفته', 'Remove advanced filter')}
              onClick={() => update('advanced', undefined)}
            >
              {t('فیلتر پیشرفته', 'Advanced filter')}
              <X size={14} />
            </ActionButton>
          ) : undefined
        }
        onClearAll={() =>
          change({
            ...query,
            filters: [],
            advanced: undefined,
            pagination: { ...query.pagination, pageIndex: 0 },
          })
        }
      />

      {ImportSourceDialog && importFile && (
        <Suspense
          fallback={<p role="status">{t('در حال بارگذاری…', 'Loading…')}</p>}
        >
          <ImportSourceDialog
            key={`${importFile.name}:${importFile.lastModified}`}
            file={importFile}
            locale={locale}
            dir={dir}
            onClose={() => setImportFile(null)}
            onRead={acceptImport}
          />
        </Suspense>
      )}
      {exportOpen && (
        <ExportDialog
          columns={exportable.map((c) => ({ id: c.id, label: label(c.id) }))}
          initialColumns={visible
            .filter((c) => exportColumnIds.includes(c.id))
            .map((c) => c.id)}
          currentLabel={
            activeAll
              ? t('تمام نتایج انتخاب‌شده', 'All selected results')
              : selected.length
                ? t('ردیف‌های انتخابی', 'Selected rows')
                : remote
                  ? t('صفحه دریافت‌شده', 'Loaded page')
                  : t('نتایج فیلترشده', 'Filtered results')
          }
          currentAvailable={!activeAll || !!remote?.exportRows}
          server={!!remote?.exportRows && !activeAll}
          stream={!!remote?.streamRows && canStreamToFile()}
          streamLabel={
            activeAll
              ? t(
                  'خروجی جریانی نتایج انتخاب‌شده',
                  'Stream selected server results',
                )
              : t('خروجی جریانی تمام نتایج سرور', 'Stream all server results')
          }
          locale={locale}
          dir={dir}
          storageKey={
            persistenceKey ? `${persistenceKey}.export-presets` : undefined
          }
          onClose={() => setExportOpen(false)}
          onExport={runExport}
        />
      )}
      {printSnapshot && (
        <TablePrintPreview
          snapshot={printSnapshot}
          locale={locale}
          dir={dir}
          onClose={() => setPrintSnapshot(null)}
        />
      )}
      {ImportSourceDialog && (
        <ImportDialog
          storageKey={
            persistenceKey ? `${persistenceKey}.import-presets` : undefined
          }
          rows={importRows}
          columns={columns.map((c) => ({ id: c.id, label: label(c.id) }))}
          mapping={mapping}
          onMapping={setMapping}
          onClose={() => {
            setImportRows(null);
            setMessage('');
          }}
          onCommit={(mapped, mode) => void commitImport(mapped, mode)}
          policy={importPolicy}
          busy={busy}
          locale={locale}
          dir={dir}
          validate={validateImport}
          error={message}
        />
      )}
      {message && (
        <div className="tpl-message" role="status">
          {message}
          <ActionButton
            type="button"
            aria-label={t('بستن', 'Dismiss')}
            onClick={() => setMessage('')}
          >
            <X size={16} />
          </ActionButton>
        </div>
      )}
      {(selected.length > 0 || activeAll) && (
        <div className="tpl-selection">
          <strong>
            {activeAll && remote?.rowCount === undefined
              ? t('تمام نتایج', 'All matching results')
              : format(selectedCount)}{' '}
            {t('انتخاب شده', 'selected')}
          </strong>
          {!remote && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setSelection(
                  Object.fromEntries(
                    table
                      .getFilteredRowModel()
                      .flatRows.filter((r) => r.getCanSelect())
                      .map((r) => [r.id, true]),
                  ),
                )
              }
            >
              {t('انتخاب تمام نتایج فیلترشده', 'Select all filtered results')}
            </Button>
          )}
          {supportsQuery && !activeAll && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setQuerySelection({ scope: scopeKey, excludedIds: [] });
                setSelection({});
              }}
            >
              {t(
                'انتخاب تمام نتایج سرور',
                'Select all matching server results',
              )}
            </Button>
          )}
          {activeAll && activeAll.excludedIds.length > 0 && (
            <span>
              {format(activeAll.excludedIds.length)}{' '}
              {t('مستثنا شده', 'excluded')}
            </span>
          )}
          {configuredBulk.length > 0 && (
            <DropdownMenu dir={dir}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || actionBusy || !!pendingAction}
                >
                  {t('عملیات گروهی', 'Bulk actions')}
                  <ChevronDown size={15} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                style={{ direction: dir }}
                className="tpl-dropdown-menu"
              >
                {configuredBulk.map((action) => (
                  <DropdownMenuItem
                    key={action.id}
                    disabled={!availableBulk(action, bulkTarget)}
                    data-danger={!!action.destructive}
                    onSelect={() => chooseBulk(action.id)}
                  >
                    {action.icon}
                    {action.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={clearSelection}
          >
            {t('لغو انتخاب', 'Clear')}
          </Button>
        </div>
      )}

      {remote?.error ? (
        <div className="tpl-empty" role="alert">
          {remote.error}
          {remote.retry && (
            <Button type="button" onClick={remote.retry}>
              {t('تلاش مجدد', 'Retry')}
            </Button>
          )}
        </div>
      ) : remote?.loading ? (
        <div className="tpl-empty" role="status">
          {t('در حال دریافت داده…', 'Loading records…')}
        </div>
      ) : !displayRows.length ? (
        <div className="tpl-empty">
          <Search size={30} />
          <strong>
            {emptyText ?? t('نتیجه‌ای یافت نشد', 'No records found')}
          </strong>
        </div>
      ) : view === 'cards' ? (
        virtual &&
        !grouping.length &&
        !getSubRows &&
        !topRows.length &&
        !bottomRows.length ? (
          <VirtualGrid
            items={displayRows}
            getKey={(row) => row.id}
            renderItem={renderRecord}
            label={t('رکوردها', 'Records')}
          />
        ) : (
          <div className="tpl-card-grid tpl-card-grid-responsive">
            {displayRows.map(renderRecord)}
          </div>
        )
      ) : (
        <div
          className="tpl-table-scroll"
          ref={scrollRef}
          style={
            useVirtual || topRows.length || bottomRows.length
              ? { maxHeight: 520 }
              : undefined
          }
        >
          <table style={{ width: '100%', minWidth: table.getTotalSize() }}>
            <thead ref={headerRef} className="tpl-sticky-head">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => (
                    <th
                      key={header.id}
                      data-action-column={
                        header.column.id === '__actions' || undefined
                      }
                      colSpan={header.colSpan}
                      style={{
                        ...pinStyle(header.column),
                        zIndex: header.column.getIsPinned() ? 5 : 3,
                      }}
                      aria-sort={
                        header.column.getIsSorted() === 'asc'
                          ? 'ascending'
                          : header.column.getIsSorted() === 'desc'
                            ? 'descending'
                            : undefined
                      }
                    >
                      {!header.isPlaceholder &&
                        (header.column.getCanSort() ? (
                          <ActionButton
                            type="button"
                            className="tpl-sort"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                            {header.column.getIsSorted() === 'asc' ? (
                              <ArrowUp size={14} />
                            ) : header.column.getIsSorted() === 'desc' ? (
                              <ArrowDown size={14} />
                            ) : (
                              <ArrowUpDown size={14} />
                            )}
                          </ActionButton>
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        ))}
                      {header.column.getCanResize() && (
                        <div
                          role="separator"
                          aria-orientation="vertical"
                          aria-label={t('عرض ستون', 'Column width')}
                          tabIndex={0}
                          className="tpl-resizer"
                          onMouseDown={header.getResizeHandler()}
                          onTouchStart={header.getResizeHandler()}
                          onKeyDown={(e) => {
                            if (
                              e.key === 'ArrowLeft' ||
                              e.key === 'ArrowRight'
                            ) {
                              e.preventDefault();
                              setSizing((prev) => ({
                                ...prev,
                                [header.column.id]: Math.max(
                                  header.column.columnDef.minSize ?? 70,
                                  Math.min(
                                    header.column.columnDef.maxSize ?? 900,
                                    header.column.getSize() +
                                      ((e.key === 'ArrowRight') !== rtl
                                        ? 10
                                        : -10),
                                  ),
                                ),
                              }));
                            }
                          }}
                        />
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            {topRows.length > 0 && (
              <tbody
                ref={pinnedTopRef}
                className="tpl-pinned-rows"
                data-side="top"
                style={{ top: heights.header }}
              >
                {topRows.map((row) => renderRow(row))}
              </tbody>
            )}
            <tbody>
              {useVirtual ? (
                <>
                  {virtualItems[0] && (
                    <tr aria-hidden>
                      <td
                        colSpan={visible.length}
                        style={{
                          height: Math.max(
                            0,
                            virtualItems[0].start -
                              heights.header -
                              heights.top,
                          ),
                          padding: 0,
                          border: 0,
                        }}
                      />
                    </tr>
                  )}
                  {virtualItems.map(
                    (item) =>
                      rows[item.index] &&
                      renderRow(rows[item.index]!, item.index),
                  )}
                  {virtualItems.length > 0 && (
                    <tr aria-hidden>
                      <td
                        colSpan={visible.length}
                        style={{
                          height: Math.max(
                            0,
                            virtualizer.getTotalSize() -
                              virtualItems[virtualItems.length - 1]!.end +
                              heights.header +
                              heights.top,
                          ),
                          padding: 0,
                          border: 0,
                        }}
                      />
                    </tr>
                  )}
                </>
              ) : (
                rows.map((row) => renderRow(row))
              )}
            </tbody>
            {bottomRows.length > 0 && (
              <tbody className="tpl-pinned-rows" data-side="bottom">
                {bottomRows.map((row) => renderRow(row))}
              </tbody>
            )}
          </table>
        </div>
      )}
      <footer className="tpl-table-footer">
        <span>
          {remote && remote.rowCount === undefined
            ? format(data.length)
            : format(count)}{' '}
          {t('نتیجه', 'results')}
        </span>
        <div className="tpl-row">
          <label>
            {t('ردیف در صفحه', 'Rows per page')}{' '}
            <SelectField
              label={t('ردیف در صفحه', 'Rows per page')}
              dir={dir}
              className="tpl-page-size"
              value={String(query.pagination.pageSize)}
              onChange={(v) => table.setPageSize(Number(v))}
              options={Array.from(
                new Set([...pageSizes, query.pagination.pageSize]),
              )
                .sort((a, b) => a - b)
                .map((n) => ({ value: String(n), label: format(n) }))}
            />
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              remote?.cursor
                ? !remote.cursor.hasPrevious
                : !table.getCanPreviousPage()
            }
            onClick={() =>
              remote?.cursor ? remote.cursor.previous() : table.previousPage()
            }
          >
            {t('قبلی', 'Previous')}
          </Button>
          {!remote?.cursor && (!remote || remote.rowCount !== undefined) ? (
            <PageJump
              page={query.pagination.pageIndex}
              pages={Math.max(1, table.getPageCount())}
              locale={locale}
              onChange={(page) => table.setPageIndex(page)}
            />
          ) : (
            <span>{format(query.pagination.pageIndex + 1)}</span>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              remote?.cursor ? !remote.cursor.hasNext : !table.getCanNextPage()
            }
            onClick={() =>
              remote?.cursor ? remote.cursor.next() : table.nextPage()
            }
          >
            {t('بعدی', 'Next')}
          </Button>
        </div>
      </footer>
    </section>
  );
}
