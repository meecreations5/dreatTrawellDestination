import { buildTravelAgentEngagementIntelligence } from './travelAgentEngagementIntelligence.js';
import { isAssignedAgentRecord } from './agentAssignment.mjs';
export const DEFAULT_RELATIONSHIP_CONFIG = Object.freeze({ weights: { business:30, enquiries:25, meaningful:20, recency:15, responsiveness:10 }, thresholds:{'A+':85,A:70,B:50,C:25}, cadence:{'A+':7,A:14,B:21,C:30,D:30} });
export const RELATIONSHIP_GRADES = [{value:'A+',label:'Strategic Partner'},{value:'A',label:'Established Partner'},{value:'B',label:'Developing Partner'},{value:'C',label:'Emerging Partner'},{value:'D',label:'Unactivated / Dormant'}];
const blocked = new Set(['not_interested','do_not_contact','blacklisted','business_shut_down','wrong_details','invalid_number','duplicate','temporarily_closed','inactive']);
const cap=(n,g,w)=>Math.round(Math.min(1,Math.max(0,n||0)/g)*w);
export function validateRelationshipConfig(config=DEFAULT_RELATIONSHIP_CONFIG){
 const {weights,thresholds,cadence}=config;
 if(!weights||!thresholds||!cadence||Object.keys(DEFAULT_RELATIONSHIP_CONFIG.weights).some(k=>!Number.isInteger(weights[k])||weights[k]<0)||Object.keys(DEFAULT_RELATIONSHIP_CONFIG.weights).reduce((s,k)=>s+weights[k],0)!==100) throw new Error('Scoring weights must be non-negative integers totalling 100.');
 const t=['A+','A','B','C'].map(k=>thresholds[k]);
 if(t.some(x=>!Number.isInteger(x)||x<1||x>100)||t.some((x,i)=>i>0&&x>=t[i-1])) throw new Error('Grade thresholds must be strictly descending.');
 if(RELATIONSHIP_GRADES.some(({value})=>!Number.isInteger(cadence[value])||cadence[value]<1||cadence[value]>365)) throw new Error('Cadence must be 1 to 365 days.');
 return config;
}
export function scoreRelationship(row,agent={},now=new Date(),config=DEFAULT_RELATIONSHIP_CONFIG,leadsAvailable=true){
 const {weights:w,thresholds:t,cadence}=validateRelationshipConfig(config);
 const recency=row.lastConnectedAt?Math.max(0,(now-new Date(row.lastConnectedAt))/86400000):Infinity;
 const canContact=!blocked.has(row.masterStatus);
 const breakdown={business:cap(row.won,2,w.business),enquiries:cap(row.leads,3,w.enquiries),meaningful:cap(row.meaningfulDiscussions,3,w.meaningful),recency:recency<=7?w.recency:recency<=14?Math.round(w.recency*2/3):recency<=30?Math.round(w.recency/3):0,responsiveness:cap(row.activeDays,4,w.responsiveness)};
 const score=Object.values(breakdown).reduce((s,n)=>s+n,0);
 const grade=score>=t['A+']&&row.won>=2&&row.activeDays>=2?'A+':score>=t.A&&(row.won>0||row.leads>0)?'A':score>=t.B?'B':score>=t.C?'C':'D';
 const assigned=isAssignedAgentRecord(agent);
 const lifecycle=row.won>=2?'Established relationship':row.won||row.leads?'Business active':row.activeDays?'Activated':assigned?'Assigned':agent.telecallerQualification==='qualified'?'Qualified':row.callAttempts?'Contacted':'Database';
 const due=canContact&&assigned&&recency>=cadence[grade];
 const nextAction=!canContact?'Respect agent master status; do not initiate outreach':!leadsAvailable?'Review relationship; lead data unavailable':!assigned?'Review qualification and assignment':!row.activeDays?(row.callAttempts?'Reconnect and qualify':'Introduce yourself and establish contact'):due?(grade==='D'?'Reactivation review':'Relationship check-in due'):row.leads&&!row.won?'Review enquiry and conversion barriers':row.won===1?'Review first booking and relationship follow-up':grade==='A+'?'Maintain strategic relationship':'Maintain personalised engagement';
 return {...row,score,grade:leadsAvailable?grade:null,scoreBreakdown:breakdown,scoreWeights:{...w},scoreProvisional:!leadsAvailable,lifecycle,assigned,canContact,due,nextAction,highEngagementNoEnquiry:leadsAvailable&&canContact&&row.activeDays>=3&&row.meaningfulDiscussions>=2&&row.leads===0,businessPotential:agent.telecallerQualificationDetails?.potential||agent.businessPotential||'unknown',qualification:agent.telecallerQualificationDetails||null};
}
export function buildRelationshipIntelligence(args={}){
 const {config=DEFAULT_RELATIONSHIP_CONFIG,now=new Date(),leadsAvailable=true,travelAgents=[]}=args;
 const unique=(records=[])=>{const seen=new Set();return records.filter(r=>!r.id||(!seen.has(r.id)&&seen.add(r.id)));};
 const base=buildTravelAgentEngagementIntelligence({...args,now,leads:unique(args.leads),engagements:unique(args.engagements)});
 const agents=new Map(travelAgents.map(a=>[String(a.id),a]));
 const lifetime=buildTravelAgentEngagementIntelligence({...args,now,lifetime:true,leads:unique(args.leads),engagements:unique(args.engagements)});
 const lifetimeById=new Map(lifetime.rows.map(r=>[r.id,r]));
 const rows=base.rows.map(r=>{
  const agent=agents.get(r.id)||{};
  const scored=scoreRelationship(r,agent,now,config,leadsAvailable);
  const history=lifetimeById.get(r.id)||r;
  const historical=scoreRelationship(history,agent,now,config,leadsAvailable);
  return {...scored,rollingLifecycle:scored.lifecycle,lifecycle:historical.lifecycle,lifetimeLeads:leadsAvailable?history.leads:null,lifetimeWon:leadsAvailable?history.won:null,lifetimeConnectedCalls:history.connectedCalls,lifetimeActiveDays:history.activeDays,lifetimeLastConnectedAt:history.lastConnectedAt,lifecycleProvisional:!leadsAvailable};
 });
 return {...base,rows,summary:{...base.summary,gradeCounts:Object.fromEntries(RELATIONSHIP_GRADES.map(g=>[g.value,rows.filter(r=>r.grade===g.value).length])),highEngagementNoEnquiry:rows.filter(r=>r.highEngagementNoEnquiry).length,assigned:rows.filter(r=>r.assigned).length,activated:rows.filter(r=>['Activated','Business active','Established relationship'].includes(r.lifecycle)).length,due:rows.filter(r=>r.due).length,businessActive:rows.filter(r=>r.leads||r.won).length}};
}
export function relationshipMovement(previous,current,at=new Date()){
 if(!previous?.grade||!current?.grade||previous.grade===current.grade)return null;
 const order=RELATIONSHIP_GRADES.map(g=>g.value);
 if(!order.includes(previous.grade)||!order.includes(current.grade))return null;
 return {agentId:current.id,previousGrade:previous.grade,newGrade:current.grade,previousScore:previous.score,newScore:current.score,direction:order.indexOf(current.grade)<order.indexOf(previous.grade)?'upgrade':'downgrade',effectiveAt:at.toISOString(),reason:'Rolling 30-day evidence recalculated'};
}
