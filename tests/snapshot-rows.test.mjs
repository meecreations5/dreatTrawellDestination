import test from 'node:test';
import assert from 'node:assert/strict';
import { createSnapshotRows } from '../lib/snapshotRows.mjs';
const doc = (id, value) => ({ id, data: () => ({ value, id: 'untrusted-id' }) });
const snap = (docs, changes = []) => ({ docs, docChanges: () => changes });
test('snapshot projection preserves order, identity and changed records', () => {
  const project = createSnapshotRows();
  const a = doc('a', 1), b = doc('b', 2), c = doc('c', 3);
  const initial = project(snap([a,b]));
  assert.deepEqual(initial, [{id:'a',value:1},{id:'b',value:2}]);
  const next = project(snap([c,b,a], [{type:'added',doc:c}]));
  assert.equal(next[1], initial[1]); assert.equal(next[2],initial[0]);
  const updated = doc('a',4);
  const final = project(snap([updated,c],[{type:'removed',doc:b},{type:'modified',doc:updated}]));
  assert.deepEqual(final.map(r=>r.id),['a','c']); assert.equal(final[0].value,4); assert.equal(final[1],next[0]);
});
test('independent subscriptions never share rows', () => {
  const a = createSnapshotRows(), b = createSnapshotRows();
  assert.equal(a(snap([doc('x',1)]))[0].value,1);
  assert.equal(b(snap([doc('x',2)]))[0].value,2);
  assert.deepEqual(a(snap([], [{type:'removed',doc:doc('x',1)}])),[]);
});
