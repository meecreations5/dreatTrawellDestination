"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { collection, getDocs, query, where, or, orderBy, documentId, limit, startAfter } from "firebase/firestore";
import { Building2, CalendarClock, CheckCircle2, ExternalLink, Mail, Phone, RefreshCcw, Search, Users } from "lucide-react";
import RelationshipPortfolioV4 from "@/components/engagement/RelationshipPortfolioV4";
import { readCursorPages } from "@/lib/readCursorPages.mjs";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/useAuth";
import { canAccess, canAccessRecord } from "@/lib/rolePermissions";
import { isAgentOwnedByUser } from "@/lib/agentAssignment.mjs";
import { getTelecallingContactSearchText, getPreferredTelecallingContact, telephoneHref, emailHref } from "@/lib/telecallingContacts.mjs";
import { telecallingTimeMs } from "@/lib/telecallingActivity.mjs";

const clean = value => String(value || "").trim();
const dateLabel = value => {
  const time = telecallingTimeMs(value);
  return time == null ? "Not scheduled" : new Date(time).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
function dueBucket(agent) {
  const ms = telecallingTimeMs(agent.nextReviewDate || agent.nextFollowUpAt || agent.nextActionDueAt);
  if (ms == null) return "none";
  const start = new Date(); start.setHours(0,0,0,0);
  const end = new Date(start); end.setDate(end.getDate() + 1);
  return ms < start.getTime() ? "overdue" : ms < end.getTime() ? "today" : "upcoming";
}

export default function MyTravelAgentsPage() {
  const { user, loading: authLoading } = useAuth();
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [view, setView] = useState("all");
  const [page, setPage] = useState(1);
  useEffect(() => { const refreshOnFocus = () => setRefresh(n => n + 1); window.addEventListener("focus", refreshOnFocus); return () => window.removeEventListener("focus", refreshOnFocus); }, []);
  const authorised = Boolean(user?.active !== false && canAccess(user, "travel_agents.view"));

  useEffect(() => {
    if (authLoading) return;
    if (!user || !authorised) { setAgents([]); setLoading(false); return; }
    let live = true;
    const ids = [...new Set([user.uid, user.id, user.userId].map(clean).filter(Boolean))];
    const emails = [...new Set([user.email, user.workEmail, user.officialEmail].map(clean).filter(Boolean).flatMap(email => [email, email.toLowerCase()]))];
    const filters = [...ids.flatMap(uid => ["assignedToUid", "accountManagerUid", "relationshipManagerUid"].map(field => [field, uid])), ...emails.flatMap(email => ["assignedToEmail", "assignedTo", "relationshipManagerEmail"].map(field => [field, email]))];
    if (!filters.length) { setError("Your CRM user needs a valid UID or email before agent assignments can be displayed."); setLoading(false); return; }
    setLoading(true); setError(""); setAgents([]);
    const base = collection(db, "travelAgents");
    const conditions = filters.map(([field,value]) => where(field, "==", value));
    const readBounded = async condition => {
      const docs = await readCursorPages(async (cursor, size) => {
        const constraints = [condition, orderBy(documentId()), limit(size)];
        if (cursor) constraints.push(startAfter(cursor));
        return (await getDocs(query(base, ...constraints))).docs;
      }, { isCurrent: () => live });
      return { docs: docs || [] };
    };
    const read = async () => {
      try {
        const result = await readBounded(conditions.length === 1 ? conditions[0] : or(...conditions));
        return [{ status: "fulfilled", value: result }];
      } catch {
        return Promise.allSettled(conditions.map(readBounded));
      }
    };
    read()
      .then(results => {
        if (!live) return;
        const records = new Map();
        results.forEach(result => {
          if (result.status === "fulfilled") result.value.docs.forEach(d => records.set(d.id, { ...d.data(), id: d.id }));
        });
        const failed = results.filter(r => r.status === "rejected");
        if (failed.length === results.length) setError(failed[0]?.reason?.message || "Unable to read assigned agents. Check Firestore permissions.");
        else if (failed.length) setError("Some legacy assignment queries were blocked. The displayed portfolio may be incomplete; ask Admin to check Firestore read rules.");
        setAgents([...records.values()].filter(agent => !agent.deleted && !agent.isDeleted && isAgentOwnedByUser(agent, user) && canAccessRecord(user, "travel_agents.view", agent, "travel_agent")).sort((a,b) => clean(a.agencyName || a.name).localeCompare(clean(b.agencyName || b.name))));
      })
      .catch(e => live && setError(e.message || "Unable to read assigned agents."))
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user, authLoading, authorised, refresh]);

  const filtered = useMemo(() => agents.filter(agent => {
    const term = deferredSearch.trim().toLowerCase();
    if (view === "introduction" && clean(agent.telecallerHandoffAt) === "" && clean(agent.handoffStatus) === "") return false;
    if (["overdue","today","upcoming"].includes(view) && dueBucket(agent) !== view) return false;
    return !term || getTelecallingContactSearchText(agent).includes(term);
  }), [agents, deferredSearch, view]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 50));
  const safePage = Math.min(page, pageCount);
  const visible = useMemo(() => filtered.slice((safePage - 1) * 50, safePage * 50), [filtered,safePage]);
  const due = agents.filter(agent => ["overdue","today"].includes(dueBucket(agent))).length;

  if (authLoading) return <main className="p-6 text-sm text-slate-500">Checking team access...</main>;
  if (!authorised) return <main className="p-6 text-sm text-amber-800">Your role does not permit access to Travel Agents.</main>;

  return <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Relationship Manager Workspace</p><h1 className="mt-1 text-2xl font-bold text-slate-900">My Travel Agents</h1><p className="mt-1 text-sm text-slate-500">Your current assigned portfolio, including Telecaller handovers and previous call notes.</p></div>
      <button type="button" onClick={() => setRefresh(n => n+1)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"><RefreshCcw size={15}/> Refresh</button>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-slate-100 bg-white p-4"><p className="text-xs text-slate-500">My assigned agents</p><p className="mt-1 text-2xl font-bold text-slate-900">{agents.length}</p></div>
      <div className="rounded-2xl border border-slate-100 bg-white p-4"><p className="text-xs text-slate-500">Follow-ups due / overdue</p><p className="mt-1 text-2xl font-bold text-amber-700">{due}</p></div>
      <div className="col-span-2 rounded-2xl border border-slate-100 bg-white p-4 sm:col-span-1"><p className="text-xs text-slate-500">Telecaller handovers</p><p className="mt-1 text-2xl font-bold text-blue-700">{agents.filter(a => Boolean(a.telecallerHandoffAt)).length}</p></div>
    </div>
    {!loading && <RelationshipPortfolioV4 agents={agents} user={user}/> }
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
      <label className="relative min-w-0 flex-1"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm" placeholder="Search assigned agency, phone, SPOC, email, city or state" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/></label>
      <select value={view} onChange={e=>{setView(e.target.value);setPage(1);}} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="all">All my agents</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="upcoming">Upcoming follow-ups</option><option value="introduction">Telecaller handovers</option></select>
    </div>
    {error && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</div>}
    {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading assigned agents...</p> : filtered.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center"><Users size={28} className="mx-auto text-slate-300"/><p className="mt-2 font-semibold text-slate-800">No matching agents in your portfolio</p><p className="mt-1 text-xs text-slate-500">Only agents assigned to your CRM UID/email are shown. Legacy name-only assignments need Admin reconciliation.</p></div> : <>
      <div className="grid gap-3 lg:grid-cols-2">{visible.map(agent => {
        const contact = getPreferredTelecallingContact(agent); const phone = telephoneHref(contact.phone); const email = emailHref(contact.email);
        return <article key={agent.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><div className="rounded-xl bg-blue-50 p-3 text-blue-700"><Building2 size={19}/></div><div className="min-w-0"><h2 className="truncate text-sm font-bold text-slate-900">{agent.agencyName || agent.name || "Unnamed agency"}</h2><p className="mt-0.5 text-xs text-slate-500">{agent.agentCode || "Travel agent"} · {agent.address?.city || agent.city || "City missing"}</p></div></div><span className="rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700"><CheckCircle2 size={11} className="mr-1 inline"/>Assigned</span></div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs"><div><p className="text-slate-400">Contact</p><p className="font-semibold text-slate-800">{contact.name || "Not recorded"}</p></div><div><p className="text-slate-400">Phone</p><p className="font-semibold text-slate-800">{contact.phone || "Not recorded"}</p></div><div><p className="text-slate-400">Assigned on</p><p className="font-medium text-slate-700">{dateLabel(agent.assignedAt)}</p></div><div><p className="text-slate-400">Next review</p><p className="font-medium text-slate-700">{dateLabel(agent.nextReviewDate || agent.nextFollowUpAt || agent.nextActionDueAt)}</p></div></div>
          {agent.telecallerLastSummary && <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-[11px] font-semibold text-slate-500">Telecaller handover / last call</p><p className="mt-1 line-clamp-3 text-xs text-slate-700">{agent.telecallerLastSummary}</p>{agent.telecallerHandoffReason && <p className="mt-1 text-xs font-medium text-blue-800">Handover: {agent.telecallerHandoffReason}</p>}</div>}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            {phone && <a href={phone} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-blue-700"><Phone size={13}/> Call</a>}
            {email && <a href={email} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"><Mail size={13}/> Email</a>}
            <Link href={`/engagements/travel-agent/${encodeURIComponent(agent.id)}`} className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white"><CalendarClock size={13}/> Engagements</Link>
            <Link href={`/travel-agents/${encodeURIComponent(agent.id)}`} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">View <ExternalLink size={13}/></Link>
          </div>
        </article>;
      })}</div>
      <div className="flex items-center justify-between gap-3 text-xs text-slate-500"><span>Showing {visible.length} of {filtered.length} matching agents</span><div className="flex items-center gap-3"><button type="button" className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40" disabled={safePage === 1} onClick={() => setPage(p=>p-1)}>Previous</button><span>{safePage} / {pageCount}</span><button type="button" className="rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-40" disabled={safePage === pageCount} onClick={() => setPage(p=>p+1)}>Next</button></div></div>
    </>}
  </main>;
}
