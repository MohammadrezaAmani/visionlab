import type { Box, Detection, LabelEvidence } from './model.ts';
export type Observation = {
  sequence?: number;
  time: number;
  score: number;
  box: Box;
  width: number;
  height: number;
  labelEvidence?: LabelEvidence;
  origin?: Detection['origin'];
};
export type TrackSummary = {
  id: string;
  label: string;
  firstSeen: number;
  lastSeen: number;
  hits: number;
  peakScore: number;
  status: 'visible' | 'missing' | 'ended';
  segment: number;
  origin?: Detection['origin'];
};
type Track = {
  summary: TrackSummary;
  box: Box;
  velocity: { x: number; y: number };
  observations: Observation[];
};
const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
export function iou(a: Box, b: Box) {
  const intersection =
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return (
    intersection / (a.width * a.height + b.width * b.height - intersection) || 0
  );
}
const normalize = (b: Box, w: number, h: number): Box => ({
  x: b.x / w,
  y: b.y / h,
  width: b.width / w,
  height: b.height / h,
});
/** Lightweight class-aware tracking-by-detection with velocity prediction and one-to-one association. No appearance re-identification. */
export class ObjectHistory {
  private tracks = new Map<string, Track>();
  private active = new Map<string, Track>();
  private serial = 0;
  private segment = 1;
  private lastTime = -Infinity;
  private maxGap: number;
  private keepObservation: (id: string) => boolean;
  constructor(
    maxGap = 2,
    keepObservation: (id: string) => boolean = () => true,
  ) {
    this.keepObservation = keepObservation;
    this.maxGap = maxGap;
    if (!Number.isFinite(maxGap) || maxGap <= 0)
      throw new Error('Invalid tracking gap');
  }
  reset() {
    this.tracks.clear();
    this.active.clear();
    this.serial = 0;
    this.segment = 1;
    this.lastTime = -Infinity;
  }
  finish() {
    for (const tr of this.active.values()) tr.summary.status = 'ended';
    this.active.clear();
  }
  discontinuity() {
    for (const tr of this.active.values()) tr.summary.status = 'ended';
    this.active.clear();
    this.segment++;
    this.lastTime = -Infinity;
  }
  update(
    detections: Detection[],
    time: number,
    width: number,
    height: number,
    threshold: number,
    allowEqual = false,
  ): Detection[] {
    if (
      ![time, width, height, threshold].every(Number.isFinite) ||
      time < 0 ||
      width <= 0 ||
      height <= 0 ||
      threshold < 0 ||
      threshold > 1
    )
      throw new Error('Invalid tracking input');
    if (time < this.lastTime) this.discontinuity();
    if (time === this.lastTime && !allowEqual) return []; // caller skips duplicate sampled frames
    this.lastTime = time;
    for (const [id, tr] of this.active) {
      if (time - tr.summary.lastSeen > this.maxGap) {
        tr.summary.status = 'ended';
        this.active.delete(id);
      } else tr.summary.status = 'missing';
    }
    const rows = detections.filter((d) => d.score >= threshold),
      boxes = rows.map((d) => normalize(d.box, width, height));
    const pairs: { id: string; index: number; cost: number }[] = [];
    for (const [id, tr] of this.active) {
      const dt = time - tr.summary.lastSeen;
      const predicted = {
        ...tr.box,
        x: tr.box.x + tr.velocity.x * dt,
        y: tr.box.y + tr.velocity.y * dt,
      };
      const p = center(predicted);
      for (let index = 0; index < rows.length; index++) {
        const d = rows[index]!,
          b = boxes[index]!;
        if (d.label !== tr.summary.label) continue;
        const c = center(b),
          dist = Math.hypot(c.x - p.x, c.y - p.y),
          scale = Math.max(
            0.025,
            Math.hypot(predicted.width, predicted.height),
            Math.hypot(b.width, b.height),
          );
        const overlap = iou(predicted, b);
        const areaRatio = (b.width * b.height) / (tr.box.width * tr.box.height);
        if (
          areaRatio < 0.2 ||
          areaRatio > 5 ||
          (overlap < 0.05 && dist > scale * 0.65)
        )
          continue;
        pairs.push({ id, index, cost: 1 - overlap + (dist / scale) * 0.5 });
      }
    }
    pairs.sort(
      (a, b) =>
        a.cost - b.cost || Number(a.id) - Number(b.id) || a.index - b.index,
    );
    const assigned = new Map<number, string>(),
      used = new Set<string>();
    for (const p of pairs) {
      if (assigned.has(p.index) || used.has(p.id)) continue;
      assigned.set(p.index, p.id);
      used.add(p.id);
    }
    return rows.map((d, index) => {
      const b = boxes[index]!;
      let id = assigned.get(index),
        tr = id ? this.active.get(id) : undefined;
      if (!tr) {
        id = String(++this.serial);
        tr = {
          summary: {
            id,
            label: d.label,
            firstSeen: time,
            lastSeen: time,
            hits: 0,
            peakScore: 0,
            status: 'visible',
            segment: this.segment,
          },
          box: b,
          velocity: { x: 0, y: 0 },
          observations: [],
        };
        this.tracks.set(id, tr);
        this.active.set(id, tr);
      } else {
        const dt = time - tr.summary.lastSeen;
        if (dt > 0) {
          const a = center(tr.box),
            c = center(b);
          tr.velocity = { x: (c.x - a.x) / dt, y: (c.y - a.y) / dt };
        }
      }
      tr.box = b;
      tr.summary.lastSeen = time;
      tr.summary.hits++;
      tr.summary.peakScore = Math.max(tr.summary.peakScore, d.score);
      tr.summary.status = 'visible';
      if (this.keepObservation(tr.summary.id))
        tr.observations.push({
          sequence: tr.summary.hits,
          time,
          score: d.score,
          box: { ...d.box },
          width,
          height,
          ...(d.labelEvidence ? { labelEvidence: { ...d.labelEvidence } } : {}),
        });
      return { ...d, id: tr.summary.id };
    });
  }
  /** Image snapshots are independent of motion tracking and preserve edited IDs. */
  replaceImage(rows: Detection[], width: number, height: number) {
    this.reset();
    if (![width, height].every((v) => Number.isFinite(v) && v > 0))
      throw new Error('Invalid image dimensions');
    for (const row of rows) {
      if (this.tracks.has(row.id)) throw new Error('Duplicate image object ID');
      const summary: TrackSummary = {
        id: row.id,
        label: row.label,
        firstSeen: 0,
        lastSeen: 0,
        hits: 1,
        peakScore: row.score,
        status: 'visible',
        segment: 1,
        ...(row.origin ? { origin: row.origin } : {}),
      };
      const observations: Observation[] = this.keepObservation(row.id)
        ? [
            {
              sequence: 1,
              time: 0,
              score: row.score,
              box: { ...row.box },
              width,
              height,
              ...(row.origin ? { origin: row.origin } : {}),
              ...(row.labelEvidence
                ? { labelEvidence: { ...row.labelEvidence } }
                : {}),
            },
          ]
        : [];
      const tr: Track = {
        summary,
        box: normalize(row.box, width, height),
        velocity: { x: 0, y: 0 },
        observations,
      };
      this.tracks.set(row.id, tr);
      this.active.set(row.id, tr);
    }
  }
  summaries(): TrackSummary[] {
    return Array.from(this.tracks.values(), (t) => ({ ...t.summary }));
  }
  observations(id: string): Observation[] {
    return this.tracks.get(id)?.observations.slice() ?? [];
  }
  export() {
    return Array.from(this.tracks.values(), (t) => ({
      ...t.summary,
      observations: t.observations,
    }));
  }
}
export function historyCSV(rows: TrackSummary[]) {
  return [
    'id,class,segment,first_seen_s,last_seen_s,observations,peak_confidence,status,origin',
    ...rows.map((r) =>
      [
        r.id,
        '"' + r.label.replaceAll('"', '""') + '"',
        r.segment,
        r.firstSeen,
        r.lastSeen,
        r.hits,
        r.origin === 'manual' ? '' : r.peakScore,
        r.status,
        r.origin ?? 'model',
      ].join(','),
    ),
  ].join('\r\n');
}
