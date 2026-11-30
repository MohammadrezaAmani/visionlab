import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, type TableColumn } from '@/template/data/DataTable';
import { Button } from '@/template/ui/Button';
import type { TrackSummary, Observation } from './tracking';
const statuses = {
  visible: 'trackVisible',
  missing: 'trackMissing',
  ended: 'trackEnded',
} as const;
const id = (r: TrackSummary) => r.id;
const observationId = (r: Observation) => `${r.time}:${r.sequence ?? 0}`;
export default function HistoryTable({
  rows,
  selected,
  onSelect,
  observations,
  mode,
}: {
  rows: TrackSummary[];
  selected: string;
  onSelect: (id: string) => void;
  observations: Observation[];
  mode: 'counter' | 'detection';
}) {
  const { t, i18n } = useTranslation();
  const columns = useMemo<TableColumn<TrackSummary>[]>(
    () => [
      {
        id: 'id',
        accessorKey: 'id',
        header: '#',
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onSelect(row.original.id)}
          >
            #{row.original.id}
          </Button>
        ),
      },
      {
        id: 'label',
        accessorKey: 'label',
        header: t('category'),
        meta: { filter: 'text' },
      },
      {
        id: 'segment',
        accessorKey: 'segment',
        header: t('segment'),
        meta: { filter: 'number' },
      },
      {
        id: 'firstSeen',
        accessorKey: 'firstSeen',
        header: t('firstSeen'),
        cell: ({ row }) => `${row.original.firstSeen.toFixed(2)} s`,
        meta: { filter: 'number' },
      },
      {
        id: 'lastSeen',
        accessorKey: 'lastSeen',
        header: t('lastSeen'),
        cell: ({ row }) => `${row.original.lastSeen.toFixed(2)} s`,
        meta: { filter: 'number' },
      },
      {
        id: 'hits',
        accessorKey: 'hits',
        header: t('observations'),
        meta: { filter: 'number' },
      },
      {
        id: 'peakScore',
        accessorKey: 'peakScore',
        header: t('peakDetectionScore'),
        cell: ({ row }) =>
          row.original.origin
            ? t(
                row.original.origin === 'manual'
                  ? 'annotationManual'
                  : 'annotationCorrected',
              )
            : `${(row.original.peakScore * 100).toFixed(1)}%`,
        meta: { filter: 'number' },
      },
      {
        id: 'status',
        accessorFn: (r) => t(statuses[r.status]),
        header: t('trackStatus'),
        meta: { filter: 'text' },
      },
    ],
    [t, onSelect],
  );
  const obsColumns = useMemo<TableColumn<Observation>[]>(
    () => [
      {
        id: 'time',
        accessorKey: 'time',
        header: t('time'),
        cell: ({ row }) => row.original.time.toFixed(2),
        meta: { filter: 'number' },
      },
      {
        id: 'score',
        accessorKey: 'score',
        header: t('detectionScore'),
        cell: ({ row }) =>
          row.original.origin
            ? t(
                row.original.origin === 'manual'
                  ? 'annotationManual'
                  : 'annotationCorrected',
              )
            : `${(row.original.score * 100).toFixed(1)}%`,
        meta: { filter: 'number' },
      },
      ...(observations.some((r) => r.labelEvidence)
        ? [
            {
              id: 'primaryLabel',
              accessorFn: (r: Observation) =>
                r.labelEvidence?.primaryLabel ?? '—',
              header: t('primaryLabel'),
            },
            {
              id: 'referenceLabel',
              accessorFn: (r: Observation) =>
                r.labelEvidence
                  ? `${r.labelEvidence.referenceLabel} (${Math.round(r.labelEvidence.referenceScore * 100)}%)`
                  : '—',
              header: t('referenceLabel'),
            },
          ]
        : []),
      {
        id: 'box',
        accessorFn: (r) =>
          `${r.box.x.toFixed(0)}, ${r.box.y.toFixed(0)}, ${r.box.width.toFixed(0)} × ${r.box.height.toFixed(0)}`,
        header: t('position'),
      },
    ],
    [t, observations],
  );
  const groups = useMemo(() => {
    const counts = new Map<
      string,
      { label: string; count: number; visible: number }
    >();
    for (const row of rows) {
      let group = counts.get(row.label);
      if (!group) {
        group = { label: row.label, count: 0, visible: 0 };
        counts.set(row.label, group);
      }
      group.count++;
      if (row.status === 'visible') group.visible++;
    }
    return [...counts.values()];
  }, [rows]);
  const groupColumns = useMemo<
    TableColumn<{ label: string; count: number; visible: number }>[]
  >(
    () => [
      {
        id: 'label',
        accessorKey: 'label',
        header: t('category'),
        meta: { filter: 'text' },
      },
      {
        id: 'count',
        accessorKey: 'count',
        header: t('trackedTotal'),
        meta: { filter: 'number' },
      },
      {
        id: 'visible',
        accessorKey: 'visible',
        header: t('trackVisible'),
        meta: { filter: 'number' },
      },
    ],
    [t],
  );
  return (
    <>
      {mode === 'counter' && (
        <DataTable
          data={groups}
          columns={groupColumns}
          getRowId={(r) => r.label}
          locale={i18n.language}
          emptyText={t('none')}
        />
      )}
      <DataTable
        data={rows}
        columns={columns}
        getRowId={id}
        locale={i18n.language}
        emptyText={t('none')}
      />
      {selected && rows.some((r) => r.id === selected) && (
        <>
          <div className="vision-actions">
            <strong>
              {t('track')} #{selected}
            </strong>
            <Button variant="ghost" size="sm" onClick={() => onSelect('')}>
              {t('close')}
            </Button>
          </div>
          <DataTable
            key={selected}
            data={observations}
            columns={obsColumns}
            getRowId={observationId}
            locale={i18n.language}
          />
        </>
      )}
    </>
  );
}
