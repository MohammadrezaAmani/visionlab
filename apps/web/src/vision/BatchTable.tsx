import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, type TableColumn } from '@/template/data/DataTable';
import type { BatchItem } from './image-batch';
import { detectorSpec } from './model-registry.mjs';
export default function BatchTable({ rows }: { rows: BatchItem[] }) {
  const { t, i18n } = useTranslation();
  const columns = useMemo<TableColumn<BatchItem>[]>(
    () => [
      { id: 'index', accessorKey: 'index', header: '#' },
      {
        id: 'name',
        accessorKey: 'name',
        header: t('image'),
        meta: { label: t('image'), filter: 'text' },
      },
      {
        id: 'count',
        accessorFn: (r) => (r.status === 'complete' ? r.count : null),
        header: t('count'),
        meta: { label: t('count'), filter: 'number' },
      },
      {
        id: 'classes',
        accessorFn: (r) =>
          r.status === 'complete'
            ? r.groups.map((g) => `${g.label}: ${g.count}`).join(', ')
            : '',
        header: t('classes'),
      },
      {
        id: 'model',
        accessorFn: (r) =>
          r.status === 'complete' && r.model ? detectorSpec(r.model).label : '',
        header: t('model'),
      },
      {
        id: 'latency',
        accessorFn: (r) =>
          r.status === 'complete' ? Math.round(r.inferenceMs) : null,
        header: `${t('latency')} (ms)`,
      },
      {
        id: 'status',
        accessorFn: (r) => (r.status === 'complete' ? t('ready') : t('error')),
        header: t('batchStatus'),
        cell: ({ row }) =>
          row.original.status === 'failed' ? (
            <span role="status" title={row.original.error} dir="auto">
              {t('error')}: {row.original.error}
            </span>
          ) : (
            t('ready')
          ),
      },
    ],
    [t],
  );
  return (
    <DataTable
      data={rows}
      columns={columns}
      getRowId={(r) => String(r.index)}
      locale={i18n.language}
      emptyText="—"
    />
  );
}
