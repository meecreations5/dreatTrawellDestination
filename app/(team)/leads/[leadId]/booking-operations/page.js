"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/hooks/useAuth";
import BookingOperationsWorkspace from "@/components/booking-operations/BookingOperationsWorkspace";

export default function LeadBookingOperationsPage() {
  const params = useParams();
  const leadId = Array.isArray(params.leadId) ? params.leadId[0] : params.leadId;
  const { user, loading: authLoading } = useAuth();
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!leadId || !user || authLoading) return;
    return onSnapshot(doc(db, "leads", leadId), snapshot => {
      setLead(snapshot.exists() ? { id:snapshot.id, ...snapshot.data() } : null);
      setError(snapshot.exists() ? "" : "Lead not found.");
      setLoading(false);
    }, e=>{setError(e.message || "Unable to load lead.");setLoading(false);});
  }, [leadId, user?.uid, authLoading]);
  if (authLoading || loading) return <main className="mx-auto max-w-5xl p-8 text-sm text-slate-500">Loading booking operations...</main>;
  if (error || !lead) return <main className="mx-auto max-w-5xl p-8 text-sm text-rose-700">{error || 'Lead unavailable.'}</main>;
  return <BookingOperationsWorkspace user={user} lead={lead} adminMode={false}/>;
}
