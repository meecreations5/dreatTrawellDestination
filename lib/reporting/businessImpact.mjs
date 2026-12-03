import { bookingAttribution } from './bookingAttribution.mjs';
import { summarizeConfirmedBusiness } from './businessIntelligence.mjs';
import { businessDateKey, getLeadCreatedEventDate, getQuotationSentEventDate, isWithinBusinessDates, isCurrentWon, asReportDate } from './leadReportingDates.mjs';
const clean = v => String(v ?? '').trim();
const idOf = l => clean(l?.id || l?.leadId || l?.leadCode);
const active = l => !l?.deleted && !l?.isDeleted && !l?.deletedAt;
const unique = leads => [...new Map(leads.filter(l=>active(l)&&idOf(l)).map(l=>[idOf(l),l])).values()];
export function monthWindow(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Invalid month');
  const [y,m]=month.split('-').map(Number);
  return {from:`${month}-01`,to:`${month}-${new Date(Date.UTC(y,m,0)).getUTCDate()}`};
}
export function previousMonth(month) {
  monthWindow(month); const [y,m]=month.split('-').map(Number);
  return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);
}
export function buildBusinessImpact(leads=[], agents=[], period={}) {
  const records=unique(leads), byId=new Map(records.map(l=>[idOf(l),l]));
  const agentMap=new Map(agents.filter(active).map(a=>[clean(a.id),a]));
  const all=summarizeConfirmedBusiness(records), confirmed=summarizeConfirmedBusiness(records,period);
  const inPeriod=d=>isWithinBusinessDates(d,period.from,period.to);
  const enquiries=records.filter(l=>inPeriod(getLeadCreatedEventDate(l)));
  const quotes=records.filter(l=>inPeriod(getQuotationSentEventDate(l)));
  const wonIds=new Set(confirmed.rows.map(r=>r.id));
  const cohortWins=enquiries.filter(l=>wonIds.has(idOf(l))).length;
  const contributors=new Map();
  function credit(role,uid,name,row,primary=false) {
    uid=clean(uid); if(!uid) return;
    const key=`${role}:${uid}`;
    if(!contributors.has(key)) contributors.set(key,{role,uid,name:clean(name)||uid,wins:0,verifiedWins:0,pendingWins:0,bookedInr:0,contributionInr:0});
    const entry=contributors.get(key); entry.wins++;
    if(row.financial.verified){entry.verifiedWins++; entry.contributionInr+=row.financial.sellingInr; if(primary)entry.bookedInr+=row.financial.sellingInr;}else entry.pendingWins++;
  }
  let missingClosing=0, repeatWins=0; const attributionReview=[];
  const priorAgents=new Set();
  const ordered=[...all.rows].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  for(const row of ordered){
    const l=byId.get(row.id), agent=agentMap.get(row.agentId);
    if(wonIds.has(row.id)){
      if(row.agentId&&priorAgents.has(row.agentId))repeatWins++;
      const evidence=bookingAttribution(l);
      if(evidence.converterUid)credit('Closing credit',evidence.converterUid,evidence.converterName,row,true);else missingClosing++;
      if(evidence.generatorUid)credit('Enquiry creation assist',evidence.generatorUid,evidence.generatorName,row);
      if(!evidence.generatorUid||!evidence.converterUid)attributionReview.push({id:row.id,leadCode:row.leadCode,href:row.href,missingGenerator:!evidence.generatorUid,missingConverter:!evidence.converterUid});
      const handoff=asReportDate(agent?.telecallerHandoffAt), created=getLeadCreatedEventDate(l);
      if(handoff&&created&&handoff<=created)credit('Telecaller handover assist',agent.telecallerHandoffByUid,agent.telecallerHandoffByName,row);
    }
    if(row.agentId)priorAgents.add(row.agentId);
  }
  const datedIds=new Set(all.rows.map(r=>r.id));
  const missingWonDates=records.filter(l=>isCurrentWon(l)&&!datedIds.has(idOf(l))).length;
  return {confirmed,attributionReview,enquiries:enquiries.length,quotes:quotes.length,cohortWins,cohortConversionPct:enquiries.length?Math.round(cohortWins/enquiries.length*10000)/100:null,repeatWins,uniqueBusinessAgents:new Set(confirmed.rows.map(r=>r.agentId).filter(Boolean)).size,missingClosing,missingWonDates,contributors:[...contributors.values()].map(r=>({...r,bookedInr:Math.round(r.bookedInr*100)/100,contributionInr:Math.round(r.contributionInr*100)/100})).sort((a,b)=>a.role.localeCompare(b.role)||b.wins-a.wins)};
}
export function buildMonthlyImpact(leads,agents,month){return {current:buildBusinessImpact(leads,agents,monthWindow(month)),previous:buildBusinessImpact(leads,agents,monthWindow(previousMonth(month)))};}
export function impactCsv(rows){
  const cell=v=>'"'+String(v??'').replace(/^[\s\uFEFF]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
  return [['Role','User ID','Name','Won credits','Verified','Pending','Primary booked INR','Overlapping contribution INR'],...rows.map(r=>[r.role,r.uid,r.name,r.wins,r.verifiedWins,r.pendingWins,r.role==='Closing credit'?r.bookedInr:'',r.verifiedWins?r.contributionInr:''])].map(r=>r.map(cell).join(',')).join('\r\n');
}
