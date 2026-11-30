# DreamTrawell CRM - Consolidated Telecalling, Agent Performance and Booking Operations

Release **V2.7.5.12.24.8** | Source baseline **V2.7.5.12.24.6** plus **V2.7.5.12.24.7** communication-template variable patch.

## Implemented in source

### Travel Agent management and performance
- Admin directory now loads Firestore `travelAgents` in document-ID cursor batches of 200. First batch becomes interactive immediately; subsequent records progressively load. Filters and CSV are only complete when sync finishes. This improves time-to-first-interaction and reduces simultaneous DOM rendering, but **does not reduce total Firestore reads over a complete directory scan**.
- Admin list renders 25, 50 (default) or 100 agents per page and supports Previous / Next. All-record filters/export are preserved once background loading is complete.
- Uses memoized engagement lookups and one-pass sort-key computation, plus React deferred search.
- Admin filters now include Assigned / Unassigned and With Phone / Missing Phone; search scans SPOC and generic contact fields.

### Canonical assignment logic
- Shared `lib/agentAssignment.mjs` recognises current `assignedToUid`, `accountManagerUid`, names, emails, and legacy `assignmentStatus: Assigned/Reassigned/On Hold`.
- Telecalling active queue, follow-ups and pending handovers exclude already-assigned agents, while the Telecaller's **My Calls** history remains intact.
- `assignTravelAgent` helper uses the same rule. The Telecalling transaction rechecks it inside Firestore transaction before a handover.

### Relationship Manager workspace
- New team navigation item **My Travel Agents** (`/my-travel-agents`) for authorised staff.
- Queries Firestore only for current user's assigned UID/email. Shows SPOC, phone/email, Telecaller handover summary, assigned date, review date, direct Call, email, View and Engagement links.
- Date/search filters and 40-per-page pagination.
- For security, ambiguous name-only legacy assignments are NOT automatically included. Admin must reconcile these to a canonical UID/email; the module does not expose other managers' portfolios.

### Reconciliation UI clarity
- Finance Dashboard now distinguishes commercial INR booking verification from separate transaction-level payment/FX reporting. No unconditional instruction to reconcile booked figures again.
- Admin Business Verification defaults to **Needs Review only**. Verified records remain accessible via Verified / All filters for explicit audit or correction.
- No financial snapshots, deal dates, payment allocations or multi-destination booking data were modified.

### Booking Operations - post-Won documents
- Access via **Admin / Team Lead Detail > Booking Operations** when stage is converted / Won.
- Hotel Voucher Builder matching the provided two-page DreamTrawell hotel confirmation: guest and hotel details, HCN, confirmed local check-in/out time, room category, meal plan, editable hotel-specific policy terms, contact and reservations footer.
- Final Itinerary Builder with day-wise title, date, pickup, transfers, sightseeing, meals, hotel and operational notes; add/remove/reorder days. Also guest details, arrival/departure, inclusions, exclusions and emergency contacts.
- Multiple hotel vouchers within ONE Won lead (not multiple bookings). Separate versioned documents under `leads/{leadId}/bookingDocuments/{docId}`.
- Workflow: Draft -> Approved -> Issued; approved/issued documents locked; revisions create separate draft copies; customer-facing PDF via the existing `html2pdf.js` dependency. No internal amounts or vendor costs appear in PDFs.
- Does NOT automatically claim hotel confirmation, vendor approval or travel readiness. Operator enters and verifies the actual supplier information.

### Required actions before live use
1. **Merge and test new Firestore subcollection rules** from `V2_7_5_12_24_8_BOOKING_OPERATIONS_SECURITY_RULES.md` into your ACTUAL deployed rules. The current ZIP has no live ruleset. Document writes will be denied without matching permissions.
2. Validate Firebase UID to `users` document identity mapping. Ensure actual roles and authorised assigned-lead scopes are enforced server-side.
3. Test in a staging Firebase project with Admin, Telecaller, Relationship Manager and Operations role sessions.
4. Confirm `html2pdf.js` works on your deployed Next.js build and inspect downloaded A4 multi-page PDFs on desktop and mobile.
5. Verify voucher terms and DreamTrawell's support phone/email/address are current for each booking. Default hotel times are intentionally blank.

## Important limits and performance caveats
- Source is verified via Node test suite and static syntax checks. No live Firebase data migration or production deployment occurred.
- The Admin directory still reads the complete collection over time to preserve all-record filtering/exports, but no longer waits for every record before displaying the first page. A future fully server-indexed search API can reduce read costs, with a planned migration of normalized search fields.
- Firestore permission and index behavior must be verified in your environment. `My Travel Agents` does not bypass rules; permission-denied errors are surfaced.
- PDF generation needs browser validation; `html2pdf.js` export is client-only and may paginate long terms/day entries differently across browsers.
- The itinerary starts with one blank day rather than inferring confirmed services from an unstructured quotation; this avoids displaying unconfirmed inclusions as final operations.

## Suggested test flow
1. Admin opens `/admin/travel-agents`: first batch loads, 50 agents visible, assigned/phone/search filters and CSV work once sync completes.
2. A Telecaller searches an assigned-by-email agent: it is absent from Call Queue, Follow-ups and Pending Assignment, but remains under My Calls if the Telecaller previously contacted it.
3. Relationship Manager opens `/my-travel-agents`, sees only own canonical assigned records and their saved Telecaller remarks.
4. Admin opens Finance dashboard and Business Verification: verified booking does not reappear in pending-only queue; payment cash-flow disclaimer is separate.
5. Set a test lead to Converted (in staging); open Booking Operations; add hotel voucher, save incomplete draft; approval blocked until all hotel details/HCN/dates/times are entered.
6. Approve as Ops/Admin and Issue; export PDF, review two-page overflow, special instructions, company footer and policy accuracy.
7. Make correction: Create Revision, edit new draft, reapprove/reissue. Verify original issued document remains unchanged.
8. Create Final Itinerary, add/reorder days, verify guest-safe PDF and no price disclosure. Confirm CRM still counts one booking.

## Files changed
- `app/admin/travel-agents/page.js`
- `components/travel-agents/TravelAgentFilters.js`
- `lib/agentAssignment.mjs` (new)
- `lib/telecallingCore.mjs`, `lib/assignTravelAgent.js`
- `app/admin/travel-agents/my-assigned/page.js`
- `app/(team)/my-travel-agents/page.js` (new)
- `config/appNavigation.js`, `components/layout/AppLayout.js`, `components/layout/PageTitleManager.js`, `lib/rolePermissions.js`
- `app/admin/dashboard/page.js`, `app/admin/business-verification/page.js`
- `lib/bookingOperationsCore.mjs` (new), `lib/bookingOperationsService.js` (new)
- `components/booking-operations/BookingOperationsWorkspace.js` (new)
- `app/(team)/leads/[leadId]/booking-operations/page.js` (new)
- `app/admin/leads/[leadId]/booking-operations/page.js` (new)
- `app/(team)/leads/[leadId]/page.js`, `app/admin/leads/[leadId]/page.js`
- `tests/assignment-booking-operations.test.mjs` (new)
- Communication Templates UI files from V2.7.5.12.24.7 retained.
