import { useEffect, useMemo, useRef, useState } from 'react';
import { DataTable, type DataTableProps } from './DataTable';
import { LazyTree, type TreePage } from './tree-source';
type TreeLoader<T> =
  | {
      loadChildren: (row: T, signal: AbortSignal) => Promise<T[]>;
      loadChildPage?: never;
    }
  | {
      loadChildren?: never;
      loadChildPage: (
        row: T,
        cursor: string | null,
        signal: AbortSignal,
      ) => Promise<TreePage<T>>;
    };
export type TreeTableProps<T> = Omit<
  DataTableProps<T>,
  | 'getSubRows'
  | 'hasTreeChildren'
  | 'onTreeExpand'
  | 'treeStatus'
  | 'onTreeLoadMore'
  | 'onTreeRefresh'
> &
  TreeLoader<T> & { hasChildren: (row: T) => boolean };
/** Caller owns the source. Change roots/load function to invalidate cached descendants. */
export function TreeTable<T>({
  data,
  getRowId,
  hasChildren,
  loadChildren,
  loadChildPage,
  ...props
}: TreeTableProps<T>) {
  const source = useMemo(
    () =>
      new LazyTree(
        getRowId,
        (row, signal, cursor) =>
          loadChildPage
            ? loadChildPage(row, cursor, signal)
            : loadChildren!(row, signal),
        data,
      ),
    [data, getRowId, loadChildren, loadChildPage],
  );
  const current = useRef(source);
  current.current = source;
  const [state, setState] = useState<{
    source: typeof source;
    errors: Record<string, string>;
  }>({ source, errors: {} });
  const errors = state.source === source ? state.errors : {};
  const roots = useMemo(() => [...data], [data, state, source]);
  useEffect(() => () => source.dispose(), [source]);
  function changeErrors(
    update: (errors: Record<string, string>) => Record<string, string>,
  ) {
    if (current.current === source)
      setState((old) => ({
        source,
        errors: update(old.source === source ? old.errors : {}),
      }));
  }
  function run(row: T, mode: 'expand' | 'more' | 'refresh') {
    const id = getRowId(row);
    if (source.isLoading(id) && mode !== 'refresh') return;
    const invalidated = mode === 'refresh' ? source.invalidate(id) : [id];
    const request = mode === 'more' ? source.loadMore(row) : source.expand(row);
    changeErrors((old) =>
      Object.fromEntries(
        Object.entries(old).filter(([key]) => !invalidated.includes(key)),
      ),
    );
    void request
      .then(() => changeErrors((old) => ({ ...old })))
      .catch((e) => {
        if (e instanceof Error && e.name === 'AbortError') return;
        changeErrors((old) => ({
          ...old,
          [id]: e instanceof Error ? e.message : String(e),
        }));
      });
  }
  return (
    <DataTable
      {...props}
      data={roots}
      getRowId={getRowId}
      getSubRows={(row) => source.get(getRowId(row))}
      hasTreeChildren={(row) => {
        const id = getRowId(row),
          loaded = source.get(id);
        return loaded
          ? loaded.length > 0 || source.hasMore(id)
          : hasChildren(row);
      }}
      onTreeExpand={(row) => run(row, 'expand')}
      onTreeLoadMore={(row) => run(row, 'more')}
      onTreeRefresh={(row) => run(row, 'refresh')}
      treeStatus={(row) => {
        const id = getRowId(row);
        return {
          loading: source.isLoading(id),
          error: Object.hasOwn(errors, id) ? errors[id] : undefined,
          loaded: source.get(id) !== undefined,
          hasMore: source.hasMore(id),
        };
      }}
    />
  );
}
