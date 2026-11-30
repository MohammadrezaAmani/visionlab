/** Resolve an action against the current record, never a synthetic group or stale snapshot. */
export function resolveRowAction<T, A extends { id: string; disabled?: boolean | string }>(
    rowId: string,
    actionId: string,
    getRow: (id: string) => T | undefined,
    getActions: (row: T) => readonly A[],
): { row: T; action: A } | undefined {
    const row = getRow(rowId);
    if (row === undefined) return undefined;
    const action = getActions(row).find(item => item.id === actionId);
    return action && !action.disabled ? { row, action } : undefined;
}
