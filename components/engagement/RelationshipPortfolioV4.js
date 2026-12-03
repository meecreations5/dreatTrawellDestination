"use client";
import { useEffect,useState } from 'react';
import Link from 'next/link';
import { buildRelationshipIntelligence, RELATIONSHIP_GRADES } from '@/lib/relationshipIntelligenceV4.mjs';
import { readRelationshipEvidence } from '@/lib/relationshipEvidence';
import { isAgentOwnedByUser } from '@/lib/agentAssignment.mjs';
import { canAccess,canAccessRecord } from '@/lib/rolePermissions';
export default function RelationshipPortfolioV4({agents,user}){
 const [report,setReport]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[request,setRequest]=useState(0);
 useEffect(()=>{
  let live=true;setReport(null);setError('');setLoading(false);
  if(!request||!user||!canAccess(user,'engagements.view'))return;
  const owned=agents.filter(a=>isAgentOwnedByUser(a,user)&&canAccessRecord(user,'travel_agents.view',a,'travel_agent'));
  if(!owned.length)return;
  setLoading(true);
  readRelationshipEvidence(owned.map(a=>a.id),user,()=>live).then(e=>{if(live&&e)setReport({...buildRelationshipIntelligence({travelAgents:owned,...e}),coverage:owned.length});}).catch(e=>{if(live)setError(e.message||'Unable to load relationship evidence');}).finally(()=>{if(live)setLoading(false);});
  return ()=>{live=false;};
 },[agents,user,request]);
 if(!canAccess(user,'engagements.view'))return null;
 return <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4"><div className="flex flex-wrap justify-between items-center gap-3"><div><h2 className="font-bold text-slate-900">My Relationship Portfolio</h2><p className="text-xs text-slate-500">Rolling 30-day intelligence for your assigned agents across your loaded assigned portfolio. Linked records only.</p></div><button type="button" disabled={loading} onClick={()=>setRequest(n=>n+1)} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{loading?'Calculating...':'Calculate / refresh'}</button></div>{error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}{report&&<><p className="text-xs text-slate-500">Coverage: {report.coverage} assigned agents; legacy name-only assignments may be missing.</p>{report.rows.some(r=>r.scoreProvisional)&&<p className="text-xs text-amber-800">Incomplete lead evidence; grades withheld.</p>}<div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{RELATIONSHIP_GRADES.map(g=><div key={g.value} className="rounded-lg border p-3"><p className="text-xs text-slate-500">{g.value} · {g.label}</p><p className="text-xl font-bold">{report.summary.gradeCounts[g.value]}</p></div>)}</div><p className="text-xs text-slate-600">Activated: {report.summary.activated} · Due for engagement: {report.summary.due}</p><h3 className="text-sm font-semibold">Next best actions (top 50)</h3><div className="divide-y">{[...report.rows].sort((a,b)=>Number(b.due)-Number(a.due)||b.score-a.score).slice(0,50).map(r=><div key={r.id} className="flex justify-between gap-3 py-2 text-sm"><div><p className="font-semibold">{r.agencyName} · {r.grade||'Provisional'}</p><p className="text-xs text-slate-500">{r.nextAction}</p></div><Link className="text-xs font-semibold text-blue-700" href={`/engagements/travel-agent/${encodeURIComponent(r.id)}`}>Open</Link></div>)}</div></>}</section>;
}
