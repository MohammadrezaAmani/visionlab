import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/template/ui/Button';
import { Input } from '@/template/ui/Input';
import { SelectField } from '@/template/ui/SelectField';
import { Checkbox } from '@/template/ui/checkbox';
import {
  boxBetween,
  imagePoint,
  translateBox,
  type AnnotationAction,
  type AnnotationState,
  type Point,
} from './annotations';
import type { Box, Detection } from './model';
export type EditMode = 'select' | 'add' | 'move' | 'resize';
type Drag = { start: Point; id?: string; box?: Box; mode: EditMode };
export function AnnotationOverlay({
  rows,
  width,
  height,
  mode,
  selected,
  multi,
  label,
  onSelect,
  onAction,
}: {
  rows: Detection[];
  width: number;
  height: number;
  mode: EditMode;
  selected: string[];
  multi: boolean;
  label: string;
  onSelect: (id: string, append: boolean) => void;
  onAction: (action: AnnotationAction) => void;
}) {
  const drag = useRef<Drag | null>(null),
    [draft, setDraft] = useState<Box | null>(null);
  const point = (e: PointerEvent<SVGSVGElement>) =>
    imagePoint(
      e.clientX,
      e.clientY,
      e.currentTarget.getBoundingClientRect(),
      width,
      height,
    );
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const p = point(e),
      target = (e.target as Element)
        .closest('[data-object]')
        ?.getAttribute('data-object'),
      row = rows.find((r) => r.id === target);
    if (mode === 'select') {
      onSelect(row?.id ?? '', multi || e.shiftKey);
      return;
    }
    if (mode !== 'add' && !row) return;
    if (row && mode !== 'add') onSelect(row.id, false);
    drag.current = { start: p, id: row?.id, box: row?.box, mode };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft(
      mode === 'add'
        ? { x: p.x, y: p.y, width: 0, height: 0 }
        : (row?.box ?? null),
    );
  }
  function calculate(d: Drag, p: Point) {
    if (d.mode === 'add') return boxBetween(d.start, p);
    if (!d.box) return null;
    if (d.mode === 'move')
      return translateBox(
        d.box,
        p.x - d.start.x,
        p.y - d.start.y,
        width,
        height,
      );
    return {
      ...d.box,
      width: Math.max(
        1,
        Math.min(width - d.box.x, d.box.width + p.x - d.start.x),
      ),
      height: Math.max(
        1,
        Math.min(height - d.box.y, d.box.height + p.y - d.start.y),
      ),
    };
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    drag.current = null;
    setDraft(null);
    if (!d) return;
    const b = calculate(d, point(e));
    if (!b || b.width < 1 || b.height < 1) return;
    if (d.mode === 'add')
      onAction({
        kind: 'add',
        id: `manual-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}`,
        label,
        box: b,
      });
    else if (d.id) onAction({ kind: 'update', id: d.id, box: b });
  }
  useEffect(() => {
    drag.current = null;
    setDraft(null);
  }, [mode, width, height]);
  return (
    <svg
      className="vision-annotation-overlay"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={(e) => {
        if (drag.current) setDraft(calculate(drag.current, point(e)));
      }}
      onPointerUp={up}
      onPointerCancel={() => {
        drag.current = null;
        setDraft(null);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
        setDraft(null);
      }}
    >
      {rows.map((r) => (
        <rect
          key={r.id}
          data-object={r.id}
          x={r.box.x}
          y={r.box.y}
          width={r.box.width}
          height={r.box.height}
          fill={
            selected.includes(r.id) ? 'rgba(255,255,255,.18)' : 'transparent'
          }
          stroke={selected.includes(r.id) ? '#fff' : 'transparent'}
          strokeWidth={selected.includes(r.id) ? 2 : 1}
          vectorEffect="non-scaling-stroke"
          strokeDasharray="5 3"
        />
      ))}
      {draft && (
        <rect
          x={draft.x}
          y={draft.y}
          width={draft.width}
          height={draft.height}
          fill="rgba(255,255,255,.14)"
          stroke="#fff"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeDasharray="4 3"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
export function AnnotationControls({
  state,
  rows,
  mode,
  setMode,
  selected,
  onSelect,
  multi,
  setMulti,
  label,
  setLabel,
  onAction,
}: {
  state: AnnotationState;
  rows: Detection[];
  mode: EditMode;
  setMode: (v: EditMode) => void;
  selected: string[];
  onSelect: (id: string, append: boolean) => void;
  multi: boolean;
  setMulti: (v: boolean) => void;
  label: string;
  setLabel: (v: string) => void;
  onAction: (action: AnnotationAction) => void;
}) {
  const { t } = useTranslation();
  const selectedRows = rows.filter((r) => selected.includes(r.id));
  const first = selectedRows[0];
  const [coords, setCoords] = useState({ x: '', y: '', width: '', height: '' });
  useEffect(() => {
    setCoords(
      first
        ? {
            x: String(first.box.x),
            y: String(first.box.y),
            width: String(first.box.width),
            height: String(first.box.height),
          }
        : { x: '', y: '', width: '', height: '' },
    );
  }, [first]);
  return (
    <div className="vision-annotation-controls">
      <div className="vision-actions">
        {(['select', 'add', 'move', 'resize'] as const).map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mode === m ? 'default' : 'outline'}
            onClick={() => setMode(m)}
          >
            {t(`annotation_${m}`)}
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          disabled={!state.past.length}
          onClick={() => onAction({ kind: 'undo' })}
        >
          {t('annotationUndo')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!state.future.length}
          onClick={() => onAction({ kind: 'redo' })}
        >
          {t('annotationRedo')}
        </Button>
      </div>
      <div className="vision-annotation-fields">
        <label>
          {t('category')}
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t('category')}
          />
        </label>
        <label>
          {t('annotation_select')}
          <SelectField
            label={t('annotation_select')}
            value={first?.id ?? ''}
            options={[
              { value: '', label: '—' },
              ...rows.map((r) => ({
                value: r.id,
                label: `#${r.id} · ${r.label}`,
              })),
            ]}
            onChange={(v) => onSelect(v, multi)}
          />
        </label>
        <label className="vision-check">
          <Checkbox
            checked={multi}
            onCheckedChange={(v) => setMulti(v === true)}
          />
          {t('annotationMulti')} ({selectedRows.length})
        </label>
      </div>
      <div className="vision-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!selectedRows.length || !label.trim()}
          onClick={() =>
            onAction({
              kind: 'rename',
              ids: selectedRows.map((r) => r.id),
              label,
            })
          }
        >
          {t('annotationRelabel')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!selectedRows.length}
          onClick={() =>
            onAction({ kind: 'remove', ids: selectedRows.map((r) => r.id) })
          }
        >
          {t('annotationDelete')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={selectedRows.length < 2 || !label.trim()}
          onClick={() =>
            onAction({
              kind: 'merge',
              ids: selectedRows.map((r) => r.id),
              label,
            })
          }
        >
          {t('annotationMerge')}
        </Button>
      </div>
      {first && selectedRows.length === 1 && (
        <div className="vision-annotation-fields">
          {(['x', 'y', 'width', 'height'] as const).map((k) => (
            <label key={k}>
              {k === 'width' ? 'W' : k === 'height' ? 'H' : k.toUpperCase()}
              <Input
                dir="ltr"
                inputMode="decimal"
                value={coords[k]}
                onChange={(e) =>
                  setCoords((v) => ({ ...v, [k]: e.target.value }))
                }
              />
            </label>
          ))}
          <Button
            size="sm"
            disabled={Object.values(coords).some(
              (v) => !v.trim() || !Number.isFinite(Number(v)),
            )}
            onClick={() =>
              onAction({
                kind: 'update',
                id: first.id,
                box: {
                  x: Number(coords.x),
                  y: Number(coords.y),
                  width: Number(coords.width),
                  height: Number(coords.height),
                },
              })
            }
          >
            {t('annotationApply')}
          </Button>
        </div>
      )}
    </div>
  );
}
