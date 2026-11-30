import type { Box, Detection, FrameResult } from './model.ts';
import {
  planTiles,
  projectTile,
  mergeTiles,
  type TileDetection,
} from './dense.ts';
import type { DetectorModel } from './runtime.ts';

/** Keep video and explicit model choices unchanged. A requested target must use the
 * model that exposes target scores; do not silently substitute a category filter. */
export function modelOrder(
  choice: 'auto' | DetectorModel,
  source: 'image' | 'video' | 'camera',
  mode: 'counter' | 'detection',
  target = '',
): DetectorModel[] {
  if (choice !== 'auto') return [choice];
  if (source !== 'image') return ['lite0'];
  if (mode !== 'counter') return ['lite2'];
  return target ? ['yolox-s'] : ['yolox-s', 'lite2'];
}

function intersectionOverUnion(a: Box, b: Box) {
  const n =
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return n / (a.width * a.height + b.width * b.height - n) || 0;
}
/** Label-only cross-check. A reference prediction is assigned at most once, and
 * only to its unambiguous spatial counterpart. Never change geometry, detection
 * score, or the number of primary proposals. Scores are not calibrated across models.
 * Reference-preferred labeling is a configurable heuristic, not ground truth. */
export function crossCheckLabels(
  primary: readonly Detection[],
  reference: readonly Detection[],
  threshold = 0.25,
) {
  const edges: { p: number; r: number; overlap: number }[] = [];
  for (let p = 0; p < primary.length; p++)
    for (let r = 0; r < reference.length; r++) {
      const a = primary[p]!,
        b = reference[r]!;
      if (
        a.score < threshold ||
        !Number.isFinite(b.score) ||
        b.score < 0.25 ||
        b.score > 1 ||
        !b.label
      )
        continue;
      const overlap = intersectionOverUnion(a.box, b.box);
      if (overlap >= 0.5) edges.push({ p, r, overlap });
    }
  edges.sort((a, b) => b.overlap - a.overlap || a.p - b.p || a.r - b.r);
  const used = new Set<number>(),
    matches = new Map<number, (typeof edges)[number]>();
  for (const e of edges) {
    if (matches.has(e.p) || used.has(e.r)) continue;
    // Do not attach an ambiguous box to the wrong neighboring instance.
    if (
      edges.some(
        (other) =>
          other !== e &&
          other.overlap > e.overlap - 0.08 &&
          ((other.p === e.p &&
            reference[other.r]!.label !== reference[e.r]!.label) ||
            (other.r === e.r && other.p !== e.p)),
      )
    )
      continue;
    matches.set(e.p, e);
    used.add(e.r);
  }
  return primary.map((d, p): Detection => {
    const match = matches.get(p);
    if (!match) return d;
    const r = reference[match.r]!;
    const conflict = r.label !== d.label;
    const preferReference = conflict && match.overlap >= 0.65 && r.score >= 0.5;
    return {
      ...d,
      label: preferReference ? r.label : d.label,
      labelEvidence: {
        primaryLabel: d.label,
        primaryScore: d.score,
        referenceLabel: r.label,
        referenceScore: r.score,
        iou: match.overlap,
        selected: preferReference ? 'reference' : 'primary',
      },
    };
  });
}
export function labelReviewSummary(rows: readonly Detection[]) {
  return {
    matched: rows.filter((r) => r.labelEvidence).length,
    disagreements: rows.filter(
      (r) =>
        r.labelEvidence &&
        r.labelEvidence.primaryLabel !== r.labelEvidence.referenceLabel,
    ).length,
    referenceLabels: rows.filter(
      (r) => r.labelEvidence?.selected === 'reference',
    ).length,
  };
}

/** Reference inference uses original pixels and independent spatial evidence. The
 * primary list is immutable; the reference may only revise a matched label. */
export async function reviewLabelsByRegion(options: {
  primary: readonly Detection[];
  width: number;
  height: number;
  outputWidth: number;
  outputHeight: number;
  threshold: number;
  isCancelled: () => boolean;
  detect: (tile: Box) => Promise<FrameResult>;
  onProgress?: (done: number, total: number) => void;
}) {
  const {
    primary,
    width,
    height,
    outputWidth,
    outputHeight,
    threshold,
    isCancelled,
    detect,
    onProgress,
  } = options;
  const check = () => {
    if (isCancelled()) throw new DOMException('Cancelled', 'AbortError');
  };
  if (
    ![width, height, outputWidth, outputHeight].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    )
  )
    throw new Error('Invalid review dimensions');
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1)
    throw new Error('Invalid review threshold');
  const references: TileDetection[] = [];
  const scanned: Box[] = [];
  let inferenceMs = 0,
    reviewed = [...primary];
  const unresolved = () =>
    reviewed.filter(
      (r) =>
        r.score >= threshold &&
        (!r.labelEvidence ||
          (r.labelEvidence.primaryLabel !== r.labelEvidence.referenceLabel &&
            r.labelEvidence.selected === 'primary')),
    );
  const sx = width / outputWidth,
    sy = height / outputHeight;
  const native = (b: Box): Box => ({
    x: b.x * sx,
    y: b.y * sy,
    width: b.width * sx,
    height: b.height * sy,
  });
  const contains = (tile: Box, b: Box) =>
    b.x >= tile.x &&
    b.y >= tile.y &&
    b.x + b.width <= tile.x + tile.width &&
    b.y + b.height <= tile.y + tile.height;
  async function scan(tile: Box) {
    check();
    const result = await detect(tile);
    check();
    if (result.width !== tile.width || result.height !== tile.height)
      throw new Error('Reference tile dimensions do not match');
    const index = scanned.length;
    scanned.push(tile);
    inferenceMs += result.inferenceMs;
    references.push(
      ...projectTile(
        result.detections,
        tile,
        index,
        width,
        height,
        outputWidth,
        outputHeight,
        true,
      ).filter((r) => !r.clipped),
    );
    // Deduplicate same-label observations across crops before the one-to-one match.
    reviewed = crossCheckLabels(primary, mergeTiles(references), threshold);
  }
  check();
  if (!unresolved().length)
    return {
      detections: reviewed,
      passes: 0,
      inferenceMs,
      referenceDetections: 0,
      tiles: scanned,
    };
  onProgress?.(0, 1);
  await scan({ x: 0, y: 0, width, height });
  onProgress?.(1, 1);
  const pending = unresolved();
  if (pending.length) {
    // Target roughly 90 pixels across the smaller unresolved objects in the 448px model.
    const sizes = pending
      .map((r) => {
        const b = native(r.box);
        return (Math.min(b.width, b.height) * 448) / Math.max(width, height);
      })
      .sort((a, b) => a - b);
    const small = sizes[Math.floor((sizes.length - 1) / 4)]!;
    const grid = Math.max(
      2,
      Math.min(8, Math.ceil(1 + (90 / Math.max(1, small) - 1) / 0.7)),
    );
    const tiles = planTiles(width, height, grid, 0.3).filter(
      (t) =>
        !(t.x === 0 && t.y === 0 && t.width === width && t.height === height),
    );
    for (const [i, tile] of tiles.entries()) {
      check();
      if (unresolved().some((r) => contains(tile, native(r.box)))) {
        onProgress?.(scanned.length, scanned.length + tiles.length - i);
        await scan(tile);
      }
      if (!unresolved().length) break;
    }
  }
  check();
  onProgress?.(scanned.length, scanned.length);
  return {
    detections: reviewed,
    passes: scanned.length,
    inferenceMs,
    referenceDetections: mergeTiles(references).length,
    tiles: scanned,
  };
}
