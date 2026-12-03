"use client";

import { collection, doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { canAccessRecord, resolveUserRole } from "@/lib/rolePermissions";
import { customerSafeBookingDocument, isWonBookingLead, validateBookingDocument, isServiceVoucher } from "@/lib/bookingOperationsCore.mjs";

function checkServiceVoucherEnabled(type) {
  if (isServiceVoucher(type) && process.env.NEXT_PUBLIC_DT_R6_SERVICE_VOUCHERS !== 'true') throw new Error('New service vouchers are disabled pending security validation.');
}
const APPROVERS = new Set(["admin", "super_admin", "manager", "operation_executive"]);
const clean = value => String(value || "").trim();
const actor = user => ({ uid: clean(user?.uid || user?.id), name: clean(user?.name || user?.displayName || user?.email) });

export function canEditBookingOperations(user, lead) {
  return Boolean(user?.active !== false && isWonBookingLead(lead) && canAccessRecord(user, "leads.edit", lead, "lead"));
}
export function canApproveBookingOperations(user, lead) {
  return canEditBookingOperations(user, lead) && APPROVERS.has(resolveUserRole(user));
}
export function bookingDocumentsRef(leadId) {
  return collection(db, "leads", clean(leadId), "bookingDocuments");
}

async function checkedLead(trx, leadId, user) {
  const leadSnap = await trx.get(doc(db, "leads", clean(leadId)));
  if (!leadSnap.exists()) throw new Error("Lead no longer exists.");
  const lead = { id: leadSnap.id, ...leadSnap.data() };
  if (!canEditBookingOperations(user, lead)) throw new Error("Only an authorised team member can edit post-Won documents for this lead.");
  return lead;
}

export async function saveBookingDraft({ leadId, user, document: data }) {
  if (!data || !data.type) throw new Error("Choose a travel document type.");
  checkServiceVoucherEnabled(data.type);
  const validation = validateBookingDocument(data);
  if (!validation.valid) throw new Error("Invalid travel document type.");
  const ref = data.id ? doc(db, "leads", clean(leadId), "bookingDocuments", data.id) : doc(bookingDocumentsRef(leadId));
  const who = actor(user);
  await runTransaction(db, async trx => {
    await checkedLead(trx, leadId, user);
    const existing = data.id ? await trx.get(ref) : null;
    if (data.id && !existing?.exists()) throw new Error("Travel document not found. Refresh before editing.");
    if (existing?.exists() && existing.data()?.status !== "draft") throw new Error("Approved or issued documents are locked. Create a revised draft instead.");
    if (existing?.exists() && existing.data().type !== data.type) throw new Error("Document type cannot be changed.");
    const safe = customerSafeBookingDocument(data);
    const payload = {
      ...safe,
      status: "draft", type: data.type,
      leadId: clean(leadId),
      revisionOf: clean(data.revisionOf || existing?.data()?.revisionOf),
      revision: Math.max(1, Number(data.revision) || 1),
      updatedAt: serverTimestamp(), updatedByUid: who.uid, updatedByName: who.name,
      ...(existing?.exists() ? {} : { createdAt: serverTimestamp(), createdByUid: who.uid, createdByName: who.name })
    };
    trx.set(ref, payload, { merge: true });
  });
  return ref.id;
}

export async function changeBookingDocumentState({ leadId, documentId, user, state }) {
  if (!["approved", "issued"].includes(state)) throw new Error("Unsupported document state.");
  const who = actor(user);
  const ref = doc(db, "leads", clean(leadId), "bookingDocuments", clean(documentId));
  await runTransaction(db, async trx => {
    const lead = await checkedLead(trx, leadId, user);
    if (!canApproveBookingOperations(user, lead)) throw new Error("Only Operations or Management can approve and issue guest documents.");
    const current = await trx.get(ref);
    if (!current.exists()) throw new Error("Document not found.");
    const data = current.data();
    checkServiceVoucherEnabled(data.type);
    if (state === "approved" && data.status !== "draft") throw new Error("Only drafts may be approved.");
    if (state === "issued" && data.status !== "approved") throw new Error("Approve the document before issuing it.");
    const result = validateBookingDocument(data, { issue: true });
    if (!result.valid) throw new Error(`Complete the following fields first: ${result.missing.join(", ")}.`);
    trx.update(ref, state === "approved"
      ? { status: "approved", approvedAt: serverTimestamp(), approvedByUid: who.uid, approvedByName: who.name, updatedAt: serverTimestamp() }
      : { status: "issued", issuedAt: serverTimestamp(), issuedByUid: who.uid, issuedByName: who.name, updatedAt: serverTimestamp() });
  });
}

export async function createBookingRevision({ leadId, user, document: existing }) {
  if (!existing?.id || !["approved", "issued"].includes(existing.status)) throw new Error("Only approved or issued documents may be revised.");
  const who = actor(user);
  const ref = doc(bookingDocumentsRef(leadId));
  await runTransaction(db, async trx => {
    await checkedLead(trx, leadId, user);
    const original = await trx.get(doc(db, "leads", clean(leadId), "bookingDocuments", existing.id));
    if (!original.exists() || !["approved","issued"].includes(original.data().status)) throw new Error("Original document must be approved or issued.");
    checkServiceVoucherEnabled(original.data().type);
    const payload = {
      ...customerSafeBookingDocument(original.data()),
      leadId: clean(leadId), status: "draft",
      revision: (Number(original.data().revision) || 1) + 1,
      revisionOf: clean(original.data().revisionOf || original.id),
      createdAt: serverTimestamp(), createdByUid: who.uid, createdByName: who.name,
      updatedAt: serverTimestamp(), updatedByUid: who.uid, updatedByName: who.name
    };
    trx.set(ref, payload);
  });
  return ref.id;
}
