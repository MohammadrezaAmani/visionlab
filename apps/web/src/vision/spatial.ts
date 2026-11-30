import type { Detection } from './model.ts';
export type SpatialMode = 'off' | 'line' | 'region' | 'both';
export type SpatialConfig = {
  mode: SpatialMode;
  axis: 'x' | 'y';
  line: number;
  region: { left: number; top: number; right: number; bottom: number };
};
export const defaultSpatial: SpatialConfig = {
  mode: 'off',
  axis: 'x',
  line: 0.5,
  region: { left: 0.2, top: 0.2, right: 0.8, bottom: 0.8 },
};
export type SpatialTotals = {
  forward: number;
  backward: number;
  entered: number;
  exited: number;
  occupancy: number;
  observedSeconds: number;
};
export type SpatialRow = SpatialTotals & { label: string };
export type SpatialSnapshot = {
  frames: number;
  time: number | null;
  rows: SpatialRow[];
};
const zero = (): SpatialTotals => ({
  forward: 0,
  backward: 0,
  entered: 0,
  exited: 0,
  occupancy: 0,
  observedSeconds: 0,
});
export const emptySpatial = (): SpatialSnapshot => ({
  frames: 0,
  time: null,
  rows: [],
});
export const hasLine = (c: SpatialConfig) =>
  c.mode === 'line' || c.mode === 'both';
export const hasRegion = (c: SpatialConfig) =>
  c.mode === 'region' || c.mode === 'both';
export function validateSpatial(config: SpatialConfig) {
  const { left, top, right, bottom } = config.region;
  if (
    !['off', 'line', 'region', 'both'].includes(config.mode) ||
    !['x', 'y'].includes(config.axis) ||
    ![left, top, right, bottom, config.line].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 1,
    ) ||
    left >= right ||
    top >= bottom ||
    config.line <= 0 ||
    config.line >= 1
  )
    throw new Error('Invalid spatial geometry');
  return config;
}
type Last = { label: string; side: -1 | 0 | 1; inside: boolean; time: number };
/** Only consecutive observed positions establish crossings. An ID that was
 * missing, a seek, or a long temporal gap cannot create an inferred event. */
export class SpatialAnalytics {
  private prior = new Map<string, Last>();
  private totals = new Map<string, SpatialTotals>();
  private frames = 0;
  private time: number | null = null;
  private config: SpatialConfig;
  private maxGap: number;
  private deadband: number;
  constructor(
    config: SpatialConfig = defaultSpatial,
    maxGap = 2,
    deadband = 0.005,
  ) {
    this.config = structuredClone(validateSpatial(config));
    if (
      !Number.isFinite(maxGap) ||
      maxGap <= 0 ||
      !Number.isFinite(deadband) ||
      deadband < 0 ||
      deadband >= 0.5
    )
      throw new Error('Invalid spatial timing');
    this.maxGap = maxGap;
    this.deadband = deadband;
  }
  reset(config: SpatialConfig = this.config) {
    this.config = structuredClone(validateSpatial(config));
    this.prior.clear();
    this.totals.clear();
    this.frames = 0;
    this.time = null;
  }
  discontinuity() {
    this.prior.clear();
    this.time = null;
  }
  update(
    rows: readonly Detection[],
    time: number,
    width: number,
    height: number,
  ) {
    if (
      ![time, width, height].every(Number.isFinite) ||
      time < 0 ||
      width <= 0 ||
      height <= 0
    )
      throw new Error('Invalid spatial frame');
    if (this.config.mode === 'off') return this.snapshot();
    if (
      this.time !== null &&
      (time < this.time || time - this.time > this.maxGap)
    )
      this.discontinuity();
    const next = new Map<string, Last>();
    for (const total of this.totals.values()) total.occupancy = 0;
    const { region, axis, line } = this.config;
    for (const row of rows) {
      if (next.has(row.id)) continue;
      const b = row.box,
        x = (b.x + b.width / 2) / width,
        y = (b.y + b.height / 2) / height;
      if (![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
        continue;
      const delta = (axis === 'x' ? x : y) - line;
      const currentSide =
        delta > this.deadband ? 1 : delta < -this.deadband ? -1 : 0;
      const inside =
        x >= region.left &&
        x <= region.right &&
        y >= region.top &&
        y <= region.bottom;
      const previous = this.prior.get(row.id),
        p = previous?.label === row.label ? previous : undefined;
      let total = this.totals.get(row.label);
      if (!total) {
        total = zero();
        this.totals.set(row.label, total);
      }
      if (hasRegion(this.config) && inside) total.occupancy++;
      if (p) {
        if (
          hasLine(this.config) &&
          p.side &&
          currentSide &&
          p.side !== currentSide
        ) {
          if (currentSide === 1) total.forward++;
          else total.backward++;
        }
        if (hasRegion(this.config)) {
          if (!p.inside && inside) total.entered++;
          else if (p.inside && !inside) total.exited++;
          else if (p.inside && inside)
            total.observedSeconds += Math.max(0, time - p.time);
        }
      }
      next.set(row.id, {
        label: row.label,
        side: currentSide || p?.side || 0,
        inside,
        time,
      });
    }
    this.prior = next;
    this.time = time;
    this.frames++;
    return this.snapshot();
  }
  snapshot(): SpatialSnapshot {
    return {
      frames: this.frames,
      time: this.time,
      rows: [...this.totals]
        .map(([label, v]) => ({ label, ...v }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    };
  }
}
export function sumSpatial(rows: readonly SpatialRow[]): SpatialTotals {
  const out = zero();
  for (const row of rows)
    for (const key of Object.keys(out) as (keyof SpatialTotals)[])
      out[key] += row[key];
  return out;
}
export function drawSpatial(
  ctx: CanvasRenderingContext2D,
  c: SpatialConfig,
  width: number,
  height: number,
) {
  if (c.mode === 'off') return;
  ctx.save();
  const stroke = Math.max(1, width / 640);
  const paths = () => {
    if (hasLine(c)) {
      ctx.moveTo(
        c.axis === 'x' ? c.line * width : 0,
        c.axis === 'y' ? c.line * height : 0,
      );
      ctx.lineTo(
        c.axis === 'x' ? c.line * width : width,
        c.axis === 'y' ? c.line * height : height,
      );
    }
    if (hasRegion(c)) {
      const r = c.region;
      ctx.rect(
        r.left * width,
        r.top * height,
        (r.right - r.left) * width,
        (r.bottom - r.top) * height,
      );
    }
  };
  ctx.beginPath();
  paths();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = stroke * 3;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = stroke;
  ctx.setLineDash([stroke * 5, stroke * 3]);
  ctx.stroke();
  ctx.restore();
}
