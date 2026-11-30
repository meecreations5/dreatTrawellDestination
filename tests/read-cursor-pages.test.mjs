import test from 'node:test';
import assert from 'node:assert/strict';
import { readCursorPages } from '../lib/readCursorPages.mjs';
const docs = Array.from({length: 401}, (_, i) => ({id: String(i)}));
test('bounded cursor reads include last partial page without loss', async () => {
  const sizes = [];
  const result = await readCursorPages(async (cursor, size) => { sizes.push(size); return docs.slice(cursor ? Number(cursor.id)+1 : 0, (cursor ? Number(cursor.id)+1 : 0)+size); });
  assert.deepEqual(result, docs); assert.deepEqual(sizes,[200,200,200]);
});
test('exact page boundary reads an empty final page', async () => {
  let calls=0; const result=await readCursorPages(async cursor => {calls++; return cursor ? [] : docs.slice(0,200);}); assert.equal(result.length,200); assert.equal(calls,2);
});
test('cancelled session cannot publish stale rows', async () => {
  let current=true; const result=await readCursorPages(async()=>{current=false;return docs.slice(0,200);},{isCurrent:()=>current}); assert.equal(result,null);
});
test('non advancing cursor rejected', async () => { await assert.rejects(readCursorPages(async()=>docs.slice(0,200)),/did not advance/); });
test('failed page rejected instead of returning incomplete results', async () => { await assert.rejects(readCursorPages(async cursor=>{if(cursor)throw Error('denied');return docs.slice(0,200);}),/denied/); });
