"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { collection, documentId, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { handoffStatus, isTelecallingHandoff } from "@/lib/handoffCore.mjs";
import { PhoneCall, Search, UserRoundCheck, Clock3, CheckCircle2, Loader2, AlertCircle, ExternalLink, MessageCircle, Copy } from "lucide-react";
import Link from "next/link";
import { db } from "@/lib/firebase";
import { telecallingQueryPlan } from "@/lib/telecallingQueryPlan.mjs";
import { createSnapshotRows } from "@/lib/snapshotRows.mjs";
import { useAuth } from "@/hooks/useAuth";
import { canAccess, canAccessAdminModule, resolveUserRole } from "@/lib/rolePermissions";
import { TELECALL_OUTCOMES, getTelecallOutcome, getTelecallExclusionStatus, isAgentUnassigned, isAgentContactable } from "@/lib/telecallingCore.mjs";
import { recordTelecall, handoffTelecalledAgent } from "@/lib/telecallingService";
import { buildTelecallingActivityLists, followUpBucket, sortTelecallingList, telecallingTimeMs } from "@/lib/telecallingActivity.mjs";
import VoiceNoteTextarea from "@/components/engagement/VoiceNoteTextarea";
import { appendVoiceNote } from "@/lib/engagementVoiceText";
import { getPreferredTelecallingContact, getTelecallingContacts, getTelecallingContactSearchText, hasTelecallingPhone, telephoneHref, emailHref } from "@/lib/telecallingContacts.mjs";
import {
  buildTelecallerHandoverMessage,
  buildTelecallerHandoverWhatsAppUrl,
  canPrepareHandoverWhatsApp
} from "@/lib/telecallingWhatsApp.mjs";

const nameOf = agent => agent.agencyName || agent.name || agent.agentName || "Unnamed travel agent";
const displayDate = time => {
  if (!time) return "Never";
  const value = time?.toDate?.() || new Date(time);
  return Number.isFinite(value.getTime()) ? value.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
};
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";

export default function TelecallingWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const [agents, setAgents] = useState([]);
  const [agentOwner, setAgentOwner] = useState("");
  const [executives, setExecutives] = useState([]);
  const [myHandovers, setMyHandovers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [handoffNotice, setHandoffNotice] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [saveNotice, setSaveNotice] = useState("");
  const [calledAgentIds, setCalledAgentIds] = useState([]);
  const [historyOwner, setHistoryOwner] = useState("");
  const [activityError, setActivityError] = useState("");
  const [followUpScope, setFollowUpScope] = useState("all");
  const [now, setNow] = useState(() => new Date());
  const [phoneFilter, setPhoneFilter] = useState("with_phone");
  const [view, setView] = useState("queue");
  const [activeId, setActiveId] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(50);
  const [queueLimit, setQueueLimit] = useState(200);
  const [queuePartial, setQueuePartial] = useState(true);
  const [saving, setSaving] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [form, setForm] = useState({ spocIndex: "0", outcome: "", summary: "", followUpAt: "", assigneeUid: "", reason: "" });
  const mayCall = canAccess(user, "telecalling.call");
  const mayAssign = canAccess(user, "telecalling.assign");
  const mayView = canAccess(user, "telecalling.view");
  const maySeeAdminAgentDetail = canAccessAdminModule(user, "travel_agents");
  const isTelecaller = resolveUserRole(user) === "telecaller";

  const adminView = ["admin", "super_admin", "manager"].includes(resolveUserRole(user));
  const historyKey = ["called", "excluded"].includes(view) || (view === "interested" && !adminView) ? JSON.stringify(historyOwner === user?.uid ? [...calledAgentIds].sort() : []) : "[]";
  useEffect(() => {
    setAgents([]); setActiveId(""); setQueueLimit(200);
  }, [user?.uid, mayView]);
  useEffect(() => {
    setAgents([]); setAgentOwner(""); setLoading(true); setError("");
    if (authLoading || !mayView || !user?.uid) return;
    const base = collection(db, "travelAgents");
    const plan = telecallingQueryPlan({ view, uid: user.uid, adminView, isTelecaller, calledAgentIds: JSON.parse(historyKey) });
    const buckets = new Map();
    let active = true;
    let failed = false;
    const stops = plan.map((part, i) => {
      const project = createSnapshotRows();
      const q = part.queue ? query(base, orderBy(documentId()), ...(queueLimit ? [limit(queueLimit)] : [])) : part.ids ? query(base, where(documentId(), "in", part.ids)) : part.order ? query(base, orderBy(part.order)) : query(base, where(part.field, part.op, part.value));
      return onSnapshot(q, snapshot => {
        if (!active || failed) return;
        buckets.set(i, project(snapshot));
        if (part.queue) setQueuePartial(Boolean(queueLimit && snapshot.size >= queueLimit));
        if (buckets.size !== plan.length) return;
        const merged = new Map();
        for (const rows of buckets.values()) for (const row of rows) if (!row.deleted && !row.isDeleted) merged.set(row.id, row);
        setAgents([...merged.values()]); setAgentOwner(user.uid); setLoading(false);
      }, err => { if (active) { failed = true; setAgents([]); setError(err.message || "Travel Agent data unavailable."); setLoading(false); } });
    });
    return () => { active = false; stops.forEach(stop => stop()); };
  }, [authLoading, mayView, user?.uid, view, adminView, isTelecaller, historyKey, queueLimit]);
  useEffect(() => {
    setExecutives([]);
    if (authLoading || !mayView || !user?.uid) return;
    // Only active team members eligible for commercial handover are queried.
    const offUsers = onSnapshot(query(collection(db, "users"), where("role", "in", ["employee", "operation_executive"])), snapshot => {
      setExecutives(snapshot.docs.map(row => ({ ...row.data(), id: row.id }))
        .filter(row => row.active !== false)
        .sort((a,b) => String(a.name || a.email).localeCompare(String(b.name || b.email))));
    }, err => setError(`Team directory: ${err.message || "Could not load team members."}`));
    return () => offUsers();
  }, [authLoading, mayView, user?.uid]);

  useEffect(() => {
    setMyHandovers([]);
    if (authLoading || !isTelecaller || !user?.uid) return;
    // Only the telecaller-created audit records are visible to this user.
    return onSnapshot(query(collection(db, "travelAgentAssignments"), where("assignedByUid", "==", user.uid)), snap => {
      setMyHandovers(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(isTelecallingHandoff));
    }, err => console.warn("Telecaller handover status unavailable:", err?.message || err));
  }, [authLoading, isTelecaller, user?.uid]);

  // My Calls includes earlier calls, not only the user's most recent call for
  // an agent. A query on the user's existing engagement records needs no new
  // collection or composite index. If rules deny it, show an honest warning
  // and fall back to the agent's last-caller snapshot.
  useEffect(() => {
    setCalledAgentIds([]);
    setHistoryOwner(user?.uid || "");
    setActivityError("");
    if (authLoading || !mayView || !user?.uid) return;
    const base = collection(db, "engagements");
    const owner = where("createdByUid", "==", user.uid);
    const receive = snap => {
      setCalledAgentIds([...new Set(snap.docs.map(d => d.data())
        .filter(row => row.source === "telecalling" && row.agentId)
        .map(row => String(row.agentId)))]);
      setActivityError("");
    };
    const fail = err => setActivityError(`Full My Calls history is unavailable (${err?.code || "permission error"}). Showing agents where you are the last caller. Ask Admin to verify read access to your own Engagement records.`);
    let active = true;
    let fallback = () => {};
    const primary = onSnapshot(query(base, owner, where("source", "==", "telecalling")), snap => { if (active) receive(snap); }, () => {
      if (active) fallback = onSnapshot(query(base, owner), snap => { if (active) receive(snap); }, err => { if (active) fail(err); });
    });
    return () => { active = false; primary(); fallback(); };
  }, [authLoading, mayView, user?.uid]);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const activity = useMemo(() => buildTelecallingActivityLists({
    agents, userUid: user?.uid, calledAgentIds: historyOwner === user?.uid ? calledAgentIds : [],
    adminView
  }), [agents, user?.uid, calledAgentIds, historyOwner, adminView]);
  const { queue, called, followups, interested, excluded } = activity;
  const handed = useMemo(() => agents.filter(a =>
    !isAgentUnassigned(a) && !!a.telecallerHandoffByUid &&
    (!isTelecaller || a.telecallerHandoffByUid === user?.uid)
  ), [agents, isTelecaller, user?.uid]);
  const source = ({ queue, called, followups, interested, handed, excluded })[view] || queue;
  const contactIndex = useMemo(() => new Map(source.map(a => { const hasPhone = hasTelecallingPhone(a); return [a.id, { hasPhone, searchText: getTelecallingContactSearchText(a) }]; })), [source]);
  const withPhoneCount = useMemo(() => [...contactIndex.values()].filter(row => row.hasPhone).length, [contactIndex]);
  const filtered = useMemo(() => sortTelecallingList(source.filter(a => {
    const hasPhone = contactIndex.get(a.id).hasPhone;
    const phoneMatch = phoneFilter === "all" || (phoneFilter === "with_phone" ? hasPhone : !hasPhone);
    const dueMatch = view !== "followups" || followUpScope === "all" || followUpBucket(a, now) === followUpScope;
    return phoneMatch && dueMatch && contactIndex.get(a.id).searchText.includes(deferredSearch.trim().toLowerCase());
  }), view), [source, contactIndex, deferredSearch, phoneFilter, view, followUpScope, now]);

  useEffect(() => { setVisibleLimit(50); }, [search, phoneFilter, followUpScope]);
  const switchView = next => {
    setView(next);
    setVisibleLimit(50);
    setActiveId("");
    setFollowUpScope("all");
    // All scheduled actions remain visible even when a number was removed.
    setPhoneFilter(["followups", "called", "excluded"].includes(next) ? "all" : "with_phone");
  };
  const agentsById = useMemo(() => new Map(agents.map(row => [row.id, row])), [agents]);
  const agent = agentsById.get(activeId);
  const agentContacts = agent ? getTelecallingContacts(agent) : [];
  const preferredContact = agent ? getPreferredTelecallingContact(agent) : {};
  const selectedSpoc = agent?.spocs?.[Number(form.spocIndex)] || {};
  const selectedContact = agentContacts.find(contact => contact.kind === "person" && contact.index === Number(form.spocIndex)) || preferredContact;
  const handoverPhone = selectedSpoc.whatsapp || selectedContact.phone || preferredContact.phone || agent?.whatsappNumber || "";
  const canPrepareMessage = view === "handed" && agent && canPrepareHandoverWhatsApp(agent) &&
    (!isTelecaller || agent.telecallerHandoffByUid === user?.uid);
  const handoverMessage = canPrepareMessage ? buildTelecallerHandoverMessage({
    contactName: selectedContact.kind === "agency" && selectedContact.name === "Agency / office" ? "Travel Partner" : (selectedContact.name || "Travel Partner"),
    managerName: agent.assignedToName
  }) : "";
  const whatsappUrl = canPrepareMessage ? buildTelecallerHandoverWhatsAppUrl({ mobile: handoverPhone, message: handoverMessage }) : "";
  const countFor = (key, count) => view === key && !loading && !error ? ((key === "queue" && queuePartial) || (["called", "excluded", "interested"].includes(key) && activityError) ? `${count}+` : count) : "—";
  const qualified = interested.length;
  const untouched = queue.filter(a => !a.telecallerLastCallAt).length;
  const dueNow = followups.filter(a => (telecallingTimeMs(a.telecallerFollowUpAt) ?? Infinity) <= now.getTime()).length;
  const followUpCounts = {
    overdue: followups.filter(a => followUpBucket(a, now) === "overdue").length,
    today: followups.filter(a => followUpBucket(a, now) === "today").length,
    upcoming: followups.filter(a => followUpBucket(a, now) === "upcoming").length
  };

  const chooseAgent = id => {
    setActiveId(id);
    setError("");
    setHandoffNotice("");
    setCopyNotice("");
    const row = agentsById.get(id);
    const contact = getPreferredTelecallingContact(row);
    const preferredIndex = contact.kind === "person" ? contact.index : (row?.spocs?.findIndex(spoc => spoc.isPrimary) ?? -1);
    setForm({ spocIndex: String(Math.max(preferredIndex, 0)), outcome: "", summary: "", followUpAt: "", assigneeUid: "", reason: "" });
  };

  const saveCall = async event => {
    event.preventDefault(); if (!agent || saving || voiceBusy) return;
    setSaving(true); setError("");
    try {
      const savedOutcome = form.outcome;
      const savedFollowUp = form.followUpAt;
      await recordTelecall({ agentId: agent.id, spocIndex: Number(form.spocIndex), outcome: savedOutcome, summary: form.summary, followUpAt: savedFollowUp, user });
      setCalledAgentIds(ids => [...new Set([...ids, String(agent.id)])]);
      setForm(prev => ({ ...prev, outcome: "", summary: "", followUpAt: "" }));
      if (savedFollowUp || (["no_answer", "busy", "switched_off"].includes(savedOutcome) && telecallingTimeMs(agent.telecallerFollowUpAt) != null)) {
        switchView("followups");
        setSaveNotice(savedFollowUp
          ? "Call saved. The scheduled follow-up is in Follow-ups. The agent remains unassigned until you complete a handover."
          : "Call saved. The previous follow-up remains scheduled because the call did not connect. Open Follow-ups to reschedule the next attempt.");
      } else if (getTelecallExclusionStatus(savedOutcome)) {
        switchView("excluded");
        setSaveNotice("Call saved. This agent is excluded from further Telecalling. Invalid details require Admin correction; a shut-down business remains preserved for historical records.");
      } else if (savedOutcome === "interested") {
        switchView("interested");
        setSaveNotice("Interested call saved. The agent is in Interested - Pending Assignment and My Calls.");
      } else {
        switchView("called");
        setSaveNotice("Call saved under My Calls. The agent remains unassigned and can be called again.");
      }
      setActiveId(agent.id);
    } catch (err) { setError(err.message || "Call could not be saved."); }
    finally { setSaving(false); }
  };
  const handoff = async event => {
    event.preventDefault(); if (!agent || saving) return;
    if (!window.confirm(`Assign ${nameOf(agent)} to the selected team member? This changes the relationship owner.`)) return;
    setSaving(true); setError("");
    try {
      await handoffTelecalledAgent({ agentId: agent.id, assigneeUid: form.assigneeUid, reason: form.reason, user });
      switchView("handed");
      setActiveId(agent.id);
      setSaveNotice("");
      setHandoffNotice("Agent assigned successfully. The executive now has a new notification in My Handoffs. Review the separate WhatsApp introduction for the travel agent.");
      setCopyNotice("");
    } catch (err) { setError(err.message || "Could not assign travel agent."); }
    finally { setSaving(false); }
  };

  const copyMessage = async () => {
    if (!handoverMessage) return;
    try {
      await navigator.clipboard.writeText(handoverMessage);
      setCopyNotice("Message copied. Paste it into your WhatsApp conversation.");
    } catch {
      setCopyNotice("Copy unavailable. Select and copy the message from the preview below.");
    }
  };

  if (authLoading || (mayView && agentOwner !== user?.uid && !error)) return <div className="p-8 text-sm text-slate-500">Loading workspace...</div>;
  if (!mayView) return <div className="p-8 text-sm text-red-700">Telecalling access is not enabled for this role.</div>;
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 pb-16 pt-5 sm:px-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-blue-700">Relationship Activation</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-950">Telecalling Workspace</h1>
        <p className="mt-1 text-sm text-slate-600">Call unassigned agents, keep your own call history and scheduled follow-ups visible, and hand interested partners to a Relationship Executive.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label:"Awaiting contact / handover", value:countFor("queue", queue.length), icon:PhoneCall },
          { label:"Never called", value:countFor("queue", untouched), icon:Clock3 },
          { label:"Interested - ready to hand over", value:countFor("interested", qualified), icon:UserRoundCheck },
          { label:"Handed over", value:countFor("handed", handed.length), icon:CheckCircle2 },
          { label:"Follow-ups due now", value:countFor("followups", dueNow), icon:Clock3 }
        ].map(k => <div key={k.label} className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm"><k.icon size={18} className="text-blue-700"/><div className="mt-2 text-2xl font-bold text-slate-900">{k.value}</div><p className="mt-1 text-xs text-slate-500">{k.label}</p></div>)}
      </div>

      {error && <div role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle size={17}/>{error}</div>}
      {handoffNotice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{handoffNotice}</div>}
      {saveNotice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{saveNotice}</div>}
      {activityError && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{activityError}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <nav className="flex flex-wrap gap-2" aria-label="Telecalling activity views">
              {[
                ["queue", "Call queue", queue.length],
                ["called", "My Calls", called.length],
                ["followups", "Follow-ups", followups.length],
                ["interested", "Interested - Pending Assignment", interested.length],
                ["handed", "Handed over", handed.length],
                ["excluded", "Excluded", excluded.length]
              ].map(([key, label, count]) => <button key={key} type="button" onClick={() => switchView(key)} aria-current={view === key ? "page" : undefined}
                className={`rounded-lg px-3 py-2 text-xs font-semibold sm:text-sm ${view === key ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{label} ({countFor(key, count)})</button>)}
            </nav>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="block text-xs font-semibold text-slate-600">Contact number
                <select aria-label="Filter agents by contact number" className={`${inputClass} mt-1 sm:min-w-[185px]`} value={phoneFilter} onChange={e => { setPhoneFilter(e.target.value); setActiveId(""); }}>
                  <option value="with_phone">With phone number ({withPhoneCount})</option>
                  <option value="all">All agents ({source.length})</option>
                  <option value="missing_phone">Missing phone number ({source.length - withPhoneCount})</option>
                </select>
              </label>
              <label className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input aria-label="Search travel agents" className={`${inputClass} pl-9`} placeholder="Search agent, city or phone" value={search} onChange={e=>setSearch(e.target.value)} /></label>
            </div>
          </div>
          {view === "followups" && <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-blue-50/50 px-4 py-2" aria-label="Follow-up due date filters">
            {[["all", "All scheduled", followups.length], ["overdue", "Overdue", followUpCounts.overdue], ["today", "Due today", followUpCounts.today], ["upcoming", "Upcoming", followUpCounts.upcoming]]
              .map(([key, label, count]) => <button key={key} type="button" onClick={() => setFollowUpScope(key)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${followUpScope === key ? "bg-blue-700 text-white" : "border border-blue-100 bg-white text-blue-700"}`}>{label} ({count})</button>)}
          </div>}
          {view === "queue" && queuePartial && <div className="border-b bg-amber-50 p-3 text-xs text-amber-900">Queue search, priority ordering and counts cover the loaded records only. Follow-ups and My Calls have independent queries. <button type="button" disabled={loading || !!error} className="underline mr-3" onClick={() => setQueueLimit(n => n + 200)}>Load 200 more</button><button type="button" disabled={loading || !!error} className="underline" onClick={() => setQueueLimit(0)}>Search complete queue</button></div>}
          <p className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-600" role="status">Showing {filtered.length} of {source.length} agents · {withPhoneCount} with a saved callable number{view === "followups" ? " · Select a due agent to record the next call or reschedule" : ""}</p>
          <div className="max-h-[70vh] overflow-y-auto" aria-label="Telecalling agent list">
            {loading ? <div className="p-8 text-sm text-slate-500">Loading agents...</div> : !filtered.length ? <div className="p-8 text-sm text-slate-500">{phoneFilter === "with_phone" ? "No agents with a saved callable number match your search. Choose All agents or Missing phone number to review the other records." : phoneFilter === "missing_phone" ? "No agents missing a phone number match your search." : "No matching agents."}</div> : filtered.slice(0, visibleLimit).map(item => {
              const contact = getPreferredTelecallingContact(item);
              const contactCount = getTelecallingContacts(item).length;
              const location = item.city || item.address?.city || "—";
              const phoneLink = isAgentContactable(item) ? telephoneHref(contact.phone) : "";
              const emailLink = emailHref(contact.email);
              const dueStatus = view === "followups" ? followUpBucket(item, now) : "none";
              return <div key={item.id} className={`border-b border-slate-100 p-4 transition hover:bg-blue-50 ${activeId === item.id ? "bg-blue-50" : "bg-white"}`}>
                <button type="button" onClick={()=>chooseAgent(item.id)} aria-label={`View contact details for ${nameOf(item)}`} className="w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{nameOf(item)}</p>
                      <p className="mt-1 text-xs text-slate-500">{location} · {item.agentCode || "Travel agent"}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${item.telecallerQualification === "qualified" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{!isAgentUnassigned(item) ? "Assigned" : dueStatus === "overdue" ? "Overdue" : dueStatus === "today" ? "Due today" : dueStatus === "upcoming" ? "Upcoming" : getTelecallExclusionStatus(item.telecallerLastOutcome) ? "Excluded" : item.telecallerQualification === "qualified" ? "Interested" : "Unassigned"}</span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-800">Contact: {contact.name || "Not recorded"}{contactCount > 1 ? ` · ${contactCount} contact options` : ""}</p>
                  <p className="mt-1 text-sm text-slate-700">Phone: <span className="font-semibold text-slate-900">{contact.phone || "Not recorded"}</span>{contact.kind === "agency" ? " · Agency / office" : contact.kind === "extra" ? " · Additional contact" : ""}</p>
                  {contact.email && <p className="mt-1 break-all text-xs text-slate-600">Email: {contact.email}</p>}
                  <p className="mt-2 text-xs text-slate-500">{item.telecallerLastOutcome ? `Last call: ${getTelecallOutcome(item.telecallerLastOutcome)?.label || item.telecallerLastOutcome}` : "Not contacted"} · {displayDate(item.telecallerLastCallAt)}{telecallingTimeMs(item.telecallerFollowUpAt) != null ? ` · Follow-up: ${new Date(telecallingTimeMs(item.telecallerFollowUpAt)).toLocaleString("en-IN", {day:"2-digit",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"})}` : ""}</p>
                  {(["followups", "called", "interested", "excluded"].includes(view)) && item.telecallerLastSummary && <p className="mt-1 line-clamp-2 text-xs text-slate-600">Last note: {item.telecallerLastSummary}</p>}
                  {!isAgentUnassigned(item) && <p className="mt-1 text-xs font-medium text-blue-700">Assigned to {item.assignedToName || item.assignedToEmail || "team member"}{isTelecaller && (() => { const related = myHandovers.find(h => h.agentId === item.id); return related ? ` · ${handoffStatus(related) === "contacted" ? "First contact completed" : handoffStatus(related) === "accepted" ? "Accepted by executive" : "New assignment sent"}` : ""; })()}</p>}
                </button>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {phoneLink ? <a href={phoneLink} aria-label={`Call ${nameOf(item)} at ${contact.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"><PhoneCall size={14}/> Call {contact.phone}</a> : <span className="text-xs text-slate-500">{!isAgentContactable(item) ? "Calling restricted by agent status" : "No valid phone number saved"}</span>}
                  {emailLink && <a href={emailLink} aria-label={`Email ${contact.name || nameOf(item)}`} className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Email contact</a>}
                  {contactCount > 1 && <button type="button" onClick={()=>chooseAgent(item.id)} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-700 hover:underline">View all contacts</button>}
                </div>
              </div>;
            })}
          </div>
          {filtered.length > visibleLimit && <button type="button" onClick={() => setVisibleLimit(current => current + 50)} className="w-full border-t border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50">Load next 50 visible agents ({Math.min(visibleLimit, filtered.length)} / {filtered.length})</button>}
        </section>

        <aside className="self-start rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:sticky xl:top-24">
          {!agent ? <div className="py-10 text-center text-sm text-slate-500">Select a travel agent to log a call or hand over the relationship.</div> : <div className="space-y-5">
            <div>
              <h2 className="font-semibold text-slate-900">{nameOf(agent)}</h2>
              <p className="text-xs text-slate-500">{agent.agentCode || "Travel agent"} · {agent.city || agent.address?.city || "Location not recorded"}</p>
              {maySeeAdminAgentDetail && <Link href={`/admin/travel-agents/${agent.id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">Agent record <ExternalLink size={13}/></Link>}
            </div>
            <section className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/40 p-3" aria-label="Travel agent contact details">
              <h3 className="text-sm font-semibold text-slate-900">Contact details</h3>
              {!agentContacts.length ? <p className="text-xs text-amber-800">No contact name, phone or email is recorded. Update the Travel Agent Master.</p> : agentContacts.map(contact => <div key={contact.key} className="rounded-lg border border-slate-100 bg-white p-3">
                <p className="text-sm font-semibold text-slate-900">{contact.name || `Contact ${contact.index + 1}`}{contact.isPrimary ? <span className="ml-2 text-xs font-normal text-blue-700">Primary SPOC</span> : contact.kind === "agency" ? <span className="ml-2 text-xs font-normal text-slate-500">General contact</span> : null}</p>
                {contact.designation && contact.kind === "person" && <p className="mt-0.5 text-xs text-slate-500">{contact.designation}</p>}
                {contact.phones?.length ? contact.phones.map((phone, index) => <p key={`${contact.key}-phone-${index}`} className="mt-1 text-sm text-slate-700">{index ? "Other phone" : "Phone"}: {telephoneHref(phone) && isAgentContactable(agent) ? <a className="font-semibold text-blue-700 underline" href={telephoneHref(phone)}>{phone}</a> : <span>{phone}</span>}</p>) : <p className="mt-1 text-sm text-slate-700">Phone: Not recorded</p>}
                {contact.email && <p className="mt-1 break-all text-xs text-slate-700">Email: {emailHref(contact.email) ? <a className="text-blue-700 underline" href={emailHref(contact.email)}>{contact.email}</a> : contact.email}</p>}
              </div>)}
            </section>
            {!isAgentUnassigned(agent) ? <div className="space-y-4">
              <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Assigned to <b>{agent.assignedToName || "team member"}</b>. The Relationship Executive will handle ongoing enquiries and follow-ups.</div>
              {view === "handed" && canPrepareMessage ? <section className="space-y-3 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3" aria-label="WhatsApp handover message">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900"><MessageCircle size={17}/> WhatsApp relationship handover</div>
                <p className="text-xs text-slate-600">Review the message and choose the correct contact before opening WhatsApp.</p>
                {agent.spocs?.length > 1 && <label className="block text-xs font-medium text-slate-600">Send to contact<select className={`${inputClass} mt-1`} value={form.spocIndex} onChange={e => { setForm(prev => ({ ...prev, spocIndex: e.target.value })); setCopyNotice(""); }}>
                  {agent.spocs.map((spoc, i) => <option key={i} value={String(i)}>{spoc.name || `Contact ${i + 1}`} - {spoc.whatsapp || spoc.mobile || spoc.phone || spoc.mobileNumber || "Number missing"}</option>)}
                </select></label>}
                <p className="text-xs text-slate-600">WhatsApp: {handoverPhone || "Number missing"}</p>
                <div className="whitespace-pre-wrap rounded-lg border border-emerald-100 bg-white p-3 text-xs leading-5 text-slate-800">{handoverMessage}</div>
                {whatsappUrl ? <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={`${buttonClass} w-full`}><MessageCircle size={16}/> Open WhatsApp to send</a> : <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Valid WhatsApp number missing. Update the contact before sending.</p>}
                <button type="button" onClick={copyMessage} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Copy size={15}/> Copy message</button>
                {copyNotice && <p role="status" className="text-xs text-slate-600">{copyNotice}</p>}
                <p className="text-xs text-slate-500">This opens a prefilled WhatsApp chat. Press Send in WhatsApp. Opening the chat does not mean the message was sent.</p>
              </section> : view === "handed" ? <p className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs text-amber-900">WhatsApp handover is unavailable: confirm the assignment, the Relationship Manager's name and the agent's WhatsApp preference.</p> : null}
            </div> : <>
              {mayCall && isAgentContactable(agent) && <form onSubmit={saveCall} className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Record call</h3>
                {agent.spocs?.length > 1 && <label className="block text-xs font-medium text-slate-600">Contact person<select className={`${inputClass} mt-1`} value={form.spocIndex} onChange={e=>setForm({...form,spocIndex:e.target.value})}>{agent.spocs.map((s,i)=><option key={i} value={String(i)}>{s.name || `Contact ${i+1}`}</option>)}</select></label>}
                <label className="block text-xs font-medium text-slate-600">Call outcome<select required className={`${inputClass} mt-1`} value={form.outcome} onChange={e=>setForm({...form,outcome:e.target.value,followUpAt:getTelecallExclusionStatus(e.target.value)?"":form.followUpAt})}><option value="">Select outcome</option>{TELECALL_OUTCOMES.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                <div><label className="block text-xs font-medium text-slate-600">Discussion summary (English, Hindi or Marathi voice supported)</label>
                  <VoiceNoteTextarea value={form.summary} disabled={saving}
                    onChange={text=>setForm(prev=>({...prev,summary:text}))}
                    onAppend={text=>setForm(prev=>({...prev,summary:appendVoiceNote(prev.summary,text)}))}
                    onBusyChange={setVoiceBusy}
                    placeholder="What did the agent say? Destination interest, requirements, objections..." />
                </div>
                <label className="block text-xs font-medium text-slate-600">Next follow-up date and time {form.outcome === "follow_up" ? "(required)" : "(optional)"}<input type="datetime-local" required={form.outcome === "follow_up"} disabled={Boolean(getTelecallExclusionStatus(form.outcome))} className={`${inputClass} mt-1`} value={form.followUpAt} onChange={e=>setForm({...form,followUpAt:e.target.value})}/></label>
                <p className="text-xs leading-5 text-slate-500">Saving a dated call adds it to Follow-ups, even without assignment. A subsequent connected call without a new date closes the earlier reminder; no answer or busy without a new date keeps the existing reminder.</p>
                <button disabled={saving || voiceBusy} className={`${buttonClass} w-full`} type="submit">{saving?<Loader2 size={16} className="animate-spin"/>:<PhoneCall size={16}/>} Save call</button>
              </form>}
              {mayAssign && isAgentContactable(agent) && <form onSubmit={handoff} className="space-y-3 border-t border-slate-100 pt-4"><h3 className="text-sm font-semibold text-slate-900">Handover to team</h3><p className="text-xs text-slate-500">Available after a successful connected call with an interested agent. Existing assignments cannot be overwritten here.</p><label className="block text-xs font-medium text-slate-600">Relationship / Lead Executive<select className={`${inputClass} mt-1`} required value={form.assigneeUid} onChange={e=>setForm({...form,assigneeUid:e.target.value})}><option value="">Select team member</option>{executives.map(u=><option key={u.id} value={u.id}>{u.name || u.displayName || u.email}</option>)}</select></label><label className="block text-xs font-medium text-slate-600">Handover note<input className={`${inputClass} mt-1`} required value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} placeholder="Interested in Dubai, follow up next week" /></label><button disabled={saving || agent.telecallerQualification !== "qualified" || !executives.length} className={`${buttonClass} w-full`} type="submit"><UserRoundCheck size={16}/> Assign qualified agent</button></form>}
              {!isAgentContactable(agent) && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">This agent is excluded from further Telecalling. The saved call remains visible in My Calls and Excluded for audit.</p>}
            </>}
          </div>}
        </aside>
      </div>
    </main>
  );
}
