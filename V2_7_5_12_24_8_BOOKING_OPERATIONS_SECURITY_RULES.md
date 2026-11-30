# DreamTrawell Booking Operations - Firestore Rules Merge Guide

**Required before using the new Hotel Voucher / Final Itinerary builder in production.** This ZIP does **not** include your production Firestore rules, and **does not deploy** any rules. The source repository only contains documentation addenda for earlier features. You must merge the rules into the actual deployed Firestore rules, verify the exact identity model, and test with Firebase Emulator before production.

## New data structure

```
leads/{leadId}/bookingDocuments/{documentId}
```

Each document is one `hotel_voucher` or `itinerary` tied to the same Won lead. It is **not another booking**. A single Won lead can contain several hotel stays and one or more versions of its itinerary. Do not add these subdocuments to booking/revenue counters.

The builder uses Firestore client transactions to verify that the parent lead is still `converted` or a supported Won alias, and requires the actor to have `leads.edit` record access in the UI. Firestore security rules MUST enforce the same constraints on writes. UI checks alone are not security boundaries.

## Model security policy for your final rules

- Only active signed-in staff who can read this lead may read its guest-facing travel documents.
- Only staff who can edit this specific confirmed lead may create or edit a document draft.
- Only approved Operations / Management staff can transition `draft` -> `approved` -> `issued`.
- An `approved` or `issued` document cannot have guest/booking content edited. Corrections create a new draft document with `revisionOf` and the next `revision` number.
- No deletion of issued or draft documents; keep historical audit metadata.
- Block document creation under a lead that is not confirmed Won.
- For all documents, prohibit storing or exposing internal vendor rates, commission, payment account details, or margin in the customer-facing payload.
- Prevent changes to `leadId`, `type`, `createdAt`, `createdByUid` and original revision metadata after creation.
- Never expand a role's access to financial data just to allow voucher generation.

## Merge example (illustration; adapt UID mapping)

Use your **existing** role/ownership helpers; the codebase may use a users document ID that is different from Firebase `request.auth.uid`. The following sample assumes `/users/{auth.uid}` is canonical and checks assigned lead ownership. If your production identity mapping differs, **do not deploy this unmodified**.

```js
// Helpers inside match /databases/{database}/documents
function bookingProfilePath() {
  return /databases/$(database)/documents/users/$(request.auth.uid);
}
function bookingSignedIn() {
  return request.auth != null && exists(bookingProfilePath());
}
function bookingActive() {
  return bookingSignedIn() && get(bookingProfilePath()).data.get('active', false) == true;
}
function bookingRole() {
  return get(bookingProfilePath()).data.get('role', '');
}
function bookingLeadPath(leadId) {
  return /databases/$(database)/documents/leads/$(leadId);
}
function bookingIsWon(leadId) {
  return exists(bookingLeadPath(leadId)) &&
    get(bookingLeadPath(leadId)).data.get('stage', '') in ['converted', 'closed_won', 'won', 'deal_won', 'booking_confirmed'];
}
function bookingOwnsLead(leadId) {
  return get(bookingLeadPath(leadId)).data.get('assignedToUid', '') == request.auth.uid ||
    get(bookingLeadPath(leadId)).data.get('ownerUid', '') == request.auth.uid ||
    get(bookingLeadPath(leadId)).data.get('createdByUid', '') == request.auth.uid;
}
function bookingCanRead(leadId) {
  return bookingActive() && exists(bookingLeadPath(leadId)) &&
    (bookingRole() in ['super_admin','admin','manager'] || bookingOwnsLead(leadId));
}
function bookingCanEdit(leadId) {
  return bookingCanRead(leadId) && bookingIsWon(leadId);
}
function bookingCanApprove(leadId) {
  return bookingCanEdit(leadId) && bookingRole() in ['super_admin','admin','manager','operation_executive'];
}
match /leads/{leadId}/bookingDocuments/{documentId} {
  allow read: if bookingCanRead(leadId);
  allow create: if bookingCanEdit(leadId) &&
    request.resource.data.get('leadId','') == leadId &&
    request.resource.data.get('type','') in ['hotel_voucher','itinerary'] &&
    request.resource.data.get('status','') == 'draft' &&
    request.resource.data.get('createdByUid','') == request.auth.uid;
  allow update: if bookingCanEdit(leadId) &&
    request.resource.data.get('leadId','') == resource.data.get('leadId','') &&
    request.resource.data.get('type','') == resource.data.get('type','') &&
    request.resource.data.get('createdByUid','') == resource.data.get('createdByUid','') &&
    request.resource.data.get('createdAt', null) == resource.data.get('createdAt', null) &&
    request.resource.data.get('revision', 1) == resource.data.get('revision', 1) &&
    (
      (resource.data.status == 'draft' && request.resource.data.status == 'draft') ||
      (bookingCanApprove(leadId) && resource.data.status == 'draft' &&
        request.resource.data.status == 'approved' &&
        request.resource.data.diff(resource.data).affectedKeys().hasOnly([
          'status','approvedAt','approvedByUid','approvedByName','updatedAt'
        ])) ||
      (bookingCanApprove(leadId) && resource.data.status == 'approved' &&
        request.resource.data.status == 'issued' &&
        request.resource.data.diff(resource.data).affectedKeys().hasOnly([
          'status','issuedAt','issuedByUid','issuedByName','updatedAt'
        ]))
    );
  allow delete: if false;
}
```

**Important:** This illustration is intentionally not a final production ruleset. As written, it does not cover a standalone Operations Executive who is not the owner of the lead; adapt your existing authorised Operations scoping. It also relies on your actual `users` document identity model, and additional field allowlisting is advised. Firestore OR-combines overlapping `allow` clauses: an existing broad write rule may bypass the restrictions shown here. Test with the complete deployed ruleset.

## Suggested Emulator test cases

1. Employee with lead ownership creates a draft; unrelated employee is denied.
2. Telecaller attempting to create/edit a booking document is denied.
3. Draft under quotation-pending or Lost lead is denied.
4. Employee edits own draft; cannot approve or issue.
5. Operations user with permitted lead scope approves complete draft; cannot approve missing HCN or dates (validation enforced in UI; add Cloud Function validation if this must be tamper-proof).
6. Approved document can only be issued; its content cannot be changed.
7. Issued document cannot be updated or deleted; authorised user may create a new revision draft.
8. An unauthorised user cannot query other leads' booking documents.
9. Full existing invoice, payment, quotation, finance verification, and Telecaller rules still pass regressions.

## Note about content validation

The frontend validates required hotel confirmation, check-in/out, guest name, itinerary days, and date order. Firestore rules above enforce transitions but **do not enforce every content-level business rule**. For tamper-resistant approval, implement server-side validation with a Cloud Function or a detailed Firestore rules validator before enabling unattended issuance. The current builder requires manual Operations review.
