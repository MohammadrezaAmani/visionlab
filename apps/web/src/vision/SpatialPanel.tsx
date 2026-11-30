import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel } from '@/template/ui/foundation';
import { Button } from '@/template/ui/Button';
import { SelectField } from '@/template/ui/SelectField';
import { Slider } from '@/template/ui/slider';
import { DataTable, type TableColumn } from '@/template/data/DataTable';
import {
  hasLine,
  hasRegion,
  sumSpatial,
  type SpatialConfig,
  type SpatialRow,
  type SpatialSnapshot,
} from './spatial';
export default function SpatialPanel({
  config,
  snapshot,
  category,
  disabled,
  onChange,
  onExport,
  onReset,
}: {
  config: SpatialConfig;
  snapshot: SpatialSnapshot;
  category: string;
  disabled: boolean;
  onChange: (c: SpatialConfig) => void;
  onExport: () => void;
  onReset: () => void;
}) {
  const { t, i18n } = useTranslation(),
    rows = useMemo(
      () => snapshot.rows.filter((r) => !category || r.label === category),
      [snapshot, category],
    );
  const totals = sumSpatial(rows),
    line = hasLine(config),
    region = hasRegion(config),
    forward = config.axis === 'x' ? '→' : '↓',
    backward = config.axis === 'x' ? '←' : '↑';
  const metrics = useMemo(
    () => [
      ...(line
        ? [
            { key: 'forward' as const, label: forward },
            { key: 'backward' as const, label: backward },
          ]
        : []),
      ...(region
        ? [
            { key: 'entered' as const, label: t('spatialEntered') },
            { key: 'exited' as const, label: t('spatialExited') },
            { key: 'occupancy' as const, label: t('spatialOccupancy') },
            { key: 'observedSeconds' as const, label: t('spatialDwell') },
          ]
        : []),
    ],
    [line, region, forward, backward, t],
  );
  const columns = useMemo<TableColumn<SpatialRow>[]>(
    () => [
      {
        id: 'label',
        accessorKey: 'label',
        header: t('category'),
        meta: { label: t('category'), filter: 'text' },
      },
      ...metrics.map((m) => ({
        id: m.key,
        accessorFn: (r: SpatialRow) =>
          m.key === 'observedSeconds' ? Number(r[m.key].toFixed(2)) : r[m.key],
        header: m.label,
        meta: { label: m.label, filter: 'number' as const },
      })),
    ],
    [t, metrics],
  );
  const r = config.region;
  const range = (
    label: string,
    value: number,
    min: number,
    max: number,
    onValue: (value: number) => void,
  ) => (
    <label key={label}>
      {label} <bdi>{Math.round(value * 100)}%</bdi>
      <Slider
        dir="ltr"
        min={Math.round(min * 100)}
        max={Math.round(max * 100)}
        value={Math.round(value * 100)}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onValue(Number(e.target.value) / 100)}
      />
    </label>
  );
  return (
    <Panel
      title={t('spatialAnalytics')}
      actions={
        <div className="vision-actions">
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={onReset}
          >
            {t('clear')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!snapshot.frames}
            onClick={onExport}
          >
            JSON
          </Button>
        </div>
      }
    >
      <div className="vision-annotation-fields">
        {line && (
          <>
            <label>
              {t('spatialLine')}
              <SelectField
                label={t('spatialLine')}
                value={config.axis}
                disabled={disabled}
                onChange={(v) =>
                  onChange({ ...config, axis: v === 'y' ? 'y' : 'x' })
                }
                options={[
                  { value: 'x', label: '↕ · X' },
                  { value: 'y', label: '↔ · Y' },
                ]}
              />
            </label>
            {range(t('spatialLine'), config.line, 0.01, 0.99, (v) =>
              onChange({ ...config, line: v }),
            )}
          </>
        )}
        {region && (
          <>
            {range('X₁', r.left, 0, r.right - 0.01, (v) =>
              onChange({ ...config, region: { ...r, left: v } }),
            )}
            {range('Y₁', r.top, 0, r.bottom - 0.01, (v) =>
              onChange({ ...config, region: { ...r, top: v } }),
            )}
            {range('X₂', r.right, r.left + 0.01, 1, (v) =>
              onChange({ ...config, region: { ...r, right: v } }),
            )}
            {range('Y₂', r.bottom, r.top + 0.01, 1, (v) =>
              onChange({ ...config, region: { ...r, bottom: v } }),
            )}
          </>
        )}
      </div>
      <div className="vision-metrics">
        {metrics.map((m) => (
          <div key={m.key}>
            <span>{m.label}</span>
            <strong dir="ltr">
              {m.key === 'observedSeconds'
                ? totals[m.key].toFixed(2)
                : totals[m.key]}
            </strong>
          </div>
        ))}
      </div>
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(r) => r.label}
        locale={i18n.language}
        emptyText="—"
      />
    </Panel>
  );
}
