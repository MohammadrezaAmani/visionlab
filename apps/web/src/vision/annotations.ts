import type { Box, Detection } from './model.ts';
export type Point = { x: number; y: number };
export type AnnotationState = {
  past: Detection[][];
  present: Detection[];
  future: Detection[][];
};
export type AnnotationAction =
  | { kind: 'add'; id: string; label: string; box: Box }
  | { kind: 'update'; id: string; label?: string; box?: Box }
  | { kind: 'rename'; ids: string[]; label: string }
  | { kind: 'remove'; ids: string[] }
  | { kind: 'merge'; ids: string[]; label: string }
  | { kind: 'undo' }
  | { kind: 'redo' };
export function annotationState(rows: Detection[]): AnnotationState {
  return { past: [], present: rows, future: [] };
}
export function boundedBox(box: Box, width: number, height: number): Box {
  if (
    ![box.x, box.y, box.width, box.height, width, height].every(
      Number.isFinite,
    ) ||
    width <= 0 ||
    height <= 0 ||
    box.width <= 0 ||
    box.height <= 0
  )
    throw new Error('Invalid annotation bounds');
  const x = Math.max(0, box.x),
    y = Math.max(0, box.y),
    right = Math.min(width, box.x + box.width),
    bottom = Math.min(height, box.y + box.height);
  if (right - x < 1 || bottom - y < 1)
    throw new Error('Annotation must cover at least one pixel');
  return { x, y, width: right - x, height: bottom - y };
}
export function boxBetween(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}
export function imagePoint(
  x: number,
  y: number,
  rect: { left: number; top: number; width: number; height: number },
  width: number,
  height: number,
): Point {
  if (rect.width <= 0 || rect.height <= 0)
    throw new Error('Preview unavailable');
  return {
    x: Math.max(0, Math.min(width, ((x - rect.left) * width) / rect.width)),
    y: Math.max(0, Math.min(height, ((y - rect.top) * height) / rect.height)),
  };
}
function labelValue(label: string) {
  const value = label.trim();
  if (!value || /[\r\n\u0000-\u001f]/.test(value))
    throw new Error('Invalid label');
  return value;
}
export function changeAnnotations(
  state: AnnotationState,
  action: AnnotationAction,
  width: number,
  height: number,
): AnnotationState {
  const { past, present, future } = state;
  if (action.kind === 'undo')
    return past.length
      ? {
          past: past.slice(0, -1),
          present: past[past.length - 1]!,
          future: [present, ...future],
        }
      : state;
  if (action.kind === 'redo')
    return future.length
      ? {
          past: [...past, present],
          present: future[0]!,
          future: future.slice(1),
        }
      : state;
  let next: Detection[];
  if (action.kind === 'add') {
    if (!action.id || present.some((r) => r.id === action.id))
      throw new Error('Duplicate annotation ID');
    next = [
      ...present,
      {
        id: action.id,
        label: labelValue(action.label),
        box: boundedBox(action.box, width, height),
        score: 0,
        origin: 'manual',
      },
    ];
  } else if (action.kind === 'update') {
    if (!present.some((r) => r.id === action.id))
      throw new Error('Annotation not found');
    next = present.map((row) =>
      row.id === action.id
        ? {
            ...row,
            origin: row.origin === 'manual' ? 'manual' : 'corrected',
            label:
              action.label === undefined ? row.label : labelValue(action.label),
            box: action.box ? boundedBox(action.box, width, height) : row.box,
          }
        : row,
    );
  } else if (action.kind === 'rename') {
    const ids = new Set(action.ids),
      label = labelValue(action.label);
    next = present.map((row) =>
      ids.has(row.id)
        ? {
            ...row,
            label,
            origin: row.origin === 'manual' ? 'manual' : 'corrected',
          }
        : row,
    );
  } else if (action.kind === 'remove') {
    const ids = new Set(action.ids);
    next = present.filter((row) => !ids.has(row.id));
    if (next.length === present.length) return state;
  } else {
    const ids = new Set(action.ids),
      selected = present.filter((row) => ids.has(row.id));
    if (selected.length < 2) throw new Error('Select at least two objects');
    const x = Math.min(...selected.map((r) => r.box.x)),
      y = Math.min(...selected.map((r) => r.box.y)),
      right = Math.max(...selected.map((r) => r.box.x + r.box.width)),
      bottom = Math.max(...selected.map((r) => r.box.y + r.box.height));
    const first = selected[0]!;
    next = present.flatMap((row) =>
      row.id === first.id
        ? [
            {
              id: first.id,
              label: labelValue(action.label),
              box: boundedBox(
                { x, y, width: right - x, height: bottom - y },
                width,
                height,
              ),
              score: 0,
              origin: 'manual' as const,
            },
          ]
        : ids.has(row.id)
          ? []
          : [row],
    );
  }
  return { past: [...past, present], present: next, future: [] };
}
export function translateBox(
  box: Box,
  dx: number,
  dy: number,
  width: number,
  height: number,
): Box {
  return {
    ...box,
    x: Math.min(width - box.width, Math.max(0, box.x + dx)),
    y: Math.min(height - box.height, Math.max(0, box.y + dy)),
  };
}
