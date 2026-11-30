"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  documentId,
  limit,
  orderBy,
  query,
  startAfter,
  serverTimestamp,
  updateDoc
} from "firebase/firestore";
import {
  Loader2,
  Mail,
  MessageCircle,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { db } from "@/lib/firebase";
import { getTravelAgentStatusMeta, normalizeTravelAgentStatus } from "@/lib/travelAgentStatus";
import { getTravelAgentPotentialMeta, normalizeTravelAgentPotential } from "@/lib/travelAgentPotential";
import { buildLocationOptions, getTravelAgentLocationParts, matchesLocation, formatLocationParts } from "@/lib/locationFilters";
import {
  getMembersForTeam,
  resolveDirectoryIdentity,
  teamMatchesScope
} from "@/lib/teamDirectory";
import { useAuth } from "@/hooks/useAuth";
import { useAdminScope } from "@/components/admin/AdminScopeProvider";
import { matchesAdminDateScope } from "@/lib/adminScope";
import AdminGuard from "@/components/AdminGuard";
import { canAccess, canAccessRecord } from "@/lib/rolePermissions";
import { isAssignedAgentRecord } from "@/lib/agentAssignment.mjs";
import { getTelecallingContactSearchText, getPreferredTelecallingContact, hasTelecallingPhone } from "@/lib/telecallingContacts.mjs";

import TravelAgentFilterBar from "@/components/travel-agents/TravelAgentFilters";
import TravelAgentExportCSV from "@/components/travel-agents/TravelAgentExportCSV";
import TravelAgentImportCSV from "@/components/travel-agents/TravelAgentImportCSV";
import AgentSideDrawer from "@/components/travel-agents/AgentSideDrawer";
import AssignTravelAgentModal from "@/components/travel-agents/AssignTravelAgentModal";

import EmptyState from "@/components/ui/EmptyState";

const MAUChip = ({ label }) => (
  <span className="px-2 py-[2px] rounded-md text-[11px] bg-slate-100 text-slate-700">
    {label}
  </span>
);

const EngagementBadge = ({ status }) => (
  <span
    className={`px-2 py-[2px] rounded-md text-[11px] ${status.className}`}
  >
    {status.label}
  </span>
);

const StatusBadge = ({ status }) => {
  const meta = getTravelAgentStatusMeta(status);
  const toneClass = {
    green: "border-emerald-100 bg-emerald-50 text-emerald-700",
    amber: "border-amber-100 bg-amber-50 text-amber-700",
    red: "border-rose-100 bg-rose-50 text-rose-700",
    slate: "border-slate-200 bg-slate-100 text-slate-600"
  }[meta.tone] || "border-slate-200 bg-slate-100 text-slate-600";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium ${toneClass}`}
    >
      {meta.label}
    </span>
  );
};

const AssignmentBadge = ({ status }) => {
  const finalStatus = status || "Unassigned";

  const style =
    finalStatus === "Assigned"
      ? "bg-emerald-50 text-emerald-700"
      : finalStatus === "Reassigned"
        ? "bg-blue-50 text-blue-700"
        : finalStatus === "On Hold"
          ? "bg-slate-100 text-slate-600"
          : "bg-amber-50 text-amber-700";

  return (
    <span className={`rounded-md px-2 py-[2px] text-[11px] ${style}`}>
      {finalStatus}
    </span>
  );
};

const PriorityBadge = ({ priority }) => {
  const finalPriority = priority || "Medium";

  const style =
    finalPriority === "Critical"
      ? "bg-red-50 text-red-700"
      : finalPriority === "High"
        ? "bg-orange-50 text-orange-700"
        : finalPriority === "Low"
          ? "bg-slate-100 text-slate-600"
          : "bg-blue-50 text-blue-700";

  return (
    <span className={`rounded-md px-2 py-[2px] text-[11px] ${style}`}>
      {finalPriority}
    </span>
  );
};

const CategoryBadge = ({ category }) => {
  const value = category || "B";

  const style =
    value === "A+"
      ? "bg-purple-50 text-purple-700"
      : value === "A"
        ? "bg-emerald-50 text-emerald-700"
        : value === "C"
          ? "bg-slate-100 text-slate-600"
          : "bg-blue-50 text-blue-700";

  return (
    <span className={`rounded-md px-2 py-[2px] text-[11px] ${style}`}>
      {value}
    </span>
  );
};

const PotentialBadge = ({ agent }) => {
  const meta = getTravelAgentPotentialMeta(agent);
  const style =
    meta.tone === "emerald" ? "bg-emerald-50 text-emerald-700" :
    meta.tone === "blue" ? "bg-blue-50 text-blue-700" :
    meta.tone === "amber" ? "bg-amber-50 text-amber-700" :
    meta.tone === "rose" ? "bg-rose-50 text-rose-700" :
    "bg-slate-100 text-slate-600";
  return <span className={`rounded-md px-2 py-[2px] text-[11px] font-semibold ${style}`}>{meta.label}</span>;
};

const RiskBadge = ({ risk }) => {
  const value = risk || "Low";

  const style =
    value === "High"
      ? "bg-red-50 text-red-700"
      : value === "Medium"
        ? "bg-amber-50 text-amber-700"
        : "bg-emerald-50 text-emerald-700";

  return (
    <span className={`rounded-md px-2 py-[2px] text-[11px] ${style}`}>
      {value} Risk
    </span>
  );
};

const SortButton = ({ label, sortKey, sort, setSort }) => {
  const active = sort.key === sortKey;
  const nextDirection =
    active && sort.direction === "asc" ? "desc" : "asc";

  return (
    <button
      type="button"
      onClick={() =>
        setSort({
          key: sortKey,
          direction: nextDirection
        })
      }
      className="inline-flex items-center gap-1 hover:text-gray-800"
    >
      {label}
      <span className="text-[10px] text-gray-400">
        {active ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}
      </span>
    </button>
  );
};

const normalizeRole = value =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

const normalizeText = value =>
  String(value || "")
    .trim()
    .toLowerCase();

const isUserSuperAdmin = user => {
  if (!user) return false;

  const possibleRoles = [
    user.role,
    user.userRole,
    user.type,
    user.claims?.role,
    user.customClaims?.role,
    user.profile?.role,
    user.dbUser?.role
  ];

  return (
    user.isSuperAdmin === true ||
    user.superAdmin === true ||
    user.claims?.super_admin === true ||
    user.customClaims?.super_admin === true ||
    possibleRoles.some(role => normalizeRole(role) === "super_admin")
  );
};

const toDate = value => {
  if (!value) return null;

  if (typeof value?.toDate === "function") {
    return value.toDate();
  }

  if (typeof value === "number") {
    return new Date(value);
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (value?.seconds) {
    return new Date(value.seconds * 1000);
  }

  return null;
};

const getDaysSince = date => {
  if (!date) return null;

  const diffMs = new Date().getTime() - date.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
};

const getAgentCreatedDate = agent =>
  toDate(agent?.createdAt || agent?.createdOn || agent?.created_at);

const getNextContactDate = agent =>
  toDate(
    agent?.nextFollowUpAt ||
      agent?.nextActionDueAt ||
      agent?.followUpDate ||
      agent?.nextFollowUpDate ||
      agent?.nextActionDate ||
      agent?.nextContactAt
  );

const isSameLocalDay = (a, b) =>
  Boolean(
    a &&
      b &&
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
  );

const formatRelativeDate = date => {
  if (!date) return "No engagement";

  const days = getDaysSince(date);

  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;

  const months = Math.floor(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
};

const formatCommunicationDate = date => {
  if (!date) return "No communication";

  const days = getDaysSince(date);

  const time = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit"
  });

  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
};

const getLastCommunication = agent => {
  const date = toDate(
    agent.lastCommunicationAt ||
    agent.communicationSentAt ||
    agent.lastCommunicationCreatedAt
  );

  const channel =
    agent.lastCommunicationChannel ||
    agent.communicationChannel ||
    "";

  const templateName =
    agent.lastCommunicationTemplateName ||
    agent.lastTemplateName ||
    "";

  const byName =
    agent.lastCommunicationSentByName ||
    agent.lastCommunicationByName ||
    "";

  const subject =
    agent.lastCommunicationSubject ||
    "";

  const status =
    agent.lastCommunicationStatus ||
    agent.lastCommunicationSendStatus ||
    "";

  const assetCount = Number(agent.lastCommunicationAssetCount || 0);

  return {
    date,
    channel,
    templateName,
    byName,
    subject,
    status,
    assetCount,
    engagementId: agent.lastCommunicationEngagementId || ""
  };
};

const getCommunicationLabel = channel => {
  const value = normalizeText(channel);

  if (value === "email") return "Email";
  if (value === "whatsapp") return "WhatsApp";

  return "Communication";
};

const getCommunicationTone = channel => {
  const value = normalizeText(channel);

  if (value === "email") {
    return "border-blue-100 bg-blue-50 text-blue-700";
  }

  if (value === "whatsapp") {
    return "border-emerald-100 bg-emerald-50 text-emerald-700";
  }

  return "border-slate-200 bg-slate-50 text-slate-600";
};

const CommunicationIcon = ({ channel }) => {
  const value = normalizeText(channel);

  if (value === "email") {
    return <Mail className="h-3.5 w-3.5" />;
  }

  if (value === "whatsapp") {
    return <MessageCircle className="h-3.5 w-3.5" />;
  }

  return <Send className="h-3.5 w-3.5" />;
};

const LastCommunicationMini = ({ agent }) => {
  const communication = getLastCommunication(agent);

  if (!communication.date && !communication.channel) {
    return (
      <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2">
        <p className="text-[11px] font-medium text-slate-400">
          No communication sent
        </p>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getCommunicationTone(
            communication.channel
          )}`}
        >
          <CommunicationIcon channel={communication.channel} />
          {getCommunicationLabel(communication.channel)}
        </span>

        <span className="text-[11px] text-slate-500">
          {formatCommunicationDate(communication.date)}
        </span>
      </div>

      {communication.templateName && (
        <p className="mt-1 max-w-[190px] truncate text-[11px] text-slate-600">
          Template: {communication.templateName}
        </p>
      )}

      {communication.byName && (
        <p className="mt-0.5 max-w-[190px] truncate text-[11px] text-slate-400">
          By {communication.byName}
        </p>
      )}
    </div>
  );
};

const LastCommunicationCard = ({ agent }) => {
  const communication = getLastCommunication(agent);

  if (!communication.date && !communication.channel) {
    return (
      <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3">
        <p className="text-[10px] uppercase tracking-wide text-slate-400">
          Last Communication
        </p>
        <p className="mt-1 text-xs font-medium text-slate-500">
          No communication sent yet
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-slate-400">
            Last Communication
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getCommunicationTone(
                communication.channel
              )}`}
            >
              <CommunicationIcon channel={communication.channel} />
              {getCommunicationLabel(communication.channel)}
            </span>

            <span className="text-xs text-slate-500">
              {formatCommunicationDate(communication.date)}
            </span>
          </div>
        </div>
      </div>

      {communication.templateName && (
        <p className="mt-2 line-clamp-1 text-xs font-medium text-slate-700">
          Template: {communication.templateName}
        </p>
      )}

      {communication.subject && (
        <p className="mt-1 line-clamp-1 text-xs text-slate-500">
          Subject: {communication.subject}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
        {communication.byName && <span>By {communication.byName}</span>}

        {communication.assetCount > 0 && (
          <span>{communication.assetCount} asset shared</span>
        )}
      </div>
    </div>
  );
};

const getPrimarySpoc = agent =>
  agent.spocs?.find(x => x.isPrimary) || agent.spocs?.[0] || null;

const getAgentLocation = agent => {
  return (
    agent.city ||
    agent.location ||
    agent.officeCity ||
    agent.address?.city ||
    agent.billingAddress?.city ||
    agent.state ||
    "No city"
  );
};

const getAgentStatus = agent =>
  normalizeTravelAgentStatus(agent.status, agent.active);

const getLatestEngagement = agent => {
  if (Array.isArray(agent.engagements) && agent.engagements.length > 0) {
    const latest = [...agent.engagements]
      .map(item => ({
        ...item,
        parsedDate: toDate(
          item.engagedAt ||
          item.createdAt ||
          item.date ||
          item.followUpAt
        )
      }))
      .filter(item => item.parsedDate)
      .sort((a, b) => b.parsedDate.getTime() - a.parsedDate.getTime())[0];

    if (latest) {
      return {
        date: latest.parsedDate,
        type: latest.type || latest.mode || "Engagement",
        note: latest.note || latest.remarks || latest.summary || ""
      };
    }
  }

  const fallbackDate = toDate(
    agent.lastEngagementAt ||
    agent.lastContactedAt
  );

  return {
    date: fallbackDate,
    type: agent.lastEngagementType || agent.lastContactType || "Follow-up",
    note: agent.lastEngagementNote || agent.lastContactNote || ""
  };
};

const getEngagementStatus = agent => {
  const engagement = getLatestEngagement(agent);

  if (!engagement.date) {
    return {
      label: "No Contact",
      className: "bg-gray-100 text-gray-600"
    };
  }

  const days = getDaysSince(engagement.date);

  if (days <= 7) {
    return {
      label: "Fresh",
      className: "bg-emerald-50 text-emerald-700"
    };
  }

  if (days <= 30) {
    return {
      label: "Warm",
      className: "bg-amber-50 text-amber-700"
    };
  }

  return {
    label: "Follow-up",
    className: "bg-red-50 text-red-700"
  };
};

/* =========================
   ASSIGNMENT HELPERS
========================= */

const getAssignedUid = agent =>
  agent.assignedToUid || agent.accountManagerUid || "";

const getAssignedName = agent =>
  agent.assignedToName ||
  agent.assignedToEmail ||
  agent.assignedTo ||
  agent.accountManagerUid ||
  "";

const getAssignedTeam = agent =>
  agent.assignedTeam || agent.team || "";

const getAssignmentStatus = agent => {
  if (!isAssignedAgentRecord(agent)) return "Unassigned";
  const state = String(agent.assignmentStatus || "").trim().toLowerCase();
  return ["reassigned", "on hold", "on_hold"].includes(state) ? agent.assignmentStatus : "Assigned";
};

const getAssignmentPriority = agent =>
  agent.assignmentPriority || "Medium";

const getAgentCategory = agent =>
  agent.agentCategory || "B";

const getPaymentRisk = agent =>
  agent.paymentRisk || "Low";

export default function AdminTravelAgentsPage() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { scope, teamDirectory, userLookup: teamDirectoryLookup } = useAdminScope();

  const [agents, setAgents] = useState([]);
  const [destinations, setDestinations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const requestSeq = useRef(0);
  const cursorRef = useRef(null);
  const fetchBusy = useRef(false);
  const [hasMore, setHasMore] = useState(true);
  const [directoryError, setDirectoryError] = useState("");

  const [view, setView] = useState("table");
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [assignTarget, setAssignTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState({});

  const isSuperAdmin = isUserSuperAdmin(user);
  const canChangeAgentStatus = canAccess(user, "travel_agents.change_status");
  const canAssignAgents = canAccess(user, "travel_agents.assign");

  const [sort, setSort] = useState({
    key: "agencyName",
    direction: "asc"
  });

  const [filters, setFilters] = useState({
    search: "",
    createdBy: "all",
    potential: "all",
    status: "",
    contactStatus: "all",
    assignmentView: "all",
    phoneView: "all",
    state: "",
    city: "",
    subArea: "",
    createdRange: ""
  });
  const deferredSearch = useDeferredValue(filters.search);

  useEffect(() => {
    setFilters(prev => ({ ...prev, createdBy: "all" }));
  }, [scope.team]);

  useEffect(() => {
    const contactStatus = searchParams.get("contactStatus");
    const assignmentView = searchParams.get("assignmentView");
    const potential = searchParams.get("potential");
    const status = searchParams.get("status");
    const state = searchParams.get("state");
    const city = searchParams.get("city");
    const subArea = searchParams.get("subArea");
    const createdRange = searchParams.get("createdRange");

    if (!contactStatus && !assignmentView && !potential && !status && !state && !city && !subArea && !createdRange) return;
    setFilters(prev => ({
      ...prev,
      contactStatus: contactStatus || prev.contactStatus,
      assignmentView: assignmentView || prev.assignmentView,
      potential: potential || prev.potential,
      status: status || prev.status,
      state: state || prev.state,
      city: city || prev.city,
      subArea: subArea || prev.subArea,
      createdRange: createdRange || prev.createdRange
    }));
  }, [searchParams]);

  const setBusy = (agentId, action, value) => {
    setActionLoading(prev => ({
      ...prev,
      [`${agentId}-${action}`]: value
    }));
  };

  const isBusy = (agentId, action) =>
    actionLoading[`${agentId}-${action}`] === true;

  const loadBatch = useCallback(async (requestId, { all = false, reset = false } = {}) => {
    if (fetchBusy.current && !reset) return;
    fetchBusy.current = true;
    setLoadingMore(!reset);
    setDirectoryError("");
    try {
      let more = true;
      const collected = [];
      do {
        const parts = [orderBy(documentId()), limit(200)];
        if (cursorRef.current) parts.push(startAfter(cursorRef.current));
        const snapshot = await getDocs(query(collection(db, "travelAgents"), ...parts));
        if (requestSeq.current !== requestId) return;
        const rows = snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
        cursorRef.current = snapshot.docs.at(-1) || cursorRef.current;
        more = snapshot.size === 200;
        setHasMore(more);
        collected.push(...rows);
        if (!all || !more || collected.length >= 2000) {
          const batch = collected.splice(0);
          setAgents(previous => {
            const merged = new Map(previous.map(row => [row.id, row]));
            batch.forEach(row => merged.set(row.id, row));
            return [...merged.values()];
          });
        }
      } while (all && more && requestSeq.current === requestId);
    } catch (error) {
      if (requestSeq.current === requestId) {
        console.error("Travel Agent listing query failed:", error);
        setDirectoryError(error?.message || "Unable to load travel agents.");
        // A fresh reload is required after a failed full sync so no unpublished rows are skipped.
      }
    } finally {
      if (requestSeq.current === requestId) {
        fetchBusy.current = false;
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  const loadData = useCallback(async () => {
    const requestId = ++requestSeq.current;
    cursorRef.current = null;
    setLoading(true);
    setAgents([]);
    setHasMore(true);
    setCurrentPage(1);
    const destinationsPromise = getDocs(collection(db, "destinations")).catch(() => ({ docs: [] }));
    await loadBatch(requestId, { reset: true });
    const destSnap = await destinationsPromise;
    if (requestSeq.current === requestId) setDestinations(destSnap.docs.map(d => ({ id: d.id, name: d.data().name })));
  }, [loadBatch]);

  useEffect(() => {
    loadData();
    return () => { requestSeq.current += 1; fetchBusy.current = false; };
  }, [loadData]);

  const handleStatusChange = async agent => {
    if (!canAccessRecord(user, "travel_agents.change_status", agent, "travel_agent", { userLookup: teamDirectoryLookup })) return;

    const currentStatus = getAgentStatus(agent);
    const nextStatus = currentStatus === "active" ? "inactive" : "active";

    setBusy(agent.id, "status", true);

    try {
      await updateDoc(doc(db, "travelAgents", agent.id), {
        status: nextStatus,
        active: nextStatus === "active",
        updatedAt: serverTimestamp(),
        updatedByUid: user?.uid || "",
        updatedByName: user?.displayName || user?.email || ""
      });

      setAgents(prev =>
        prev.map(item =>
          item.id === agent.id
            ? {
              ...item,
              status: nextStatus,
              active: nextStatus === "active"
            }
            : item
        )
      );

      setSelectedAgent(prev =>
        prev?.id === agent.id
          ? {
            ...prev,
            status: nextStatus,
            active: nextStatus === "active"
          }
          : prev
      );
    } catch (error) {
      console.error(error);
      alert(error?.message || "Unable to update travel agent status.");
    } finally {
      setBusy(agent.id, "status", false);
    }
  };

  const handleDeleteAgent = async () => {
    if (!isSuperAdmin || !deleteTarget?.id) return;

    const agentId = deleteTarget.id;
    setBusy(agentId, "delete", true);

    try {
      await deleteDoc(doc(db, "travelAgents", agentId));

      setAgents(prev => prev.filter(agent => agent.id !== agentId));

      if (selectedAgent?.id === agentId) {
        setSelectedAgent(null);
      }

      setDeleteTarget(null);
    } catch (error) {
      console.error(error);
      alert(error?.message || "Unable to delete travel agent.");
    } finally {
      setBusy(agentId, "delete", false);
    }
  };

  const destinationMap = useMemo(() => {
    const map = {};

    destinations.forEach(d => {
      map[d.id] = d.name;
    });

    return map;
  }, [destinations]);

  const getAgentDestinations = useCallback(
    agent => {
      if (Array.isArray(agent.destinationIds)) {
        return agent.destinationIds.map((id, i) => ({
          id: id || `dest-${i}`,
          name: destinationMap[id] || id || "Unknown"
        }));
      }

      if (
        Array.isArray(agent.destinations) &&
        typeof agent.destinations[0] === "string"
      ) {
        return agent.destinations.map((id, i) => ({
          id: id || `dest-${i}`,
          name: destinationMap[id] || id || "Unknown"
        }));
      }

      if (
        Array.isArray(agent.destinations) &&
        typeof agent.destinations[0] === "object"
      ) {
        return agent.destinations.map((d, i) => ({
          id: d.id || d.name || `dest-${i}`,
          name:
            d.name ||
            destinationMap[d.id] ||
            d.id ||
            "Unknown"
        }));
      }

      return [];
    },
    [destinationMap]
  );

  const locationOptions = useMemo(
    () => buildLocationOptions(agents, getTravelAgentLocationParts, filters.state, filters.city),
    [agents, filters.state, filters.city]
  );

  const creatorOptions = useMemo(
    () => getMembersForTeam(teamDirectory, scope.team),
    [teamDirectory, scope.team]
  );

  const getCreatorIdentity = useCallback(
    agent =>
      resolveDirectoryIdentity(
        {
          uid: agent?.createdByUid || agent?.creatorUid || agent?.createdByUserId || "",
          email: agent?.createdByEmail || agent?.creatorEmail || "",
          name: agent?.createdByName || agent?.creatorName || ""
        },
        teamDirectoryLookup
      ),
    [teamDirectoryLookup]
  );

  // Avoid re-sorting an agent's nested engagement history on every keystroke.
  const engagementCache = useMemo(() => new Map(agents.map(agent => [agent.id, getLatestEngagement(agent)])), [agents]);
  const cachedEngagement = useCallback(agent => engagementCache.get(agent.id) || { date: null }, [engagementCache]);

  const filteredAgents = useMemo(() => {
    const today = new Date();

    return agents.filter(agent => {
      if (!canAccessRecord(user, "travel_agents.view", agent, "travel_agent", { userLookup: teamDirectoryLookup })) {
        return false;
      }

      const spoc = getPrimarySpoc(agent);
      const s = deferredSearch.trim().toLowerCase();
      const location = getAgentLocation(agent);
      const structuredLocation = getTravelAgentLocationParts(agent);
      const creator = getCreatorIdentity(agent);

      if (s && !getTelecallingContactSearchText(agent).includes(s) &&
          !location?.toLowerCase().includes(s) &&
          !String(creator.name || "").toLowerCase().includes(s)) return false;
      if (filters.assignmentView === "assigned" && !isAssignedAgentRecord(agent)) return false;
      if (filters.assignmentView === "unassigned" && isAssignedAgentRecord(agent)) return false;
      if (filters.phoneView === "with_phone" && !hasTelecallingPhone(agent)) return false;
      if (filters.phoneView === "without_phone" && hasTelecallingPhone(agent)) return false;

      if (scope.team !== "all" && !teamMatchesScope(creator.team, scope.team)) {
        return false;
      }

      if (filters.createdBy !== "all" && creator.key !== filters.createdBy) {
        return false;
      }

      if (filters.potential !== "all" && normalizeTravelAgentPotential(agent) !== filters.potential) {
        return false;
      }

      if (filters.status && getAgentStatus(agent) !== filters.status) {
        return false;
      }

      if (!matchesLocation(structuredLocation, filters)) {
        return false;
      }

      // Action Center deep-links use an explicit rolling 7-day creation window.
      // In that case do not also intersect it with the global creation-date scope,
      // otherwise the KPI and its drill-down can show different records.
      if (filters.createdRange !== "7d" && !matchesAdminDateScope(getAgentCreatedDate(agent), scope.dateRange, scope.dateFrom, scope.dateTo)) {
        return false;
      }

      if (filters.createdRange === "7d") {
        const createdAt = getAgentCreatedDate(agent);
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
        sevenDaysAgo.setHours(0, 0, 0, 0);
        if (!createdAt || createdAt < sevenDaysAgo) return false;
      }

      if (filters.contactStatus !== "all") {
        const engagement = cachedEngagement(agent);
        const nextContact = getNextContactDate(agent);
        const hasContact = Boolean(engagement.date);
        const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const endToday = new Date(startToday.getTime() + 86400000);

        if (filters.contactStatus === "never_contacted" && hasContact) return false;
        if (filters.contactStatus === "contacted" && !hasContact) return false;
        if (filters.contactStatus === "contacted_today" && !isSameLocalDay(engagement.date, today)) return false;
        if (filters.contactStatus === "follow_up_due") {
          if (!nextContact || nextContact < startToday || nextContact >= endToday) return false;
        }
        if (filters.contactStatus === "overdue") {
          const explicitOverdue = nextContact && nextContact < startToday;
          const staleWithoutDue = !nextContact && hasContact && getDaysSince(engagement.date) > 30;
          if (!explicitOverdue && !staleWithoutDue) return false;
        }
      }

      return true;
    });
  }, [agents, filters, deferredSearch, cachedEngagement, getCreatorIdentity, scope.team, scope.dateRange, scope.dateFrom, scope.dateTo, user, teamDirectoryLookup]);

  const sortedAgents = useMemo(() => {
    const normalize = value =>
      String(value || "").trim().toLowerCase();

    const priorityOrder = {
      Critical: 4,
      High: 3,
      Medium: 2,
      Low: 1
    };

    const getValue = agent => {
      const spoc = getPrimarySpoc(agent);
      const engagement = cachedEngagement(agent);

      switch (sort.key) {
        case "agencyName":
          return normalize(agent.agencyName);

        case "agentCode":
          return normalize(agent.agentCode);

        case "spoc":
          return normalize(spoc?.name);

        case "destinations":
          return getAgentDestinations(agent).length;

        case "status":
          return normalize(getAgentStatus(agent));

        case "agencyType":
          return normalize(agent.agencyType);

        case "relationshipStage":
          return normalize(agent.relationshipStage);

        case "city":
          return normalize(getAgentLocation(agent));

        case "latestEngagement":
          return engagement.date ? engagement.date.getTime() : 0;

        case "lastCommunication": {
          const communication = getLastCommunication(agent);
          return communication.date ? communication.date.getTime() : 0;
        }

        case "assignedTo":
          return normalize(getAssignedName(agent));

        case "assignmentStatus":
          return normalize(getAssignmentStatus(agent));

        case "assignmentPriority":
          return priorityOrder[getAssignmentPriority(agent)] || 0;

        default:
          return normalize(agent.agencyName);
      }
    };

    const direction = sort.direction === "asc" ? 1 : -1;
    const sortValues = new Map(filteredAgents.map(agent => [agent.id, getValue(agent)]));

    return [...filteredAgents].sort((a, b) => {
      const av = sortValues.get(a.id);
      const bv = sortValues.get(b.id);

      if (typeof av === "number" && typeof bv === "number") {
        return (av - bv) * direction;
      }

      const result = String(av).localeCompare(String(bv));
      return result * direction;
    });
  }, [filteredAgents, sort, cachedEngagement, getAgentDestinations]);

  useEffect(() => { setCurrentPage(1); }, [filters, deferredSearch, sort, scope.team, scope.dateRange, scope.dateFrom, scope.dateTo]);
  const totalPages = Math.max(1, Math.ceil(sortedAgents.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageAgents = useMemo(() => sortedAgents.slice((safePage - 1) * pageSize, safePage * pageSize), [sortedAgents, safePage, pageSize]);

  const renderStatusAction = agent => {
    const status = getAgentStatus(agent);
    const nextLabel = status === "active" ? "Disable" : "Enable";
    const busy = isBusy(agent.id, "status");

    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <StatusBadge status={status} />

          {canChangeAgentStatus && canAccessRecord(user, "travel_agents.change_status", agent, "travel_agent", { userLookup: teamDirectoryLookup }) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleStatusChange(agent)}
              className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[11px] font-medium transition ${status === "active"
                ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                nextLabel
              )}
            </button>
          )}
        </div>

        {!canChangeAgentStatus && (
          <span className="text-[10px] text-gray-400">
            Status change restricted
          </span>
        )}
      </div>
    );
  };

  const renderDeleteAction = agent => {
    if (!isSuperAdmin) return null;

    return (
      <button
        type="button"
        onClick={() => setDeleteTarget(agent)}
        className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </button>
    );
  };

  const renderAssignAction = agent => {
    if (!canAssignAgents || !canAccessRecord(user, "travel_agents.assign", agent, "travel_agent", { userLookup: teamDirectoryLookup })) return null;

    const status = getAssignmentStatus(agent);
    const label = status === "Unassigned" ? "Assign" : "Reassign";

    return (
      <button
        type="button"
        onClick={() => setAssignTarget(agent)}
        className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
      >
        <UserCheck className="h-3.5 w-3.5" />
        {label}
      </button>
    );
  };

  return (
    <AdminGuard permission="travel_agents.view">
      <main className="p-6 w-full mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-gray-800">
              Travel Agents
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              Manage agencies, assignments, locations and latest engagement
            </p>
          </div>

          <div className="text-right">
            <p className="text-xs text-gray-500">
              {sortedAgents.length} of {agents.length} loaded agents
            </p>

            {isSuperAdmin && (
              <p className="mt-1 inline-flex rounded-full bg-violet-50 px-2 py-1 text-[10px] font-medium text-violet-700">
                Super admin controls enabled
              </p>
            )}
          </div>
        </div>

        <TravelAgentFilterBar
          view={view}
          setView={setView}
          filters={filters}
          setFilters={setFilters}
          creatorOptions={creatorOptions}
          locationOptions={locationOptions}
        />

        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">
              Sort
            </label>

            <select
              value={`${sort.key}:${sort.direction}`}
              onChange={e => {
                const [key, direction] = e.target.value.split(":");
                setSort({ key, direction });
              }}
              className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm"
            >
              <option value="agencyName:asc">Agency A-Z</option>
              <option value="agencyName:desc">Agency Z-A</option>
              <option value="agentCode:asc">Agent Code A-Z</option>
              <option value="city:asc">City A-Z</option>
              <option value="latestEngagement:desc">Latest Engagement</option>
              <option value="lastCommunication:desc">Last Communication</option>
              <option value="status:asc">Status A-Z</option>
              <option value="agencyType:asc">Agency Type A-Z</option>
              <option value="relationshipStage:asc">Stage A-Z</option>
              <option value="destinations:desc">Most Destinations</option>
              <option value="destinations:asc">Least Destinations</option>
            </select>
          </div>

          <div className="flex justify-end gap-2">
            <TravelAgentImportCSV onImported={loadData} />
            <TravelAgentExportCSV fullDirectory />
            {!loadingMore && !hasMore && !directoryError && !loading ? <TravelAgentExportCSV agents={sortedAgents} /> : <span className="self-center text-xs text-amber-700">Load full directory for filtered export</span>}
          </div>
        </div>

        {loading && (
          <div className="text-sm text-gray-500">
            Loading the first travel agents…
          </div>
        )}
        {directoryError && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Directory sync failed: {directoryError} <button type="button" onClick={loadData} className="underline">Reload directory</button></div>}
        {!loading && (hasMore || loadingMore) && (
          <div className="space-y-2 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800" role="status">
            <p>{agents.length} records loaded. Search, filters, sorting and totals currently cover loaded records only. Load the full directory for complete results and CSV export.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={loadingMore || !!directoryError} onClick={() => loadBatch(requestSeq.current)} className="rounded border bg-white px-3 py-2 disabled:opacity-40">Load next 200 records</button>
              <button type="button" disabled={loadingMore || !!directoryError} onClick={() => loadBatch(requestSeq.current, { all: true })} className="rounded border bg-white px-3 py-2 disabled:opacity-40">{loadingMore ? "Loading..." : "Load full directory"}</button>
            </div>
          </div>
        )}
        {!loading && sortedAgents.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <span>Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedAgents.length)} of {sortedAgents.length} matching agents{hasMore || loadingMore || directoryError ? ' (loaded records only)' : ''}</span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2">Rows
                <select className="rounded-md border border-slate-200 bg-white px-2 py-1" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}>
                  <option value="25">25</option><option value="50">50</option><option value="100">100</option>
                </select>
              </label>
              <button type="button" disabled={safePage <= 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} className="rounded-md border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40">Previous</button>
              <span>Page {safePage} / {totalPages}</span>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} className="rounded-md border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40">Next</button>
            </div>
          </div>
        )}

        {!loading && !loadingMore && !hasMore && !directoryError && sortedAgents.length === 0 && (
          <EmptyState
            title="No travel agents found"
            description="Try adjusting filters"
          />
        )}

        {!loading && view === "table" && sortedAgents.length > 0 && (
          <div className="border border-gray-100 rounded-xl bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-[1320px] w-full text-sm">
                <thead className="bg-gray-50/60 text-xs text-gray-500">
                  <tr>
                    <th className="px-4 py-3 text-left">
                      <SortButton
                        label="Agency"
                        sortKey="agencyName"
                        sort={sort}
                        setSort={setSort}
                      />
                    </th>

                    <th className="px-4 py-3 text-left">
                      <SortButton
                        label="Location"
                        sortKey="city"
                        sort={sort}
                        setSort={setSort}
                      />
                    </th>

                    <th className="px-4 py-3 text-left">
                      <SortButton
                        label="SPOC"
                        sortKey="spoc"
                        sort={sort}
                        setSort={setSort}
                      />
                    </th>

                    <th className="px-4 py-3 text-left">
                      Assignment
                    </th>

                    <th className="px-4 py-3 text-left">
                      <SortButton
                        label="Destinations"
                        sortKey="destinations"
                        sort={sort}
                        setSort={setSort}
                      />
                    </th>

                    <th className="px-4 py-3 text-left">
                      <SortButton
                        label="Engagement / Communication"
                        sortKey="latestEngagement"
                        sort={sort}
                        setSort={setSort}
                      />
                    </th>

                    <th className="px-4 py-3 text-left">
                      <SortButton
                        label="Status"
                        sortKey="status"
                        sort={sort}
                        setSort={setSort}
                      />
                    </th>

                    <th className="px-4 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {pageAgents.map(agent => {
                    const spoc = getPrimarySpoc(agent);
                    const agentDestinations = getAgentDestinations(agent);
                    const structuredLocation = getTravelAgentLocationParts(agent);
                    const location = formatLocationParts(structuredLocation);
                    const engagement = cachedEngagement(agent);
                    const engagementStatus = getEngagementStatus(agent);
                    const creator = getCreatorIdentity(agent);

                    return (
                      <tr
                        key={agent.id}
                        className="border-b border-gray-100 hover:bg-gray-50/60"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <p className="max-w-[220px] truncate font-medium text-gray-800">
                              {agent.agencyName || "Unnamed agency"}
                            </p>
                            <CategoryBadge category={getAgentCategory(agent)} />
                            <PotentialBadge agent={agent} />
                          </div>

                          <p className="text-xs text-gray-500">
                            {agent.agentCode || "No code"}
                          </p>
                          <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-gray-400">
                            Added by {creator.name || "Legacy / Unmapped"}
                          </p>

                          <div className="mt-1 flex flex-wrap gap-1">
                            <RiskBadge risk={getPaymentRisk(agent)} />
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <p className="text-sm text-gray-700">
                            {location}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          {spoc ? (
                            <>
                              <p>{spoc.name || "Unnamed SPOC"}</p>
                              <p className="text-xs text-gray-500">
                                {spoc.email || spoc.mobile || "No contact"}
                              </p>
                            </>
                          ) : (
                            <span className="text-xs text-gray-400">
                              No SPOC
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {getAssignedName(agent) ? (
                              <>
                                <p className="max-w-[170px] truncate text-sm font-medium text-gray-800">
                                  {getAssignedName(agent)}
                                </p>

                                {getAssignedTeam(agent) && (
                                  <p className="max-w-[170px] truncate text-xs text-gray-500">
                                    {getAssignedTeam(agent)}
                                  </p>
                                )}
                              </>
                            ) : (
                              <p className="text-xs text-amber-600">
                                {isAssignedAgentRecord(agent) ? "Assigned (owner needs reconciliation)" : "Not assigned"}
                              </p>
                            )}

                            <div className="flex flex-wrap gap-1">
                              <AssignmentBadge
                                status={getAssignmentStatus(agent)}
                              />
                              <PriorityBadge
                                priority={getAssignmentPriority(agent)}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1 max-w-[220px]">
                            {agentDestinations.slice(0, 2).map((d, i) => (
                              <MAUChip
                                key={`${d.id}-${i}`}
                                label={d.name}
                              />
                            ))}

                            {agentDestinations.length > 2 && (
                              <span className="text-[11px] text-gray-500">
                                +{agentDestinations.length - 2} more
                              </span>
                            )}

                            {agentDestinations.length === 0 && (
                              <span className="text-xs text-gray-400">
                                No destinations
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <EngagementBadge status={engagementStatus} />
                              <span className="text-xs text-gray-500">
                                {formatRelativeDate(engagement.date)}
                              </span>
                            </div>

                            {engagement.date && (
                              <>
                                <p className="text-xs text-gray-700">
                                  {engagement.type}
                                </p>

                                {engagement.note && (
                                  <p className="text-xs text-gray-400 truncate max-w-[180px]">
                                    {engagement.note}
                                  </p>
                                )}
                              </>
                            )}
                            <LastCommunicationMini agent={agent} />
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          {renderStatusAction(agent)}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-3 text-xs">
                            <button
                              type="button"
                              onClick={() => setSelectedAgent(agent)}
                              className="text-gray-600 hover:text-gray-900"
                            >
                              Quick view
                            </button>

                            <Link
                              href={`/admin/travel-agents/${agent.id}`}
                              className="text-blue-600 hover:underline"
                            >
                              View
                            </Link>

                            <Link
                              href={`/admin/travel-agents/${agent.id}/edit`}
                              className="text-gray-600 hover:underline"
                            >
                              Edit
                            </Link>

                            {renderAssignAction(agent)}
                            {renderDeleteAction(agent)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && view === "card" && sortedAgents.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {pageAgents.map(agent => {
              const agentDestinations = getAgentDestinations(agent);
              const location = getAgentLocation(agent);
              const engagement = cachedEngagement(agent);
              const engagementStatus = getEngagementStatus(agent);
              const creator = getCreatorIdentity(agent);

              return (
                <div
                  key={agent.id}
                  className="border border-gray-100 rounded-xl bg-white p-4 hover:bg-gray-50/50"
                >
                  <div className="flex justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="max-w-[220px] truncate font-semibold text-gray-800">
                          {agent.agencyName || "Unnamed agency"}
                        </p>
                        <CategoryBadge category={getAgentCategory(agent)} />
                      </div>

                      <p className="text-xs text-gray-500">
                        {agent.agentCode || "No code"}
                      </p>
                      <p className="mt-0.5 max-w-[230px] truncate text-[11px] text-gray-400">
                        Added by {creator.name || "Legacy / Unmapped"}
                      </p>
                    </div>

                    {renderStatusAction(agent)}
                  </div>

                  <div className="mt-3 rounded-lg bg-slate-50 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">
                      Assigned
                    </p>

                    <p className="mt-1 truncate text-sm font-medium text-slate-800">
                      {getAssignedName(agent) || (isAssignedAgentRecord(agent) ? "Assigned (owner missing)" : "Not assigned")}
                    </p>

                    {getAssignedTeam(agent) && (
                      <p className="truncate text-xs text-slate-500">
                        {getAssignedTeam(agent)}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap gap-1">
                      <AssignmentBadge
                        status={getAssignmentStatus(agent)}
                      />
                      <PriorityBadge
                        priority={getAssignmentPriority(agent)}
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-gray-400">Location</p>
                      <p className="mt-1 text-gray-700">
                        {location}
                      </p>
                    </div>

                    <div>
                      <p className="text-gray-400">Engagement</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <EngagementBadge status={engagementStatus} />
                        <span className="text-gray-500">
                          {formatRelativeDate(engagement.date)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {engagement.date && engagement.note && (
                    <p className="mt-3 text-xs text-gray-500 line-clamp-2">
                      {engagement.note}
                    </p>
                  )}

                  <LastCommunicationCard agent={agent} />

                  <div className="mt-3 flex flex-wrap gap-1">
                    <RiskBadge risk={getPaymentRisk(agent)} />

                    {agentDestinations.slice(0, 3).map((d, i) => (
                      <MAUChip
                        key={`${d.id}-${i}`}
                        label={d.name}
                      />
                    ))}

                    {agentDestinations.length === 0 && (
                      <span className="text-xs text-gray-400">
                        No destinations
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedAgent(agent)}
                      className="text-gray-600 hover:text-gray-900"
                    >
                      Quick view
                    </button>

                    <Link
                      href={`/admin/travel-agents/${agent.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      View
                    </Link>

                    <Link
                      href={`/admin/travel-agents/${agent.id}/edit`}
                      className="text-gray-600 hover:underline"
                    >
                      Edit
                    </Link>

                    {renderAssignAction(agent)}
                    {renderDeleteAction(agent)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedAgent && (
          <AgentSideDrawer
            agent={selectedAgent}
            destinations={getAgentDestinations(selectedAgent)}
            onClose={() => setSelectedAgent(null)}
          />
        )}

        <AssignTravelAgentModal
          open={!!assignTarget}
          agent={assignTarget}
          onClose={() => setAssignTarget(null)}
          onAssigned={async () => {
            setAssignTarget(null);
            await loadData();
          }}
        />

        {deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
            <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-5 shadow-xl">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-red-50 p-2 text-red-600">
                  <ShieldAlert className="h-5 w-5" />
                </div>

                <div className="flex-1">
                  <h2 className="text-base font-semibold text-gray-900">
                    Delete travel agent?
                  </h2>

                  <p className="mt-1 text-sm text-gray-500">
                    This will permanently delete{" "}
                    <span className="font-medium text-gray-800">
                      {deleteTarget.agencyName || "this agency"}
                    </span>
                    . This action cannot be undone.
                  </p>

                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(null)}
                      disabled={isBusy(deleteTarget.id, "delete")}
                      className="h-9 rounded-lg border border-gray-200 px-4 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      onClick={handleDeleteAgent}
                      disabled={isBusy(deleteTarget.id, "delete")}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isBusy(deleteTarget.id, "delete") && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </AdminGuard>
  );
}