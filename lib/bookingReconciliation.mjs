import {normalizeWorkflow,TASKS} from './bookingWorkflow.mjs';
// Explicit INR inputs; integer paise arithmetic avoids floating point balance errors.
export function paise(value){
  if(typeof value!=='string'&&typeof value!=='number')return null;
  const s=String(value).trim(); if(!/^\d{1,12}(\.\d{1,2})?$/.test(s))return null;
  const [whole,fraction='']=s.split('.'); const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(n)?n:null;
}
export function reconcileBooking(input={}){
  const keys=['selling','expectedCost','finalCost','received','paid'];
  const p=Object.fromEntries(keys.map(k=>[k,paise(input[k])]));
  const missing=keys.filter(k=>p[k]===null); if(p.selling===0)missing.push('selling must be positive');
  if(missing.length)return {valid:false,missing};
  const expected=p.selling-p.expectedCost,final=p.selling-p.finalCost;
  return {valid:true,expectedProfit:expected/100,finalProfit:final/100,expectedMargin:expected/p.selling*100,finalMargin:final/p.selling*100,variance:(final-expected)/100,receivable:(p.selling-p.received)/100,payable:(p.finalCost-p.paid)/100,cashNet:(p.received-p.paid)/100};
}
export function closureReview(workflow,input,checks={}){
  const w=normalizeWorkflow(workflow),r=reconcileBooking(input),blockers=[];
  if(w.status!=='completed')blockers.push('Travel must be marked completed in the workflow preview.');
  if(w.tasks.length!==TASKS.length||w.vendors.some(v=>!v.name.trim()||!v.confirmed||!v.reference.trim()))blockers.push('Complete operational reviews and vendor confirmations.');
  if(!r.valid)blockers.push('Enter all five valid INR amounts.');
  if(checks.costVerified!==true)blockers.push('Verify final cost evidence.');
  if(checks.ledgerVerified!==true)blockers.push('Verify receipts and vendor payment evidence.');
  if(checks.issuesResolved!==true)blockers.push('Resolve all service issues.');
  if(checks.feedbackReviewed!==true)blockers.push('Review travel feedback and handover.');
  if(r.valid&&(r.receivable!==0||r.payable!==0)&&!(checks.balanceApproved===true&&typeof checks.balanceReason==='string'&&checks.balanceReason.trim().length>=5))blockers.push('Resolve outstanding balances, or record an exception reason and approval in the preview.');
  return {eligible:blockers.length===0,blockers,reconciliation:r};
}
