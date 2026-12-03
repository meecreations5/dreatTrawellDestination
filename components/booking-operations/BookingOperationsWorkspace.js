"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { onSnapshot } from "firebase/firestore";
import { AlertCircle, ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, ClipboardCheck, Download, FileText, Hotel, Loader2, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import {
  customerSafeBookingDocument, defaultHotelPolicies, hotelDraftFromLead, itineraryDraftFromLead,
  isWonBookingLead, newItineraryDay, safeDocumentFilename, validateBookingDocument, isServiceVoucher, serviceDraftFromLead, serviceFields, documentLabel
} from "@/lib/bookingOperationsCore.mjs";
import {
  bookingDocumentsRef, canApproveBookingOperations, canEditBookingOperations,
  changeBookingDocumentState, createBookingRevision, saveBookingDraft
} from "@/lib/bookingOperationsService";
import OperationalWorkflow from "./OperationalWorkflow";
import BookingReadiness from "./BookingReadiness";
import { canAccessRecord } from "@/lib/rolePermissions";

const field = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";
const button = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50";
const clean = value => String(value || "").trim();
const splitLines = value => clean(value).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
const dateText = date => {
  if (!date) return 'Not recorded';
  const parsed = new Date(`${date}T12:00:00`);
  return Number.isFinite(parsed.getTime()) ? parsed.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : date;
};

function Input({ label, value, onChange, type="text", required=false, placeholder="", disabled=false }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}{required ? <span className="ml-0.5 text-rose-500">*</span> : null}
    <input className={field} type={type} required={required} value={value ?? ""} disabled={disabled} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>
  </label>;
}
function Area({ label, value, onChange, rows=3, placeholder="", disabled=false }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}
    <textarea className={field} rows={rows} value={value ?? ""} disabled={disabled} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>
  </label>;
}
function A4Line({ title, children }) {
  return <tr className="break-inside-avoid border-b border-slate-300"><th className="w-[34%] bg-slate-50 px-3 py-2 text-left align-top text-[12px] font-semibold text-slate-700">{title}</th><td className="px-3 py-2 align-top text-[12px] leading-5 text-slate-900">{children || '—'}</td></tr>;
}

function VoucherPreview({ document: voucher }) {
  return <article className="mx-auto w-full max-w-[790px] bg-white p-6 text-slate-900 sm:p-10" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
    <div className="flex items-center justify-between border-b-2 border-[#8b2635] pb-5">
      <Image src="/logo.png" width={190} height={74} unoptimized alt="DreamTrawell Destination DMC" className="h-auto max-h-20 w-auto max-w-[190px] object-contain" />
      <div className="text-right"><p className="text-[13px] font-bold tracking-wide text-[#812a39]">HOTEL CONFIRMATION VOUCHER</p><p className="mt-1 text-[10px] text-slate-500">Revision {voucher.revision || 1} · {voucher.status === 'issued' ? 'ISSUED' : 'PREVIEW - NOT ISSUED'}</p></div>
    </div>
    <div className="my-6 text-[12px] leading-6"><p>Dear Guest,</p><p>Greetings from DreamTrawell Destination DMC!</p><p>Below are your confirmed hotel booking details.</p></div>
    <table className="w-full border-collapse border border-slate-300 text-left"><thead><tr><th colSpan={2} className="bg-[#812a39] px-3 py-2 text-center text-[13px] font-bold text-white">Hotel Booking Details</th></tr></thead><tbody>
      <A4Line title="Booking ID">{voucher.bookingId}</A4Line>
      <A4Line title="Number of Passengers">{voucher.passengerCount}</A4Line>
      <A4Line title="Guest Details"><span className="whitespace-pre-line">{voucher.guestNames}</span></A4Line>
      <A4Line title="Hotel Name">{voucher.hotelName}{voucher.starRating ? ` · ${voucher.starRating}` : ''}</A4Line>
      <A4Line title="Hotel Address">{voucher.hotelAddress}</A4Line>
      <A4Line title="City / Destination">{[voucher.city,voucher.destination].filter(Boolean).join(' · ')}</A4Line>
      <A4Line title="Hotel Confirmation No.">{voucher.hotelConfirmation}</A4Line>
      <A4Line title="Check-in">{dateText(voucher.checkIn)} {voucher.checkInTime || ''}</A4Line>
      <A4Line title="Check-out">{dateText(voucher.checkOut)} {voucher.checkOutTime || ''}</A4Line>
      <A4Line title="Number of Rooms">{voucher.rooms}</A4Line>
      <A4Line title="Room Category">{voucher.roomCategory}</A4Line>
      <A4Line title="Meal Plan">{voucher.mealPlan}</A4Line>
    </tbody></table>
    {voucher.remarks && <div className="mt-5 break-inside-avoid rounded border border-slate-200 p-3 text-[11px] leading-5"><strong>Special Instructions:</strong> <span className="whitespace-pre-line">{voucher.remarks}</span></div>}
    <section className="mt-8"><h3 className="border-b border-slate-200 pb-2 text-[13px] font-bold text-[#812a39]">Hotel Information</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-[11px] leading-5 text-slate-700">{splitLines(voucher.policies).map((text,i)=><li key={i} className="break-inside-avoid">{text}</li>)}</ul></section>
    <section className="mt-10 break-inside-avoid border-t border-slate-300 pt-4 text-[11px] leading-5 text-slate-700"><p><b>India Helpline:</b> {voucher.emergencyPhone || 'Contact your booking agent'}</p><p><b>Email:</b> {voucher.supportEmail || 'Operations@Dreamtrawelldestination.Com'}</p><p className="mt-3">We wish you a wonderful experience with DreamTrawell Destination DMC.</p><p className="mt-3 font-semibold">Regards,<br/>Reservations<br/>DreamTrawell Destination DMC</p></section>
    <p className="mt-9 border-t border-slate-200 pt-3 text-center text-[10px] text-slate-400">1053, Rustomjee Eaze Zone, Sunder Nagar, GMLR, Malad West, Mumbai 400104</p>
  </article>;
}
function ItineraryPreview({ document: data }) {
  return <article className="mx-auto w-full max-w-[790px] bg-white p-6 text-slate-900 sm:p-10" style={{fontFamily:'Arial, Helvetica, sans-serif'}}>
    <div className="flex items-center justify-between border-b-2 border-[#8b2635] pb-5"><Image src="/logo.png" alt="DreamTrawell" width={180} height={70} unoptimized className="h-auto max-h-20 w-auto max-w-[180px] object-contain"/><p className="text-right text-[11px] font-bold uppercase tracking-wide text-[#812a39]">Final Travel Itinerary<br/><span className="font-normal text-slate-500">{data.status === 'issued' ? 'Issued' : 'Preview - Not Issued'}</span></p></div>
    <h2 className="mt-6 text-2xl font-bold">{data.title || 'Final Travel Itinerary'}</h2><p className="mt-1 text-[12px] text-slate-500">Booking: {data.bookingId || '—'} · Revision {data.revision || 1}</p>
    <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-[12px]"><p><b>Guests</b><br/><span className="whitespace-pre-line">{data.guestNames || '—'}</span></p><p><b>Destination</b><br/>{data.destination || '—'}</p><p><b>Arrival</b><br/>{dateText(data.arrivalDate)}</p><p><b>Departure</b><br/>{dateText(data.departureDate)}</p></div>
    {data.meetingDetails && <p className="mt-4 text-[12px]"><b>Arrival / Meeting Details:</b> {data.meetingDetails}</p>}
    <h3 className="mt-8 border-b border-slate-200 pb-2 text-sm font-bold text-[#812a39]">Day-by-day Itinerary</h3>
    <div className="mt-4 space-y-4">{(data.days || []).map((day,i)=><section key={day.id || i} className="break-inside-avoid rounded-lg border border-slate-200 p-4 text-[12px] leading-6"><div className="flex items-center justify-between gap-3"><h4 className="font-bold text-[#812a39]">Day {i+1} — {day.title || 'Day programme'}</h4><span className="text-slate-500">{day.date ? dateText(day.date) : ''}</span></div>
      {[["Pickup / Drop-off",day.pickup],["Transfers",day.transfers],["Sightseeing / Activities",day.sightseeing],["Meals",day.meals],["Hotel",day.hotel],["Notes",day.remarks]].filter(([,value])=>clean(value)).map(([label,value])=><p key={label} className="mt-1 whitespace-pre-line"><strong>{label}:</strong> {value}</p>)}
    </section>)}</div>
    {[["Inclusions",data.inclusions],["Exclusions",data.exclusions],["Important Travel Notes",data.travelNotes]].filter(([,value])=>clean(value)).map(([title,value])=><section key={title} className="mt-6 break-inside-avoid text-[12px]"><h3 className="border-b border-slate-200 pb-2 font-bold text-[#812a39]">{title}</h3><p className="mt-2 whitespace-pre-line leading-6 text-slate-700">{value}</p></section>)}
    <div className="mt-10 break-inside-avoid border-t border-slate-200 pt-4 text-[11px] leading-5"><p><b>Emergency Helpline:</b> {data.emergencyPhone || '—'}</p><p><b>Email:</b> {data.supportEmail || 'Operations@Dreamtrawelldestination.Com'}</p><p className="mt-3">Wishing you a memorable journey!<br/>Reservations · DreamTrawell Destination DMC</p></div>
  </article>;
}

function ServiceVoucherPreview({document: data}) {
  return <article className="bg-white p-8 text-slate-900"><Image src="/logo.png" alt="DreamTrawell" width={180} height={70} unoptimized/><h2 className="mt-5 border-b-2 border-[#BD3046] pb-3 text-xl font-bold text-[#0C2946]">{documentLabel(data.type)}</h2><p className="my-3 text-xs">{data.status==='issued'?'ISSUED':'PREVIEW - NOT ISSUED'} | Revision {data.revision || 1}</p><table className="w-full"><tbody>{[['Booking reference',data.bookingId],['Guests',data.guestNames],['Passengers',data.passengerCount],['Destination',data.destination],...serviceFields.map(([key,label])=>[label,data[key]])].map(([label,value])=><A4Line key={label} title={label}>{value}</A4Line>)}</tbody></table><p className="mt-6 text-xs">Assistance: {data.emergencyPhone} | {data.supportEmail}</p></article>;
}

export default function BookingOperationsWorkspace({ lead, user, adminMode = false }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => hotelDraftFromLead(lead || {}));
  const [selectedId, setSelectedId] = useState("");
  const previewRef = useRef(null);
  const leadId = lead?.id || "";
  const allowedView = Boolean(lead && isWonBookingLead(lead) && canAccessRecord(user, "leads.view", lead, "lead"));
  const allowedEdit = canEditBookingOperations(user, lead);
  const allowedApprove = canApproveBookingOperations(user, lead);
  const selectedDoc = documents.find(item => item.id === selectedId) || null;
  const isLocked = Boolean(selectedDoc && selectedDoc.status !== 'draft');
  const preview = customerSafeBookingDocument(form);
  const canDownload = !saving && selectedDoc && ['approved','issued'].includes(selectedDoc.status);
  const missing = useMemo(() => validateBookingDocument(form, { issue: true }).missing, [form]);

  useEffect(() => {
    if (!allowedView || !leadId) { setLoading(false); return; }
    setLoading(true);
    return onSnapshot(bookingDocumentsRef(leadId), snapshot => {
      const rows = snapshot.docs.map(item => ({ id:item.id, ...item.data() }));
      rows.sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0) || (b.revision || 0) - (a.revision || 0));
      setDocuments(rows); setLoading(false); setError("");
    }, e => { setError(`Unable to read booking documents: ${e.message}. Check the new Firestore bookingDocuments rules.`); setLoading(false); });
  }, [leadId, allowedView]); // selection intentionally not a query dependency

  useEffect(() => {
    if (!selectedId) return;
    const updated = documents.find(item => item.id === selectedId);
    if (updated && ['approved', 'issued'].includes(updated.status)) setForm(updated);
  }, [documents, selectedId]);

  const change = (key,value) => setForm(previous => ({ ...previous, [key]:value }));
  const fresh = type => {
    setError(""); setNotice(""); setSelectedId("");
    setForm(type === 'itinerary' ? itineraryDraftFromLead(lead) : isServiceVoucher(type) ? serviceDraftFromLead(lead,type) : hotelDraftFromLead(lead));
  };
  const choose = document => { setError(""); setNotice(""); setSelectedId(document.id); setForm(document); };
  const work = async (call, success) => {
    if (saving) return; setSaving(true); setError(""); setNotice("");
    try { const id = await call(); if (id) setSelectedId(id); setNotice(success); }
    catch (e) { setError(e.message || 'The document action failed.'); }
    finally { setSaving(false); }
  };
  const saveDraft = () => work(() => saveBookingDraft({leadId,user,document:{...form,id:selectedId}}), 'Draft saved. It remains internal until Operations approves and issues it.');
  const approve = () => work(() => changeBookingDocumentState({ leadId, documentId:selectedId, user, state:'approved' }), 'Document approved. Review the preview before issuing.');
  const issue = () => work(() => changeBookingDocumentState({ leadId, documentId:selectedId, user, state:'issued' }), 'Document issued. Download the customer-facing PDF to share.');
  const revise = () => work(async () => {
    const id = await createBookingRevision({leadId,user,document:selectedDoc});
    setForm({ ...customerSafeBookingDocument(selectedDoc), id, status:'draft', revision:(Number(selectedDoc.revision)||1)+1, revisionOf:selectedDoc.revisionOf || selectedDoc.id });
    return id;
  }, 'Revision draft created. Original approved/issued document is preserved.');
  const pdf = async () => {
    if (!canDownload || !previewRef.current) return;
    setSaving(true); setError("");
    try {
      const loaded = await import('html2pdf.js');
      const create = loaded.default || loaded;
      await create().set({ margin:[7,7,7,7], filename:safeDocumentFilename(selectedDoc), image:{type:'jpeg',quality:0.98}, html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff'}, jsPDF:{unit:'mm',format:'a4',orientation:'portrait'}, pagebreak:{mode:['css','legacy']} }).from(previewRef.current).save();
    } catch (e) { setError(`PDF export failed: ${e.message}. You can use your browser's Print to PDF as a fallback.`); }
    finally { setSaving(false); }
  };
  if (!allowedView) return <main className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">Booking Operations are available only for authorised Deal Won leads.</main>;
  return <main className="mx-auto max-w-[1560px] space-y-5 px-4 py-6 sm:px-6">
    <Link href={`${adminMode ? '/admin' : ''}/leads/${encodeURIComponent(leadId)}`} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700"><ArrowLeft size={16}/> Back to Lead {lead.leadCode || ''}</Link>
    <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Confirmed lead · One booking</p><div className="mt-1 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Booking Operations</h1><p className="mt-1 text-sm text-slate-500">Create separate hotel vouchers and a final itinerary without changing Deal Won financial or reporting figures.</p></div><span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">{lead.leadCode || leadId}</span></div></div>
    <OperationalWorkflow key={leadId} allowedEdit={allowedEdit}/>
    <BookingReadiness key={leadId} lead={lead} documents={documents} loading={loading} />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Total documents",documents.length],["Hotel vouchers",documents.filter(d=>d.type==='hotel_voucher').length],["Itineraries",documents.filter(d=>d.type==='itinerary').length],["Issued",documents.filter(d=>d.status==='issued').length]].map(([name,count])=><div key={name} className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">{name}</p><p className="mt-1 text-2xl font-bold text-slate-900">{count}</p></div>)}</div>
    {(error || notice) && <div role="status" className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error ? <AlertCircle size={16}/> : <CheckCircle2 size={16}/>}<span>{error || notice}</span></div>}
    <div className="grid gap-5 xl:grid-cols-[265px_minmax(0,1fr)]">
      <aside className="self-start space-y-3 rounded-2xl border border-slate-200 bg-white p-4 xl:sticky xl:top-24"><h2 className="text-sm font-bold text-slate-900">Travel documents</h2>
        {allowedEdit && <div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>fresh('hotel_voucher')} className={`${button} border border-blue-200 bg-blue-50 text-blue-700`}><Hotel size={14}/> Hotel</button><button type="button" onClick={()=>fresh('itinerary')} className={`${button} border border-blue-200 bg-blue-50 text-blue-700`}><Plus size={14}/> Itinerary</button>{process.env.NEXT_PUBLIC_DT_R6_SERVICE_VOUCHERS === 'true' && ['transfer_voucher','activity_voucher'].map(type=><button key={type} type="button" onClick={()=>fresh(type)} className={`${button} border border-slate-200 text-[#0C2946]`}>{documentLabel(type)}</button>)}</div>}
        {loading ? <p className="text-xs text-slate-500">Loading documents...</p> : !documents.length ? <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">No saved travel documents yet. Start with a hotel voucher or the final itinerary.</p> : <div className="space-y-2">{documents.map(item=><button key={item.id} type="button" onClick={()=>choose(item)} className={`w-full rounded-xl border p-3 text-left ${selectedId===item.id?'border-blue-400 bg-blue-50':'border-slate-200 bg-white hover:bg-slate-50'}`}><span className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-800">{item.type==='hotel_voucher' ? <><Hotel size={13}/> {item.hotelName || 'Hotel voucher'}</> : <><FileText size={13}/> {item.title || item.serviceName || documentLabel(item.type)}</>}</span><span className="mt-2 flex items-center justify-between text-[11px] text-slate-500"><span>Revision {item.revision || 1}</span><span className={item.status==='issued'?'font-bold text-emerald-700':item.status==='approved'?'font-bold text-blue-700':'text-amber-700'}>{item.status}</span></span></button>)}</div>}
        <p className="border-t border-slate-100 pt-3 text-[11px] leading-4 text-slate-500">Operations verifies and approves drafts. Issued documents are locked; corrections create a new revision.</p>
      </aside>
      <div className="min-w-0 space-y-5"><section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{documentLabel(form.type)+' Builder'}</p><h2 className="mt-1 text-xl font-bold text-slate-900">{selectedDoc ? `${documentLabel(selectedDoc.type)} · R${selectedDoc.revision || 1}` : 'New document draft'}</h2></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${selectedDoc?.status==='issued'?'bg-emerald-50 text-emerald-700':selectedDoc?.status==='approved'?'bg-blue-50 text-blue-700':'bg-amber-50 text-amber-700'}`}>{selectedDoc?.status || 'draft'}</span></div>
        {isLocked && <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">This approved/issued version is locked to protect the guest record. Create a revision to edit it.</p>}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Input label="Booking ID" required value={form.bookingId} onChange={v=>change('bookingId',v)} disabled={isLocked || !allowedEdit}/>
          <Input label="Destination" value={form.destination} onChange={v=>change('destination',v)} disabled={isLocked || !allowedEdit}/>
          <Input label="Number of passengers" value={form.passengerCount} onChange={v=>change('passengerCount',v)} disabled={isLocked || !allowedEdit}/>
          <div className="sm:col-span-2"><Area label="Guest names (one per line)" rows={2} value={form.guestNames} onChange={v=>change('guestNames',v)} disabled={isLocked || !allowedEdit}/></div>
          {form.type==='hotel_voucher' ? <>
            <Input label="Hotel name" required value={form.hotelName} onChange={v=>change('hotelName',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Hotel category (e.g. 4 star)" value={form.starRating} onChange={v=>change('starRating',v)} disabled={isLocked || !allowedEdit}/>
            <div className="sm:col-span-2"><Area label="Full hotel address" rows={2} value={form.hotelAddress} onChange={v=>change('hotelAddress',v)} disabled={isLocked || !allowedEdit}/></div>
            <Input label="Hotel city" required value={form.city} onChange={v=>change('city',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Hotel Confirmation Number (HCN)" required value={form.hotelConfirmation} onChange={v=>change('hotelConfirmation',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Check-in date" type="date" required value={form.checkIn} onChange={v=>change('checkIn',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Check-in time (hotel local time)" type="time" value={form.checkInTime} onChange={v=>change('checkInTime',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Check-out date" type="date" required value={form.checkOut} onChange={v=>change('checkOut',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Check-out time (hotel local time)" type="time" value={form.checkOutTime} onChange={v=>change('checkOutTime',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Number of rooms" type="number" required value={form.rooms} onChange={v=>change('rooms',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Room category / bedding" required value={form.roomCategory} onChange={v=>change('roomCategory',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Meal plan" required value={form.mealPlan} onChange={v=>change('mealPlan',v)} disabled={isLocked || !allowedEdit}/>
            <div className="sm:col-span-2"><Area label="Special instructions" value={form.remarks} onChange={v=>change('remarks',v)} disabled={isLocked || !allowedEdit}/></div>
            <div className="sm:col-span-2"><Area label="Hotel terms (one policy per line, destination-specific)" rows={8} value={form.policies} onChange={v=>change('policies',v)} disabled={isLocked || !allowedEdit} placeholder={defaultHotelPolicies.join('\n')}/><p className="mt-1 text-[11px] text-amber-700">Confirm cancellation, local fees and check-in rules for this hotel. No Dubai-specific terms are inserted into other destinations.</p></div>
          </> : isServiceVoucher(form.type) ? <>{serviceFields.map(([key,label])=><Input key={key} label={label} value={form[key]} type={key==='serviceDate'?'date':key==='serviceTime'?'time':'text'} onChange={v=>change(key,v)} disabled={isLocked || !allowedEdit}/>)}</> : <>
            <div className="sm:col-span-2"><Input label="Itinerary title" value={form.title} required onChange={v=>change('title',v)} disabled={isLocked || !allowedEdit}/></div>
            <Input label="Arrival date" type="date" value={form.arrivalDate} onChange={v=>change('arrivalDate',v)} disabled={isLocked || !allowedEdit}/>
            <Input label="Departure date" type="date" value={form.departureDate} onChange={v=>change('departureDate',v)} disabled={isLocked || !allowedEdit}/>
            <div className="sm:col-span-2"><Area label="Airport meeting / arrival information" value={form.meetingDetails} onChange={v=>change('meetingDetails',v)} disabled={isLocked || !allowedEdit}/></div>
          </>}
          <Input label="Emergency contact" value={form.emergencyPhone} onChange={v=>change('emergencyPhone',v)} disabled={isLocked || !allowedEdit}/>
          <Input label="Operations email" value={form.supportEmail} onChange={v=>change('supportEmail',v)} disabled={isLocked || !allowedEdit}/>
        </div>
        {form.type==='itinerary' && <div className="mt-6 space-y-3 border-t border-slate-100 pt-5"><div className="flex items-center justify-between"><h3 className="text-sm font-bold text-slate-800">Day-wise programme</h3>{!isLocked && allowedEdit && <button type="button" onClick={()=>change('days',[...(form.days||[]),newItineraryDay((form.days||[]).length+1)])} className={`${button} border border-blue-200 text-blue-700`}><Plus size={14}/> Add day</button>}</div>
          {(form.days||[]).map((day,index)=><div key={day.id || index} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="mb-3 flex flex-wrap items-center justify-between"><h4 className="text-sm font-bold text-slate-900">Day {index+1}</h4>{!isLocked && allowedEdit && <div className="flex gap-2"><button type="button" disabled={index===0} aria-label={`Move day ${index+1} up`} onClick={()=>change('days',(form.days||[]).map((d,i)=>i===index-1?day:i===index?(form.days||[])[index-1]:d))} className={`${button} border border-slate-200 bg-white`}><ArrowUp size={13}/></button><button type="button" disabled={index===(form.days||[]).length-1} aria-label={`Move day ${index+1} down`} onClick={()=>change('days',(form.days||[]).map((d,i)=>i===index+1?day:i===index?(form.days||[])[index+1]:d))} className={`${button} border border-slate-200 bg-white`}><ArrowDown size={13}/></button><button type="button" disabled={(form.days||[]).length===1} aria-label={`Remove day ${index+1}`} onClick={()=>change('days',(form.days||[]).filter((_,i)=>i!==index))} className={`${button} border border-rose-100 bg-rose-50 text-rose-700`}><Trash2 size={13}/></button></div>}</div>
            <div className="grid gap-3 sm:grid-cols-2">{[['title','Day title'],['date','Date'],['pickup','Pickup & drop timings'],['transfers','Transfers'],['sightseeing','Sightseeing and activities'],['meals','Meals'],['hotel','Hotel'],['remarks','Operational notes']].map(([key,label])=><div key={key} className={['sightseeing','remarks'].includes(key)?'sm:col-span-2':''}><Input label={label} type={key==='date'?'date':'text'} value={day[key]} onChange={value=>change('days',(form.days||[]).map((other,i)=>i===index?{...other,[key]:value}:other))} disabled={isLocked || !allowedEdit}/></div>)}</div>
          </div>)}
          <div className="grid gap-3 sm:grid-cols-2"><Area label="Inclusions" rows={4} value={form.inclusions} onChange={v=>change('inclusions',v)} disabled={isLocked || !allowedEdit}/><Area label="Exclusions" rows={4} value={form.exclusions} onChange={v=>change('exclusions',v)} disabled={isLocked || !allowedEdit}/><div className="sm:col-span-2"><Area label="Important travel notes" value={form.travelNotes} onChange={v=>change('travelNotes',v)} disabled={isLocked || !allowedEdit}/></div></div>
        </div>}
        {missing.length > 0 && <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><b>Complete before approval:</b> {missing.join(', ')}.</div>}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {allowedEdit && !isLocked && <button type="button" disabled={saving} onClick={saveDraft} className={`${button} bg-blue-700 text-white`}>{saving?<Loader2 size={15} className="animate-spin"/>:<Save size={15}/>} Save draft</button>}
          {allowedApprove && selectedDoc?.status==='draft' && <button type="button" disabled={saving || missing.length>0} onClick={approve} className={`${button} border border-emerald-200 bg-emerald-50 text-emerald-700`}><ShieldCheck size={15}/> Approve</button>}
          {allowedApprove && selectedDoc?.status==='approved' && <button type="button" disabled={saving || missing.length>0} onClick={issue} className={`${button} bg-emerald-700 text-white`}><ClipboardCheck size={15}/> Issue document</button>}
          {allowedEdit && isLocked && <button type="button" disabled={saving} onClick={revise} className={`${button} border border-blue-200 bg-blue-50 text-blue-700`}><Plus size={15}/> Create revision</button>}
          <button type="button" disabled={!canDownload} onClick={pdf} className={`${button} border border-slate-200 bg-white text-slate-800`}><Download size={15}/> Download PDF</button>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">PDF export is available after approval. Issue the document before sharing it with guests. Original issued versions remain preserved for audit.</p>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-3 sm:p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-bold text-slate-800">Guest PDF preview</h2><span className="text-xs text-slate-500">A4 portrait · Price-free</span></div><div ref={previewRef} className="mx-auto overflow-hidden bg-white shadow-md">{preview.type==='hotel_voucher'?<VoucherPreview document={preview}/>:isServiceVoucher(preview.type)?<ServiceVoucherPreview document={preview}/>:<ItineraryPreview document={preview}/>}</div></section>
      </div>
    </div>
  </main>;
}
