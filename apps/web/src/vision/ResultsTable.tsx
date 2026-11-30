import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, type TableColumn } from '@/template/data/DataTable';
import type { Detection } from './model';
type Group = { label: string; count: number };
const groupId = (row: Group) => row.label;
const detectionId = (row: Detection) => row.id;
export default memo(function ResultsTable({
  mode,
  groups,
  detections,
}: {
  mode: 'detection' | 'counter';
  groups: Group[];
  detections: Detection[];
}) {
  const { t, i18n } = useTranslation();
  const countColumns = useMemo<TableColumn<Group>[]>(
    () => [
      {
        id: 'label',
        accessorKey: 'label',
        header: t('category'),
        meta: { label: t('category'), filter: 'text' },
      },
      {
        id: 'count',
        accessorKey: 'count',
        header: t('count'),
        meta: { label: t('count'), filter: 'number' },
      },
    ],
    [t],
  );
  const detectionColumns = useMemo<TableColumn<Detection>[]>(
    () => [
      { id: 'id', accessorKey: 'id', header: '#' },
      {
        id: 'label',
        accessorKey: 'label',
        header: t('category'),
        meta: { label: t('category'), filter: 'text' },
      },
      {
        id: 'score',
        accessorKey: 'score',
        header: t('score'),
        cell: ({ row }) =>
          row.original.origin
            ? t(
                row.original.origin === 'manual'
                  ? 'annotationManual'
                  : 'annotationCorrected',
              )
            : `${(row.original.score * 100).toFixed(1)}%`,
        meta: { label: t('score'), filter: 'number' },
      },
      {
        id: 'box',
        accessorFn: (r) =>
          `${r.box.x.toFixed(0)}, ${r.box.y.toFixed(0)}, ${r.box.width.toFixed(0)} × ${r.box.height.toFixed(0)}`,
        header: t('position'),
        meta: { label: t('position') },
      },
    ],
    [t],
  );
  return mode === 'counter' ? (
    <DataTable
      key="counter"
      data={groups}
      columns={countColumns}
      getRowId={groupId}
      locale={i18n.language}
      emptyText={t('none')}
    />
  ) : (
    <DataTable
      key="detection"
      data={detections}
      columns={detectionColumns}
      getRowId={detectionId}
      locale={i18n.language}
      emptyText={t('none')}
    />
  );
});
