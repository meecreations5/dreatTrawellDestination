import { test } from 'node:test';
import assert from 'node:assert/strict';
import { telecallingQueryPlan as plan } from '../lib/telecallingQueryPlan.mjs';
test('queue is separate from personal follow-up reads', () => {
 assert.deepEqual(plan({view:'queue',uid:'u'}),[{queue:true}]);
 assert.deepEqual(plan({view:'followups',uid:'u'}),[{field:'telecallerLastCalledByUid',op:'==',value:'u'}]);
});
test('history includes older callers in bounded ID groups', () => {
 const ids=Array.from({length:61},(_,i)=>`a${i}`);
 const result=plan({view:'called',uid:'u',calledAgentIds:[...ids,ids[0],'a/b']});
 assert.deepEqual(result.slice(1).map(x=>x.ids.length),[30,30,1]);
 assert.deepEqual(result.slice(1).flatMap(x=>x.ids),ids);
});
test('admin views use persisted followup and qualification fields',()=>{
 assert.deepEqual(plan({view:'followups',adminView:true}),[{order:'telecallerFollowUpAt'}]);
 assert.deepEqual(plan({view:'interested',adminView:true}),[{field:'telecallerQualification',op:'==',value:'qualified'}]);
});
test('handover query is scoped to telecaller',()=>{
 assert.deepEqual(plan({view:'handed',uid:'u',isTelecaller:true}),[{field:'telecallerHandoffByUid',op:'==',value:'u'}]);
});
