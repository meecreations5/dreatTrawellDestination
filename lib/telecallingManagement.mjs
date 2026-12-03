import { dailyCallStats } from './telecallingProductivity.mjs';
import { telecallingTimeMs } from './telecallingActivity.mjs';
export function normalizeCallingSettings(raw={}) {
  const integer=(v,min,max,fallback)=>Number.isInteger(Number(v)) && Number(v)>=min && Number(v)<=max ? Number(v):fallback;
  return { dailyTarget:integer(raw.dailyTarget,1,1000,75), retryHours:integer(raw.retryHours,1,168,24) };
}
export function indiaDayRange(now=Date.now()) {
  const offset=19800000, start=Math.floor((now+offset)/86400000)*86400000-offset;
  return {start,end:start+86400000};
}
export function teamCallReport(rows, handovers, users, now=Date.now()) {
  const {start,end}=indiaDayRange(now);
  const inDay=r=>{const t=telecallingTimeMs(r.createdAt);return t!=null&&t>=start&&t<end;};
  const calls=rows.filter(r=>r.source==='telecalling'&&inDay(r));
  const assignments=handovers.filter(r=>r.source==='telecalling'&&inDay(r));
  const ids=new Set([...users.map(u=>u.uid||u.id),...calls.map(r=>r.createdByUid),...assignments.map(r=>r.assignedByUid)].filter(Boolean));
  return [...ids].map(uid=>{
    const own=calls.filter(r=>r.createdByUid===uid), u=users.find(u=>(u.uid||u.id)===uid);
    return {uid,name:u?.name||u?.displayName||u?.email||own[0]?.createdByName||uid,...dailyCallStats(own,now),qualified:new Set(own.filter(r=>r.callSourceOutcome==='interested'&&r.qualificationDetails).map(r=>r.agentId).filter(Boolean)).size,followupsCompleted:own.filter(r=>r.telecallingFollowUpCompleted===true).length,handedOver:new Set(assignments.filter(r=>r.assignedByUid===uid).map(r=>r.agentId).filter(Boolean)).size};
  }).sort((a,b)=>b.attempts-a.attempts||a.name.localeCompare(b.name));
}
