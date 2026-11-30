import type { DetectorModel } from './model-registry.mjs';
export type Box = { x: number; y: number; width: number; height: number };
export type LabelEvidence = {
  primaryLabel: string;
  primaryScore: number;
  referenceLabel: string;
  referenceScore: number;
  iou: number;
  selected: 'primary' | 'reference';
};
export type Detection = {
  id: string;
  label: string;
  score: number;
  box: Box;
  origin?: 'manual' | 'corrected';
  labelEvidence?: LabelEvidence;
};
export type RawDetection = {
  boundingBox?: {
    originX: number;
    originY: number;
    width: number;
    height: number;
  };
  categories?: { categoryName?: string; displayName?: string; score: number }[];
};
export type FrameResult = {
  width: number;
  height: number;
  detections: Detection[];
  inferenceMs: number;
  time?: number;
  model?: DetectorModel;
  targetCategory?: string;
  tiles?: number;
  labelReview?: {
    model: 'lite2';
    status: 'complete' | 'unavailable';
    inferenceMs?: number;
    passes?: number;
    referenceDetections?: number;
    tiles?: Box[];
    error?: string;
  };
  counterScan?: {
    sourceWidth: number;
    sourceHeight: number;
    tiles: Box[];
    decision?: 'whole' | 'multiscale' | 'explicit';
    threshold?: number;
    inputEdge?: number;
    proposals: (Detection & {
      tile: number;
      clipped: boolean;
      whole?: boolean;
      nearSeam?: boolean;
      recovery?: boolean;
    })[];
    recoveryPasses?: {
      tileIndex: number;
      view: {
        tile: Box;
        width: number;
        height: number;
        left: number;
        right: number;
        top: number;
        bottom: number;
        rotation: 180;
      };
    }[];
  };
  backend: 'CPU' | 'GPU';
  execution: 'worker' | 'main';
};
export function normalizeDetections(
  raw: RawDetection[],
  width: number,
  height: number,
): Detection[] {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    throw new Error('Invalid frame dimensions');
  return raw.flatMap((item, index) => {
    const c = item.categories?.[0],
      b = item.boundingBox,
      label = c?.categoryName || c?.displayName;
    if (
      !c ||
      !b ||
      !label ||
      !Number.isFinite(c.score) ||
      c.score < 0 ||
      c.score > 1 ||
      ![b.originX, b.originY, b.width, b.height].every(Number.isFinite) ||
      b.width <= 0 ||
      b.height <= 0
    )
      return [];
    const x = Math.max(0, b.originX),
      y = Math.max(0, b.originY),
      right = Math.min(width, b.originX + b.width),
      bottom = Math.min(height, b.originY + b.height);
    if (right <= x || bottom <= y) return [];
    return [
      {
        id: String(index + 1),
        label,
        score: c.score,
        box: { x, y, width: right - x, height: bottom - y },
      },
    ];
  });
}
export function visibleDetections(
  rows: Detection[],
  threshold: number,
  category: string,
) {
  return rows.filter(
    (d) =>
      (d.origin !== undefined || d.score >= threshold) &&
      (!category || d.label === category),
  );
}
export function countClasses(rows: Detection[]) {
  const m = new Map<string, number>();
  for (const d of rows) m.set(d.label, (m.get(d.label) || 0) + 1);
  return [...m]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
export function csv(rows: Detection[]) {
  return [
    'id,class,confidence,x,y,width,height,origin',
    ...rows.map((d) =>
      [
        d.id,
        '"' + d.label.replaceAll('"', '""') + '"',
        d.origin === 'manual' ? '' : d.score,
        d.box.x,
        d.box.y,
        d.box.width,
        d.box.height,
        d.origin ?? 'model',
      ].join(','),
    ),
  ].join('\r\n');
}
export function fitDimensions(w: number, h: number, maxEdge: number) {
  if (![w, h, maxEdge].every((n) => Number.isFinite(n) && n > 0))
    throw new Error('Invalid dimensions');
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** Delay after completed inference: no queue, and at least one paint opportunity. */
export function frameDelay(fps: number, elapsedMs: number) {
  if (
    !Number.isFinite(fps) ||
    fps <= 0 ||
    !Number.isFinite(elapsedMs) ||
    elapsedMs < 0
  )
    throw new Error('Invalid frame timing');
  return Math.max(16, 1000 / fps - elapsedMs);
}

// COCO 80 active classes; empty COCO label slots are not selectable.
export const cocoLabels =
  'person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(
    ',',
  );
