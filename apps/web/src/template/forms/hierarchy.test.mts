import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flattenTree, cascadeLevels } from './hierarchy.ts';
test('tree paths, inherited disablement and cascade invalidation', () => {
  const tree = [
    { id: 'a', label: 'A', children: [{ id: 'b', label: 'B' }] },
    {
      id: 'c',
      label: 'C',
      disabled: true,
      children: [{ id: 'd', label: 'D' }],
    },
  ];
  assert.deepEqual(
    flattenTree(tree).map((o) => [o.value, o.label, o.disabled]),
    [
      ['b', 'A / B', false],
      ['d', 'C / D', true],
    ],
  );
  assert.deepEqual(
    cascadeLevels(tree, ['a', 'd']).map((l) => l.value),
    ['a', ''],
  );
  assert.deepEqual(
    cascadeLevels(tree, ['c', 'd']).map((l) => l.value),
    [''],
  );
  assert.throws(() =>
    flattenTree([
      { id: 'a', label: 'A' },
      { id: 'a', label: 'B' },
    ]),
  );
});
import { visibleTree, toggleTreeSelection } from './hierarchy.ts';
test('tree expansion, search ancestors and branch selection honor disabled leaves', () => {
  const tree = [
    {
      id: 'root',
      label: 'Root',
      children: [
        { id: 'a', label: 'Apple' },
        { id: 'b', label: 'Banana', disabled: true },
        { id: 'c', label: 'Cherry' },
      ],
    },
  ];
  assert.deepEqual(
    visibleTree(tree, new Set()).map((r) => r.id),
    ['root'],
  );
  assert.deepEqual(
    visibleTree(tree, new Set(), 'banana').map((r) => r.id),
    ['root', 'b'],
  );
  const branch = visibleTree(tree, new Set(['root']))[0]!;
  assert.deepEqual(branch.leafIds, ['a', 'c']);
  assert.deepEqual(toggleTreeSelection(['x', 'a'], branch.leafIds, true), [
    'x',
    'a',
    'c',
  ]);
  assert.deepEqual(
    toggleTreeSelection(['x', 'a', 'c'], branch.leafIds, false),
    ['x'],
  );
});

import {
  indexTree,
  moveTreeNode,
  addTreeNode,
  renameTreeNode,
  deleteTreeNode,
  selectionState,
} from './tree-edit.ts';
test('local tree transactions move subtrees without mutation and reject cycles or disabled destinations', () => {
  const nodes = [
    {
      id: 'a',
      label: 'A',
      children: [{ id: 'b', label: 'B', children: [{ id: 'c', label: 'C' }] }],
    },
    { id: 'd', label: 'D' },
    { id: 'e', label: 'E', disabled: true },
  ];
  const before = JSON.stringify(nodes);
  const next = moveTreeNode(nodes, 'b', { parentId: 'd', index: 0 });
  assert.equal(indexTree(next).get('c')?.parentId, 'b');
  assert.equal(indexTree(next).get('b')?.parentId, 'd');
  assert.equal(JSON.stringify(nodes), before);
  assert.throws(() => moveTreeNode(nodes, 'a', { parentId: 'c', index: 0 }));
  assert.throws(() => moveTreeNode(nodes, 'b', { parentId: 'e', index: 0 }));
  assert.throws(() => moveTreeNode(nodes, 'b', { parentId: null, index: 99 }));
  const reordered = moveTreeNode(nodes, 'a', { parentId: null, index: 1 });
  assert.deepEqual(
    reordered.map((n) => n.id),
    ['d', 'a', 'e'],
  );
  const added = addTreeNode(
    next,
    { id: 'f', label: 'F' },
    { parentId: 'd', index: 1 },
  );
  assert.throws(() =>
    addTreeNode(added, { id: 'f', label: 'F' }, { parentId: null, index: 0 }),
  );
  const renamed = renameTreeNode(added, 'f', ' New ');
  assert.equal(indexTree(renamed).get('f')?.node.label, 'New');
  const removed = deleteTreeNode(renamed, 'd');
  assert.deepEqual(removed.removedIds, ['d', 'b', 'c', 'f']);
  assert.equal(indexTree(removed.nodes).has('c'), false);
});
test('tri-state selection ignores empty disabled targets', () => {
  assert.equal(selectionState(new Set(['a']), []), false);
  assert.equal(selectionState(new Set(['a']), ['a', 'b']), 'indeterminate');
  assert.equal(selectionState(new Set(['a', 'b']), ['a', 'b']), true);
});
