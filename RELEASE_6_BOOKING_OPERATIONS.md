# Release 6 — Booking Operations candidate (30 November 2026)
Base: Release 5.1 ZIP. Shared Admin/User lead booking workspace.

## Changes
- Retains existing hotel voucher and itinerary draft/approval/issue/revision/PDF workflow; exact ISO travel start/end dates now seed itinerary drafts.
- New transfer and activity voucher forms and guest PDF previews; mandatory service name/date/local time/meeting point/reference/details before approval. Feature flag NEXT_PUBLIC_DT_R6_SERVICE_VOUCHERS=true is required for creation and state changes; do not enable in production until rules are corrected and tested. It is a client feature flag, not a security boundary.
- Readiness panel based on issued document types and manually selected applicable services (session-only). Not per-service completeness or clearance to travel. Existing document records only; no new collection or commercial writes.
- Nested itinerary days now explicitly allowlist guest-facing fields; document type cannot be changed in draft editing. Free text still requires human review for confidential data.

## Scope assessment
R6-A control centre pending; R6-B existing document workspace enhanced; R6-C lifecycle pending; R6-D traveller management pending; R6-E existing itinerary retained with date seeding; R6-F existing hotel voucher retained; R6-G transfer/activity vouchers implemented behind flag; R6-H branded preview retained, white-label pending; R6-I vendor confirmations pending; R6-J partial session-only document readiness; R6-K calendar pending; R6-L/M financial reconciliation and realised profit pending; R6-N/O/P notifications, issues and closure pending; R6-Q shared route integration; R6-R unit tests only, production build blocked by missing Next.js dependency, browser/live integration untested.

## Security and activation
Do not use real passenger data or enable new voucher writes before reviewing deployed Firestore rules. Existing permissive wildcard allows clients to bypass restrictions; a narrower allow/deny match does not override it. Update existing bookingDocuments type allowlist, field schemas, immutable approval/issue rules, parent Won and role/ownership checks after removing unsafe global grants. Test via emulator with unauthorised users and cross-lead access. No live Firebase configuration or data changed. Existing document workflow remains subject to its previous security caveats.

## Validation
180 unit tests passed (177 existing + 3 new); syntax parsing passed for changed source; production build blocked (next not found). No PDF rendering or end-to-end browser test. Controlled synthetic data only. No new functions/indexes required for this candidate.
