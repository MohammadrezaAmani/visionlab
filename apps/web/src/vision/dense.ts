import {
  fitDimensions,
  type Box,
  type Detection,
  type FrameResult,
} from './model.ts';

/** Bound transfer memory by model input rather than the original crop dimensions. */
export function tileInputSize(tile: Box, inputEdge: number) {
  return fitDimensions(tile.width, tile.height, inputEdge);
}
export function restoreTileSize(result: FrameResult, tile: Box): FrameResult {
  if (
    ![result.width, result.height, tile.width, tile.height].every(
      (n) => Number.isFinite(n) && n > 0,
    )
  )
    throw new Error('Invalid tile dimensions');
  const sx = tile.width / result.width,
    sy = tile.height / result.height;
  return {
    ...result,
    width: tile.width,
    height: tile.height,
    detections: result.detections.map((d) => ({
      ...d,
      box: {
        x: d.box.x * sx,
        y: d.box.y * sy,
        width: d.box.width * sx,
        height: d.box.height * sy,
      },
    })),
  };
}

/** Tile positions are in native source pixels, never in preview pixels. */
export function planTiles(
  width: number,
  height: number,
  grid: number,
  overlap = 0.25,
): Box[] {
  if (
    ![width, height, grid].every(Number.isSafeInteger) ||
    width < 1 ||
    height < 1 ||
    grid < 1 ||
    grid > 12 ||
    !Number.isFinite(overlap) ||
    overlap < 0 ||
    overlap >= 0.5
  )
    throw new Error('Invalid tile settings');
  if (grid === 1) return [{ x: 0, y: 0, width, height }];
  const edge = Math.max(
    1,
    Math.ceil(Math.max(width, height) / (1 + (grid - 1) * (1 - overlap))),
  );
  const axis = (length: number) => {
    const size = Math.min(edge, length);
    const count = Math.max(
      1,
      Math.ceil((length - size) / Math.max(1, edge * (1 - overlap))) + 1,
    );
    return [
      ...new Set(
        Array.from({ length: count }, (_, i) =>
          count === 1 ? 0 : Math.round((i * (length - size)) / (count - 1)),
        ),
      ),
    ].map((start) => ({ start, size }));
  };
  return axis(height).flatMap((y) =>
    axis(width).map((x) => ({
      x: x.start,
      y: y.start,
      width: x.size,
      height: y.size,
    })),
  );
}
/** Global context plus intermediate and fine crops; duplicate geometry is evaluated only once. */
export function planScan(width: number, height: number, grid: number): Box[] {
  const fine = planTiles(width, height, grid);
  if (grid === 1) return fine;
  const middle = grid <= 3 ? 2 : 3;
  const seen = new Set<string>();
  return [
    ...planTiles(width, height, 1),
    ...planTiles(width, height, middle),
    ...fine,
  ].filter((t) => {
    const key = `${t.x},${t.y},${t.width},${t.height}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
/** A second observation with a changed crop grid, 180-degree rotation and neutral
 * padding at physical image boundaries. Never reflect or repeat pixels into the padding. */
export type RecoveryView = {
  tile: Box;
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  rotation: 180;
};
export function planRecoveryViews(
  width: number,
  height: number,
  grid: number,
): RecoveryView[] {
  return planTiles(width, height, grid, 0.3).map((tile) => {
    const pad = Math.max(
      1,
      Math.ceil(Math.min(tile.width, tile.height) * 0.125),
    );
    const left = tile.x === 0 ? pad : 0,
      right = tile.x + tile.width === width ? pad : 0;
    const top = tile.y === 0 ? pad : 0,
      bottom = tile.y + tile.height === height ? pad : 0;
    return {
      tile,
      left,
      right,
      top,
      bottom,
      width: tile.width + left + right,
      height: tile.height + top + bottom,
      rotation: 180,
    };
  });
}
/** Render the original crop directly into the bounded input canvas, including its padding. */
export function drawRecoveryInput(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  input: CanvasImageSource,
  view: RecoveryView,
) {
  const { tile, width, height, left, top } = view,
    c = ctx.canvas;
  ctx.save();
  try {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgb(114,114,114)';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(
      -c.width / width,
      0,
      0,
      -c.height / height,
      c.width,
      c.height,
    );
    ctx.drawImage(
      input,
      tile.x,
      tile.y,
      tile.width,
      tile.height,
      left,
      top,
      tile.width,
      tile.height,
    );
  } finally {
    ctx.restore();
  }
}
/** Reverse both resizing and rotation before projecting the boxes into the full image.
 * Discard proposals on artificial padding, but retain valid partially visible edge objects. */
export function restoreRecoveryView(
  result: FrameResult,
  view: RecoveryView,
): FrameResult {
  const restored = restoreTileSize(result, {
    x: 0,
    y: 0,
    width: view.width,
    height: view.height,
  });
  const { tile, left, top, width, height } = view;
  const detections = restored.detections.flatMap((d) => {
    const b = d.box,
      x = width - b.x - b.width - left,
      y = height - b.y - b.height - top;
    const clipped = intersectionBox(
      { x, y, width: b.width, height: b.height },
      { x: 0, y: 0, width: tile.width, height: tile.height },
    );
    const cx = x + b.width / 2,
      cy = y + b.height / 2;
    if (area(clipped) <= 0) return [];
    const centerInside =
      cx >= 0 && cy >= 0 && cx <= tile.width && cy <= tile.height;
    if (!centerInside && area(clipped) < area(b) * 0.5) return [];
    return [{ ...d, box: clipped }];
  });
  return { ...restored, width: tile.width, height: tile.height, detections };
}
/** Choose a recovery grid by the observed size in model pixels, not preview resolution.
 * No additional inference for large, well-resolved objects or explicit whole-image mode. */
export function recoveryGrid(
  rows: Detection[],
  width: number,
  height: number,
  grid: number,
  inputEdge: number,
  threshold: number,
): number {
  if (grid <= 1) return 0;
  const scale = inputEdge / Math.max(width, height);
  const sizes = rows
    .filter((r) => r.score >= threshold)
    .map((r) => Math.min(r.box.width, r.box.height) * scale)
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (!sizes.length) return Math.max(4, grid);
  const quartile = sizes[Math.floor((sizes.length - 1) / 4)]!;
  if (quartile >= 64) return 0;
  // Aim for roughly 80 input pixels across small objects, limiting work to the existing dense-scan range.
  return Math.max(
    grid,
    4,
    Math.min(8, Math.ceil(1 + (80 / Math.max(1, quartile) - 1) / 0.7)),
  );
}
export type TileDetection = Detection & {
  tile: number;
  clipped: boolean;
  whole?: boolean;
  nearSeam?: boolean;
  recovery?: boolean;
};
export function projectTile(
  rows: Detection[],
  tile: Box,
  index: number,
  sourceWidth: number,
  sourceHeight: number,
  outputWidth: number,
  outputHeight: number,
  counter = false,
): TileDetection[] {
  const sx = outputWidth / sourceWidth,
    sy = outputHeight / sourceHeight;
  return rows.map((d) => {
    const b = d.box,
      margin = counter
        ? Math.max(2, Math.min(tile.width, tile.height) * 0.01)
        : 2;
    const edges = (mx: number, my: number) =>
      (tile.x > 0 && b.x <= mx) ||
      (tile.y > 0 && b.y <= my) ||
      (tile.x + tile.width < sourceWidth && b.x + b.width >= tile.width - mx) ||
      (tile.y + tile.height < sourceHeight &&
        b.y + b.height >= tile.height - my);
    return {
      ...d,
      tile: index,
      clipped: edges(margin, margin),
      whole:
        tile.x === 0 &&
        tile.y === 0 &&
        tile.width === sourceWidth &&
        tile.height === sourceHeight,
      nearSeam: edges(
        Math.max(margin, b.width * 0.15),
        Math.max(margin, b.height * 0.15),
      ),
      box: {
        x: (tile.x + b.x) * sx,
        y: (tile.y + b.y) * sy,
        width: b.width * sx,
        height: b.height * sy,
      },
    };
  });
}
function overlapStats(a: Box, b: Box) {
  const intersection =
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const aa = a.width * a.height,
    bb = b.width * b.height;
  return {
    iou: intersection / (aa + bb - intersection),
    iom: intersection / Math.min(aa, bb),
    ratio: Math.min(aa, bb) / Math.max(aa, bb),
  };
}
/** Counter-specific reconciliation. Unlike class-aware detection, count one physical proposal
 * when geometry strongly supports the same instance, even if the model disagrees on its class.
 * Do not union boxes or invent a class/score. The strongest surviving observation is exported. */
function counterDuplicate(a: TileDetection, b: TileDetection) {
  const o = overlapStats(a.box, b.box),
    x = a.box,
    y = b.box;
  if (o.iou >= 0.7) return true;
  const dx = Math.abs(x.x + x.width / 2 - y.x - y.width / 2),
    dy = Math.abs(x.y + x.height / 2 - y.y - y.height / 2);
  const centered =
    dx <= 0.2 * Math.min(x.width, y.width) &&
    dy <= 0.2 * Math.min(x.height, y.height);
  if (centered && o.iou >= 0.4 && o.ratio >= 0.4) return true;
  // Alternate views can shift a proposal or change its class; require both substantial
  // overlap and center agreement before merging such a proposal with the primary scan.
  if (
    (a.recovery || b.recovery) &&
    o.iou >= 0.5 &&
    o.ratio >= 0.5 &&
    dx <= 0.3 * Math.min(x.width, y.width) &&
    dy <= 0.3 * Math.min(x.height, y.height)
  )
    return true;
  // A slice-edge fragment has much less reliable extent than an intact observation.
  const fragment = x.width * x.height < y.width * y.height ? a : b,
    full = fragment === a ? b : a;
  return (
    fragment.tile !== full.tile &&
    fragment.clipped &&
    !full.clipped &&
    o.iom >= 0.85 &&
    o.ratio >= 0.12
  );
}
function area(b: Box) {
  return b.width * b.height;
}
function intersectionBox(a: Box, b: Box): Box {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  };
}
/** Whole-image evidence is independent of any internal slice seam. A narrower proposal
 * touching a seam can describe the visible portion of a complete object, or the junction
 * of two adjacent objects, rather than a new instance. Reject only with positive evidence
 * of that geometry and independent complete observations of the same class. */
function isSliceArtifact(row: TileDetection, whole: TileDetection[]): boolean {
  if (row.whole || !row.nearSeam || area(row.box) <= 0) return false;
  const r = row.box;
  // A similarly sized, independently detected object must not be erased just because it overlaps.
  if (
    whole.some(
      (a) =>
        a.label === row.label &&
        overlapStats(r, a.box).iou >= 0.5 &&
        area(r) >= area(a.box) * 0.7 &&
        area(a.box) >= area(r) * 0.7,
    )
  )
    return false;
  const anchors = whole.filter(
    (a) =>
      a.label === row.label &&
      a.score >= Math.max(0.2, row.score * 0.7) &&
      area(r) <= area(a.box) * 0.75 &&
      ((r.width <= a.box.width * 0.7 && r.height <= a.box.height * 1.2) ||
        (r.height <= a.box.height * 0.7 && r.width <= a.box.width * 1.2)),
  );
  const intersections = anchors.map((a) => ({
    anchor: a,
    box: intersectionBox(r, a.box),
  }));
  if (
    intersections.some(
      (a) =>
        area(a.box) / area(r) >= 0.87 &&
        (row.clipped || a.anchor.score >= row.score),
    )
  )
    return true;
  for (let i = 0; i < intersections.length; i++)
    for (let j = i + 1; j < intersections.length; j++) {
      const a = intersections[i]!,
        b = intersections[j]!;
      if (
        a.anchor.score < row.score ||
        b.anchor.score < row.score ||
        overlapStats(a.anchor.box, b.anchor.box).iou > 0.2
      )
        continue;
      const aa = area(a.box),
        bb = area(b.box);
      if (aa < area(r) * 0.15 || bb < area(r) * 0.15) continue;
      // Union, not the sum of overlaps: overlapping anchors cannot double-count evidence.
      if ((aa + bb - area(intersectionBox(a.box, b.box))) / area(r) >= 0.7)
        return true;
    }
  return false;
}
/** Interior fragments may not touch a crop edge at all (e.g. the body of a
 * tall vase). Use independent observations, not unconditional containment NMS:
 * a genuinely smaller instance with corroboration must remain countable. */
function isUncorroboratedPart(
  row: TileDetection,
  kept: TileDetection[],
  observations: TileDetection[],
): boolean {
  if (row.whole || area(row.box) <= 0) return false;
  const r = row.box;
  const sameExtent = (a: TileDetection, b: TileDetection) => {
    const o = overlapStats(a.box, b.box);
    return o.iou >= 0.65 && o.ratio >= 0.7;
  };
  const anchors = kept.filter(
    (a) =>
      a.tile !== row.tile &&
      !a.clipped &&
      a.label === row.label &&
      a.score >= Math.max(0.2, row.score) &&
      overlapStats(a.box, r).iom >= 0.9 &&
      area(r) <= area(a.box) * 0.65 &&
      ((r.width <= a.box.width * 0.72 && r.height >= a.box.height * 0.55) ||
        (r.height <= a.box.height * 0.72 && r.width >= a.box.width * 0.55)),
  );
  for (const anchor of anchors) {
    // A full-context detection or two separate observations support the larger extent.
    if (
      !anchor.whole &&
      !observations.some(
        (a) =>
          a.tile !== anchor.tile &&
          a.tile !== row.tile &&
          !a.clipped &&
          a.label === anchor.label &&
          a.score >= Math.max(0.2, row.score) &&
          sameExtent(anchor, a),
      )
    )
      continue;
    // Do not erase a second instance independently seen at its own extent, or
    // explicitly detected alongside the anchor in the full image.
    if (
      observations.some(
        (a) =>
          a.tile !== row.tile &&
          !a.clipped &&
          a.label === row.label &&
          a.score >= Math.max(0.2, row.score * 0.8) &&
          sameExtent(a, row),
      )
    )
      continue;
    return true;
  }
  return false;
}
/** Reject only weak group-sized proposals with evidence of multiple separate, smaller
 * intact objects inside them. A single nested object is not sufficient evidence. */
function isEnclosingProposal(row: TileDetection, kept: TileDetection[]) {
  if (row.score > 2 / 3) return false;
  const inside = kept.filter((k) => {
    if (k.clipped || k.score < Math.max(0.2, row.score * 1.5)) return false;
    const o = overlapStats(row.box, k.box);
    return (
      k.box.width * k.box.height < row.box.width * row.box.height &&
      o.ratio <= 0.3 &&
      o.iom >= 0.9
    );
  });
  const separate: TileDetection[] = [];
  for (const item of inside) {
    if (separate.some((k) => overlapStats(k.box, item.box).iou > 0.2)) continue;
    separate.push(item);
    if (separate.length >= 3) return true;
  }
  return false;
}
/** Keep high-confidence predictions. Counter uses stronger, class-agnostic reconciliation;
 * detection retains its class-aware matching policy. */
export function mergeTiles(
  rows: TileDetection[],
  classAgnostic = false,
): Detection[] {
  const whole = classAgnostic ? rows.filter((r) => r.whole && !r.clipped) : [];
  const candidates =
    classAgnostic && whole.length
      ? rows.filter((r) => !isSliceArtifact(r, whole))
      : rows;
  const sorted = [...candidates].sort(
    (a, b) => b.score - a.score || Number(a.clipped) - Number(b.clipped),
  );
  const kept: TileDetection[] = [];
  for (const row of sorted) {
    if (
      classAgnostic &&
      (isEnclosingProposal(row, kept) ||
        isUncorroboratedPart(row, kept, candidates))
    )
      continue;
    if (
      kept.some((k) => {
        if (classAgnostic && counterDuplicate(k, row)) return true;
        if (k.label !== row.label || k.tile === row.tile) return false;
        const o = overlapStats(k.box, row.box),
          a = k.box,
          b = row.box;
        const centered =
          Math.abs(a.x + a.width / 2 - b.x - b.width / 2) <=
            0.15 * Math.min(a.width, b.width) &&
          Math.abs(a.y + a.height / 2 - b.y - b.height / 2) <=
            0.15 * Math.min(a.height, b.height);
        return (
          o.iou >= 0.5 ||
          (centered && o.iou >= 0.4 && o.ratio >= 0.4) ||
          (row.clipped && o.iom >= 0.85 && o.ratio >= 0.25)
        );
      })
    )
      continue;
    kept.push(row);
  }
  return kept.map(
    (
      {
        tile: _tile,
        clipped: _clipped,
        whole: _whole,
        nearSeam: _nearSeam,
        recovery: _recovery,
        ...row
      },
      i,
    ) => ({ ...row, id: String(i + 1) }),
  );
}
/** Conservative fast path for repeated, already well-resolved instances. The model's
 * input dimensions, not the preview resolution, determine apparent size. Mixed-scale,
 * weak, sparse and empty predictions always retain the detailed scan. This is a scan
 * selection heuristic, not an assertion that the scene contains no other objects. */
export function canUseWholeImage(
  rows: Detection[],
  width: number,
  height: number,
  inputEdge: number,
  threshold: number,
): boolean {
  if (
    ![width, height, inputEdge].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isFinite(threshold) ||
    threshold < 0 ||
    threshold > 1
  )
    return false;
  const scale = inputEdge / Math.max(width, height);
  const candidates = rows.filter((r) => r.score >= threshold);
  if (candidates.length < 4) return false;
  const sizes = candidates.map(
    (r) => Math.min(r.box.width, r.box.height) * scale,
  );
  if (
    sizes.some((size) => !Number.isFinite(size) || size < 40) ||
    Math.max(...sizes) > 2.5 * Math.min(...sizes)
  )
    return false;
  const labels = new Map<string, number>();
  for (const r of candidates)
    labels.set(r.label, (labels.get(r.label) ?? 0) + 1);
  if (Math.max(...labels.values()) / candidates.length < 0.85) return false;
  // Require most proposals to be substantially above the requested confidence threshold.
  if (
    candidates.filter((r) => r.score >= Math.max(0.4, threshold)).length /
      candidates.length <
    0.8
  )
    return false;
  // Do not stop when a lower-confidence, genuinely smaller candidate suggests mixed scales.
  if (
    rows.some(
      (r) =>
        r.score >= Math.max(0.15, threshold * 0.6) &&
        r.score < threshold &&
        Math.min(r.box.width, r.box.height) * scale < 32,
    )
  )
    return false;
  return true;
}
/** The actual runner supplies a crop and invokes the real detector. Only publish complete results. */
export async function detectTiles(options: {
  width: number;
  height: number;
  outputWidth: number;
  outputHeight: number;
  grid: number;
  multiScale?: boolean;
  classAgnostic?: boolean;
  adaptive?: { inputEdge: number; threshold: number };
  recovery?: { inputEdge: number; threshold: number };
  detect: (tile: Box, view?: RecoveryView) => Promise<FrameResult>;
  isCancelled: () => boolean;
  onProgress: (done: number, total: number) => void;
}): Promise<FrameResult> {
  const {
    width,
    height,
    outputWidth,
    outputHeight,
    grid,
    detect,
    isCancelled,
    onProgress,
    adaptive,
  } = options;
  // Adaptive is restricted to counting and starts with the full frame, regardless of grid.
  const planned =
    options.multiScale || adaptive
      ? planScan(width, height, grid)
      : planTiles(width, height, grid);
  const rows: TileDetection[] = [];
  const tiles: Box[] = [];
  const recoveryPasses: { tileIndex: number; view: RecoveryView }[] = [];
  let inferenceMs = 0,
    last: FrameResult | undefined;
  const check = () => {
    if (isCancelled()) throw new DOMException('Cancelled', 'AbortError');
  };
  check();
  onProgress(0, adaptive ? 1 : planned.length);
  let decision: 'whole' | 'multiscale' | 'explicit' = adaptive
    ? 'multiscale'
    : 'explicit';
  for (const [i, tile] of planned.entries()) {
    check();
    last = await detect(tile);
    check();
    if (last.width !== tile.width || last.height !== tile.height)
      throw new Error('Tile dimensions do not match detector result');
    inferenceMs += last.inferenceMs;
    tiles.push(tile);
    const projected = projectTile(
      last.detections,
      tile,
      i,
      width,
      height,
      outputWidth,
      outputHeight,
      options.classAgnostic,
    );
    rows.push(...projected);
    if (
      i === 0 &&
      adaptive &&
      canUseWholeImage(
        mergeTiles(projected, true),
        outputWidth,
        outputHeight,
        adaptive.inputEdge,
        adaptive.threshold,
      )
    ) {
      decision = 'whole';
      onProgress(1, 1);
      break;
    }
    if (i + 1 < planned.length || !options.recovery)
      onProgress(i + 1, planned.length);
  }
  if (options.recovery && options.classAgnostic && decision !== 'whole') {
    const primary = mergeTiles(rows, true),
      r = options.recovery;
    const finer = recoveryGrid(
      primary,
      outputWidth,
      outputHeight,
      grid,
      r.inputEdge,
      r.threshold,
    );
    const views = finer ? planRecoveryViews(width, height, finer) : [];
    const total = tiles.length + views.length;
    onProgress(tiles.length, total);
    for (const view of views) {
      check();
      const index = tiles.length;
      last = await detect(view.tile, view);
      check();
      if (last.width !== view.tile.width || last.height !== view.tile.height)
        throw new Error(
          'Recovery tile dimensions do not match detector result',
        );
      inferenceMs += last.inferenceMs;
      tiles.push(view.tile);
      recoveryPasses.push({ tileIndex: index, view });
      rows.push(
        ...projectTile(
          last.detections,
          view.tile,
          index,
          width,
          height,
          outputWidth,
          outputHeight,
          true,
        ).map((d) => ({ ...d, recovery: true })),
      );
      onProgress(tiles.length, total);
    }
  } else if (options.recovery && decision !== 'whole')
    onProgress(tiles.length, tiles.length);
  check();
  if (!last) throw new Error('No tiles processed');
  return {
    width: outputWidth,
    height: outputHeight,
    detections: mergeTiles(rows, options.classAgnostic),
    inferenceMs,
    tiles: tiles.length,
    backend: last.backend,
    execution: last.execution,
    ...(options.classAgnostic
      ? {
          counterScan: {
            sourceWidth: width,
            sourceHeight: height,
            tiles,
            proposals: rows,
            decision,
            ...(recoveryPasses.length ? { recoveryPasses } : {}),
            ...(adaptive
              ? { threshold: adaptive.threshold, inputEdge: adaptive.inputEdge }
              : {}),
          },
        }
      : {}),
  };
}
