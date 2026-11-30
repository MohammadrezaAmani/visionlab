export type TreeOption = {
  id: string;
  label: string;
  disabled?: boolean;
  children?: TreeOption[];
};
export function flattenTree(
  nodes: readonly TreeOption[],
  includeBranches = false,
): { value: string; label: string; group?: string; disabled?: boolean }[] {
  const output: {
    value: string;
    label: string;
    group?: string;
    disabled?: boolean;
  }[] = [];
  const seen = new Set<string>();
  function visit(
    list: readonly TreeOption[],
    parents: string[],
    disabled = false,
  ) {
    for (const node of list) {
      if (seen.has(node.id))
        throw new Error(`Duplicate or cyclic tree option: ${node.id}`);
      seen.add(node.id);
      const path = [...parents, node.label];
      const unavailable = disabled || !!node.disabled;
      if (includeBranches || !node.children?.length)
        output.push({
          value: node.id,
          label: path.join(' / '),
          group: parents[0],
          disabled: unavailable,
        });
      if (node.children?.length) visit(node.children, path, unavailable);
    }
  }
  visit(nodes, []);
  return output;
}
export function cascadeLevels(
  nodes: readonly TreeOption[],
  path: readonly string[],
): { options: readonly TreeOption[]; value: string }[] {
  const result: { options: readonly TreeOption[]; value: string }[] = [];
  let level = nodes;
  let depth = 0;
  while (level.length) {
    const item = level.find((n) => n.id === path[depth] && !n.disabled);
    result.push({ options: level, value: item?.id ?? '' });
    if (!item) break;
    level = item.children ?? [];
    depth++;
  }
  return result;
}

export type VisibleTreeNode = {
  id: string;
  label: string;
  depth: number;
  branch: boolean;
  disabled: boolean;
  selectable: boolean;
  expanded: boolean;
  leafIds: string[];
};
/** Keep matching ancestors visible; disabled ancestry propagates to every descendant. */
export function visibleTree(
  nodes: readonly TreeOption[],
  expanded: ReadonlySet<string>,
  query = '',
  includeBranches = false,
  locale = 'en',
): VisibleTreeNode[] {
  const seen = new Set<string>(),
    needle = query.trim().toLocaleLowerCase(locale);
  type Node = { row: VisibleTreeNode; children: Node[]; matches: boolean };
  function build(
    items: readonly TreeOption[],
    depth: number,
    inherited: boolean,
    ancestorMatch: boolean,
  ): Node[] {
    return items.map((node) => {
      if (seen.has(node.id))
        throw new Error(`Duplicate or cyclic tree option: ${node.id}`);
      seen.add(node.id);
      const disabled = inherited || !!node.disabled,
        branch = !!node.children?.length,
        match =
          ancestorMatch ||
          node.label.toLocaleLowerCase(locale).includes(needle);
      const children = build(node.children ?? [], depth + 1, disabled, match),
        leafIds = branch
          ? children.flatMap((c) => c.row.leafIds)
          : disabled
            ? []
            : [node.id];
      return {
        row: {
          id: node.id,
          label: node.label,
          depth,
          branch,
          disabled,
          selectable: !disabled && (includeBranches || !branch),
          expanded: branch && (!!needle || expanded.has(node.id)),
          leafIds,
        },
        children,
        matches: match || children.some((c) => c.matches),
      };
    });
  }
  function flatten(items: Node[]): VisibleTreeNode[] {
    return items.flatMap((n) =>
      !n.matches ? [] : [n.row, ...(n.row.expanded ? flatten(n.children) : [])],
    );
  }
  return flatten(build(nodes, 0, false, false));
}
export function toggleTreeSelection(
  selected: readonly string[],
  targets: readonly string[],
  checked: boolean,
): string[] {
  const next = new Set(selected);
  for (const id of targets) {
    if (checked) next.add(id);
    else next.delete(id);
  }
  return [...next];
}
