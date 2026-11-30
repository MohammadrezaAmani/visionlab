import type { TreeOption } from './hierarchy';

export type TreePlacement = { parentId: string | null; index: number };
/** Index and validate the complete local tree, including inaccessible branches. */
export function indexTree(nodes: readonly TreeOption[]) {
  const index = new Map<
    string,
    {
      node: TreeOption;
      parentId: string | null;
      index: number;
      disabled: boolean;
    }
  >();
  function visit(
    items: readonly TreeOption[],
    parentId: string | null,
    disabled: boolean,
  ) {
    if (!Array.isArray(items)) throw new Error('Invalid tree children');
    items.forEach((node, i) => {
      if (
        !node ||
        typeof node.id !== 'string' ||
        !node.id ||
        typeof node.label !== 'string' ||
        !node.label.trim() ||
        (node.disabled !== undefined && typeof node.disabled !== 'boolean') ||
        index.has(node.id)
      )
        throw new Error('Invalid or duplicate tree identity');
      const blocked = disabled || !!node.disabled;
      index.set(node.id, { node, parentId, index: i, disabled: blocked });
      visit(node.children ?? [], node.id, blocked);
    });
  }
  visit(nodes, null, false);
  return index;
}
function replaceChildren(
  nodes: readonly TreeOption[],
  parentId: string | null,
  change: (items: TreeOption[]) => TreeOption[],
): TreeOption[] {
  if (parentId === null) return change([...nodes]);
  return nodes.map((node) =>
    node.id === parentId
      ? { ...node, children: change([...(node.children ?? [])]) }
      : node.children
        ? {
            ...node,
            children: replaceChildren(node.children, parentId, change),
          }
        : node,
  );
}
function assertPlacement(
  index: ReturnType<typeof indexTree>,
  placement: TreePlacement,
) {
  const parent =
    placement.parentId === null ? undefined : index.get(placement.parentId);
  if (placement.parentId !== null && (!parent || parent.disabled))
    throw new Error('Invalid or disabled destination');
  if (!Number.isSafeInteger(placement.index) || placement.index < 0)
    throw new Error('Invalid position');
}
/** Destination index is relative to siblings after removal, not before it. */
export function moveTreeNode(
  nodes: readonly TreeOption[],
  id: string,
  placement: TreePlacement,
): TreeOption[] {
  const index = indexTree(nodes),
    source = index.get(id);
  if (!source || source.disabled)
    throw new Error('Node is missing or disabled');
  assertPlacement(index, placement);
  for (
    let parent = placement.parentId;
    parent !== null;
    parent = index.get(parent)!.parentId
  ) {
    if (parent === id)
      throw new Error('Cannot move a node into its own subtree');
  }
  const removed = replaceChildren(nodes, source.parentId, (items) =>
    items.filter((item) => item.id !== id),
  );
  return replaceChildren(removed, placement.parentId, (items) => {
    if (placement.index > items.length)
      throw new Error('Position is outside the destination');
    items.splice(placement.index, 0, source.node);
    return items;
  });
}
export function addTreeNode(
  nodes: readonly TreeOption[],
  node: TreeOption,
  placement: TreePlacement,
): TreeOption[] {
  const index = indexTree(nodes);
  assertPlacement(index, placement);
  const next = replaceChildren(nodes, placement.parentId, (items) => {
    if (placement.index > items.length)
      throw new Error('Position is outside the destination');
    items.splice(placement.index, 0, node);
    return items;
  });
  indexTree(next);
  return next;
}
export function renameTreeNode(
  nodes: readonly TreeOption[],
  id: string,
  label: string,
): TreeOption[] {
  const source = indexTree(nodes).get(id);
  if (!source || source.disabled || !label.trim())
    throw new Error('Invalid node or label');
  return replaceChildren(nodes, source.parentId, (items) =>
    items.map((item) =>
      item.id === id ? { ...item, label: label.trim() } : item,
    ),
  );
}
export function deleteTreeNode(
  nodes: readonly TreeOption[],
  id: string,
): { nodes: TreeOption[]; removedIds: string[] } {
  const source = indexTree(nodes).get(id);
  if (!source || source.disabled)
    throw new Error('Node is missing or disabled');
  const removedIds = [...indexTree([source.node]).keys()];
  return {
    nodes: replaceChildren(nodes, source.parentId, (items) =>
      items.filter((item) => item.id !== id),
    ),
    removedIds,
  };
}
export function selectionState(
  selected: ReadonlySet<string>,
  ids: readonly string[],
): boolean | 'indeterminate' {
  const count = ids.filter((id) => selected.has(id)).length;
  return count === 0 ? false : count === ids.length ? true : 'indeterminate';
}
