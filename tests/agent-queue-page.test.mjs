import test from 'node:test';
import assert from 'node:assert/strict';
import {scanAgentPage, recordedCallTotals} from '../lib/agentQueuePage.mjs';
const docs = Array.from({length:30000},(_,i)=>({id:String(i).padStart(6,'0'),data:()=>({eligible:i>=1000 && i%3===0})}));
const fetch = async(cursor,size)=>docs.slice(cursor?Number(cursor.id)+1:0,(cursor?Number(cursor.id)+1:0)+size);
test('finds matching records beyond initial 200 and preserves cursor continuity',async()=>{
 const a=await scanAgentPage(fetch,r=>r.eligible); const b=await scanAgentPage(fetch,r=>r.eligible,{cursor:a.cursor});
 assert.equal(a.rows.length,50);assert.equal(b.rows.length,50);assert.equal(a.rows[0].id,'001002');assert.equal(b.rows[0].id,'001152');
 assert.equal(new Set([...a.rows,...b.rows].map(r=>r.id)).size,100);
});
test('search reaches final record of a 30000 record fixture without retaining nonmatches',async()=>{
 const result=await scanAgentPage(fetch,r=>r.id==='029999');assert.deepEqual(result.rows.map(r=>r.id),['029999']);assert.equal(result.more,false);
});
test('cancelled search cannot return stale results',async()=>{let active=true;const result=await scanAgentPage(async()=>{active=false;return docs.slice(0,200)},()=>true,{isCurrent:()=>active});assert.equal(result,null);});
test('recorded attempts increase for repeat calls, unique agents do not',()=>{const row={source:'telecalling',agentId:'a'};assert.deepEqual(recordedCallTotals(Array(615).fill(row).concat([{...row},{source:'other',agentId:'b'}])),{attempts:616,unique:1});});
