import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
  Move,
} from 'lucide-react';
import { Button } from './Button';
import { Input } from './Input';
import { useConfirm } from './ConfirmProvider';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from './dialog';
import { SearchSelect } from '../forms/controls';
import { TreeView } from './TreeView';
import {
  addTreeNode,
  deleteTreeNode,
  indexTree,
  moveTreeNode,
  renameTreeNode,
} from '../forms/tree-edit';
import type { TreeOption } from '../forms/hierarchy';

type Editing =
  | { kind: 'add'; parentId: string | null }
  | { kind: 'rename' | 'move'; id: string };
/** Controlled hierarchy editor. The caller owns persistence and authorization. */
export function TreeEditor({
  nodes,
  onChange,
  locale = 'en',
  readOnly = false,
}: {
  nodes: TreeOption[];
  onChange: (nodes: TreeOption[]) => void | Promise<void>;
  locale?: string;
  readOnly?: boolean;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [selected, setSelected] = useState<string[]>([]),
    [editing, setEditing] = useState<Editing | null>(null),
    [label, setLabel] = useState(''),
    [destination, setDestination] = useState<string[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const latest = useRef(nodes);
  latest.current = nodes;
  const publishing = useRef(false);
  const confirm = useConfirm(),
    index = indexTree(nodes),
    current = selected[0] ? index.get(selected[0]) : undefined;
  const siblings = current
    ? current.parentId === null
      ? nodes
      : (index.get(current.parentId)?.node.children ?? [])
    : [];
  const blocked = readOnly || busy || !current || current.disabled;
  async function publish(operation: () => TreeOption[], after?: () => void) {
    if (publishing.current || readOnly) return;
    publishing.current = true;
    setBusy(true);
    setError('');
    try {
      await onChange(operation());
      after?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      publishing.current = false;
      setBusy(false);
    }
  }
  function start(next: Editing) {
    setEditing(next);
    setError('');
    setLabel(
      next.kind === 'rename' ? (index.get(next.id)?.node.label ?? '') : '',
    );
    setDestination([]);
  }
  function save() {
    if (!editing) return;
    void publish(
      () => {
        if (editing.kind === 'add') {
          const parent = editing.parentId;
          return addTreeNode(
            nodes,
            { id: crypto.randomUUID(), label: label.trim() },
            {
              parentId: parent,
              index:
                parent === null
                  ? nodes.length
                  : (index.get(parent)?.node.children?.length ?? 0),
            },
          );
        }
        if (editing.kind === 'rename')
          return renameTreeNode(nodes, editing.id, label);
        const parent = destination[0] ?? null;
        const list =
          parent === null ? nodes : (index.get(parent)?.node.children ?? []);
        return moveTreeNode(nodes, editing.id, {
          parentId: parent,
          index: list.filter((node) => node.id !== editing.id).length,
        });
      },
      () => setEditing(null),
    );
  }
  const destinations = [...index]
    .filter(([id, entry]) => {
      if (entry.disabled || editing?.kind !== 'move') return false;
      let p: string | null = id;
      while (p !== null) {
        if (p === editing.id) return false;
        p = index.get(p)?.parentId ?? null;
      }
      return true;
    })
    .map(([id, entry]) => {
      const path = [entry.node.label];
      let p = entry.parentId;
      while (p !== null) {
        const ancestor = index.get(p)!;
        path.unshift(ancestor.node.label);
        p = ancestor.parentId;
      }
      return { value: id, label: path.join(' / ') };
    });
  return (
    <section className="ds-tree-editor" dir={dir}>
      <div className="ds-tree-editor-toolbar">
        <Button
          type="button"
          variant="outline"
          disabled={readOnly || busy}
          onClick={() => start({ kind: 'add', parentId: null })}
        >
          <Plus size={16} />
          {t('ریشه جدید', 'New root')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={blocked}
          onClick={() =>
            current && start({ kind: 'add', parentId: current.node.id })
          }
        >
          <FolderPlus size={16} />
          {t('زیرشاخه', 'Add child')}
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          disabled={blocked}
          aria-label={t('تغییر نام', 'Rename')}
          title={t('تغییر نام', 'Rename')}
          onClick={() =>
            current && start({ kind: 'rename', id: current.node.id })
          }
        >
          <Pencil size={16} />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          disabled={blocked}
          aria-label={t('انتقال', 'Move')}
          title={t('انتقال', 'Move')}
          onClick={() =>
            current && start({ kind: 'move', id: current.node.id })
          }
        >
          <Move size={16} />
        </Button>
        {([-1, 1] as const).map((delta) => (
          <Button
            key={delta}
            type="button"
            size="icon"
            variant="outline"
            disabled={
              blocked ||
              !current ||
              current.index + delta < 0 ||
              current.index + delta >= siblings.length
            }
            aria-label={
              delta < 0 ? t('بالا', 'Move up') : t('پایین', 'Move down')
            }
            onClick={() =>
              current &&
              void publish(() =>
                moveTreeNode(nodes, current.node.id, {
                  parentId: current.parentId,
                  index: current.index + delta,
                }),
              )
            }
          >
            {delta < 0 ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
          </Button>
        ))}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={blocked}
          aria-label={t('حذف شاخه', 'Delete subtree')}
          onClick={async () => {
            if (!current) return;
            const id = current.node.id;
            const removed = deleteTreeNode(nodes, id);
            if (
              await confirm({
                title: t('حذف شاخه', 'Delete subtree'),
                description: t(
                  `«${current.node.label}» و ${removed.removedIds.length - 1} زیرشاخه حذف شوند؟`,
                  `Delete “${current.node.label}” and its ${removed.removedIds.length - 1} descendants?`,
                ),
                destructive: true,
              })
            )
              void publish(
                () => {
                  if (latest.current !== nodes)
                    throw new Error(
                      t(
                        'درخت تغییر کرده است؛ حذف را دوباره تأیید کنید.',
                        'The tree changed; confirm deletion again.',
                      ),
                    );
                  return deleteTreeNode(latest.current, id).nodes;
                },
                () => setSelected([]),
              );
          }}
        >
          <Trash2 size={16} />
        </Button>
      </div>
      {error && !editing && (
        <p role="alert" className="tpl-error">
          {error}
        </p>
      )}
      <TreeView
        nodes={nodes}
        value={selected}
        onChange={setSelected}
        includeBranches
        label={t('ساختار درختی', 'Hierarchy')}
        locale={locale}
      />
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open && !busy) setEditing(null);
        }}
      >
        <DialogContent dir={dir} className="tpl-select-dialog">
          <DialogTitle>
            {editing?.kind === 'move'
              ? t('انتقال گره', 'Move node')
              : editing?.kind === 'rename'
                ? t('تغییر نام', 'Rename node')
                : t('گره جدید', 'New node')}
          </DialogTitle>
          <DialogDescription>
            {editing?.kind === 'move'
              ? t(
                  'والد مقصد را انتخاب کنید. انتخاب خالی یعنی سطح ریشه.',
                  'Choose the destination parent. No selection means root.',
                )
              : t('نام گره را وارد کنید.', 'Enter the node label.')}
          </DialogDescription>
          {editing?.kind === 'move' ? (
            <>
              <SearchSelect
                multiple={false}
                locale={locale}
                options={destinations}
                value={destination}
                onChange={setDestination}
                disabled={busy}
                placeholder={t('سطح ریشه', 'Root level')}
              />
              <Button
                type="button"
                variant="ghost"
                disabled={busy || !destination.length}
                onClick={() => setDestination([])}
              >
                {t('انتقال به ریشه', 'Move to root')}
              </Button>
            </>
          ) : (
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              aria-label={t('نام گره', 'Node label')}
              disabled={busy}
            />
          )}
          {error && (
            <p className="tpl-error" role="alert">
              {error}
            </p>
          )}
          <div className="tpl-row">
            <Button
              type="button"
              disabled={busy || (editing?.kind !== 'move' && !label.trim())}
              onClick={save}
            >
              {t('ذخیره', 'Save')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setEditing(null)}
            >
              {t('لغو', 'Cancel')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
