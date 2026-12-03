import { collection, doc, getDocs, query, where, orderBy, documentId, limit, startAfter, runTransaction, Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { callPriority, rankCalls, CLAIM_MS } from './telecallingProductivity.mjs';
export async function claimNextCall(uid, skipId = '', retryHours = 24) {
  const base=collection(db,'travelAgents');
  const own=await getDocs(query(base,where('telecallerLastCalledByUid','==',uid)));
  const tryRows=async rows=>{
    for(const a of rankCalls(rows,uid,Date.now(),retryHours).filter(a=>a.id!==skipId)) {
      const ref=doc(base,a.id);
      const result=await runTransaction(db,async tx=>{
        const snap=await tx.get(ref); if(!snap.exists())return null;
        const row={...snap.data(),id:snap.id};
        if(!Number.isFinite(callPriority(row,uid,Date.now(),retryHours)))return null;
        const claimUntil=Timestamp.fromMillis(Date.now()+CLAIM_MS);
        tx.update(ref,{telecallerClaimUid:uid,telecallerClaimUntil:claimUntil});
        return {...row,telecallerClaimUid:uid,telecallerClaimUntil:claimUntil};
      }); if(result)return result;
    } return null;
  };
  const follow=await tryRows(own.docs.map(d=>({...d.data(),id:d.id})).filter(a=>callPriority(a,uid,Date.now(),retryHours)===0)); if(follow)return follow;
  let cursor=null; let retry=null;
  do {
    const snap=await getDocs(query(base,orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(200)));
    const rows=snap.docs.map(d=>({...d.data(),id:d.id}));
    const next=await tryRows(rows.filter(a=>callPriority(a,uid,Date.now(),retryHours)===1)); if(next)return next;
    if(!retry)retry=rankCalls(rows.filter(a=>callPriority(a,uid,Date.now(),retryHours)===2&&a.id!==skipId),uid,Date.now(),retryHours)[0];
    if(snap.size<200)break; cursor=snap.docs.at(-1);
  }while(cursor);
  if (!retry) return null;
  const first = await tryRows([retry]); if (first) return first;
  // A concurrent caller may have taken the first retry candidate. Continue.
  cursor = null;
  do {
    const snap = await getDocs(query(base, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(200)));
    const next = await tryRows(snap.docs.map(d => ({...d.data(), id:d.id})).filter(a => callPriority(a,uid,Date.now(),retryHours) === 2 && a.id !== retry.id));
    if (next) return next;
    if (snap.size < 200) break;
    cursor = snap.docs.at(-1);
  } while (cursor);
  return null;
}
export async function releaseCallClaim(uid,id) {
  if(!uid||!id)return;
  const ref=doc(db,'travelAgents',id);
  await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(snap.exists()&&snap.data().telecallerClaimUid===uid)tx.update(ref,{telecallerClaimUid:'',telecallerClaimUntil:null});});
}
