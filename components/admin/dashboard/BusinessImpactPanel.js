'use client';
import {useMemo,useState} from 'react';
import {buildMonthlyImpact,impactCsv} from '@/lib/reporting/businessImpact.mjs';
import {businessDateKey} from '@/lib/reporting/leadReportingDates.mjs';
import {formatInr} from '@/lib/reporting/businessIntelligence.mjs';
import styles from './BusinessImpactPanel.module.css';
const roles={'Enquiry creation assist':'Business generated · Lead creators','Closing credit':'Business converted · Closing executives','Telecaller handover assist':'Telecaller contribution'};
const delta=(a,b,points=false)=>a==null||b==null||(!points&&b===0)?'—':`${a-b>0?'+':''}${(points?a-b:(a-b)/Math.abs(b)*100).toFixed(2)}${points?' pp':'%'}`;
export default function BusinessImpactPanel({leads,agents=[]}){
 const [month,setMonth]=useState(()=>businessDateKey(new Date()).slice(0,7));
 const {current:c,previous:p}=useMemo(()=>buildMonthlyImpact(leads,agents,month),[leads,agents,month]);
 const t=c.confirmed.totals,prior=p.confirmed.totals;
 const finance=(x,k)=>x.verifiedWins?x[k]:null;
 const money=x=>x==null?'Pending review':formatInr(x);
 const metrics=[['Booking cost',finance(t,'vendorCostInr'),finance(prior,'vendorCostInr'),money],['Expected gross profit',finance(t,'grossProfitInr'),finance(prior,'grossProfitInr'),money],['Gross profit margin',t.grossMarginPct,prior.grossMarginPct,x=>x==null?'Pending review':`${x.toFixed(2)}%`,true],['Enquiries created',c.enquiries,p.enquiries],['Quotations dispatched',c.quotes,p.quotes],['Same-month conversion',c.cohortConversionPct,p.cohortConversionPct,x=>x==null?'—':`${x}%`,true],['Repeat bookings',c.repeatWins,p.repeatWins]];
 function download(){const url=URL.createObjectURL(new Blob([impactCsv(c.contributors)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`business-contribution-${month}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <section className={styles.panel}>
 <header className={styles.header}><div><p className={styles.eyebrow}>Business intelligence</p><h2>Monthly business performance</h2><p>Confirmed bookings and team contributions</p></div><label>Reporting month <input type="month" value={month} onChange={e=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value))setMonth(e.target.value)}}/></label></header>
 <div className={styles.hero}><div><small>Verified business closed</small><strong>{money(finance(t,'sellingInr'))}</strong><small>Month-on-month: {delta(finance(t,'sellingInr'),finance(prior,'sellingInr'))}</small></div><div><small>Confirmed bookings</small><strong>{t.wins}</strong><small>Previous month: {prior.wins}</small></div><div><small>Financial coverage</small><strong>{t.verifiedWins}/{t.wins}</strong><small>Verified bookings</small></div></div>
 <div className={styles.metrics}>{metrics.map(([label,value,prev,fmt=x=>x,points=false])=><div className={styles.metric} key={label}><small>{label}</small><strong>{fmt(value)}</strong><small>Previous: {fmt(prev)} · {delta(value,prev,points)}</small></div>)}</div>
 <p className={styles.note}>Expected profit uses verified selling value and cost for the same bookings. Final realised profit is not yet reconciled. Prior months reflect current booking status.</p>
 {(t.pendingWins>0||c.attributionReview.length>0||c.missingWonDates>0)&&<div className={styles.review}><strong>Needs attention</strong><p>{t.pendingWins} financial reviews · {c.attributionReview.length} attribution reviews · {c.missingWonDates} undated won leads in loaded records</p><a href="/admin/business-verification">Review booking finances</a>{c.attributionReview.length>0&&<details><summary>Bookings missing contribution evidence</summary>{c.attributionReview.map(r=><p key={r.id}><a href={r.href}>{r.leadCode}</a> — {r.missingGenerator?'Lead creator missing. ':''}{r.missingConverter?'Closing executive missing.':''}</p>)}</details>}</div>}
 <div className={styles.header}><h3>Team contribution</h3><button type="button" onClick={download}>Export CSV</button></div><p className={styles.note}>Generation and conversion credits overlap; never add these values to calculate company revenue. Historical credits use recorded evidence, not current ownership.</p>
 {Object.entries(roles).map(([role,label])=><div key={role} className={styles.group}><h3>{label}</h3><div className={styles.scroll}><table><thead><tr>{['Team member','Won credits','Verified','Pending','Contribution value'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{c.contributors.filter(r=>r.role===role).map(r=><tr key={r.uid}><td>{r.name}</td><td>{r.wins}</td><td>{r.verifiedWins}</td><td>{r.pendingWins}</td><td>{r.verifiedWins?money(r.contributionInr):'Pending review'}</td></tr>)}</tbody></table>{!c.contributors.some(r=>r.role===role)&&<p className={styles.note}>No recorded contribution this month.</p>}</div></div>)}
 </section>;
}
