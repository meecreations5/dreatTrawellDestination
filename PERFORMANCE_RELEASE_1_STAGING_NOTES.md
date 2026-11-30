# DreamTrawell Performance Release 1 - initial staging patch (NOT production-ready)

## Scope completed in this incremental build
- Added eight distinct excluded / correction-needed outcomes to Telecalling (existing not-interested and invalid-number preserved).
- Each new terminal or review-needed outcome creates the existing Engagement audit, writes a corresponding Travel Agent Master status, and suppresses future calling and handover.
- Status changes retain agent IDs, leads, past Engagements and prior booking records.
- Follow-ups cannot be scheduled for excluded outcomes; stale follow-up on the Travel Agent is cleared.
- Invalid details, invalid number and possible duplicates are flagged for Admin review via `telecallerStatusReviewRequired`; a management UI queue is still needed.
- Telecalling React list renders 50 rows at a time with a manual Load Next 50 action; search and filters still operate on the in-memory data in this staging patch.
- Unit tests for exclusion correctness and previous functional tests.

## NOT yet complete - blocking production performance release
The current implementation still subscribes to the entire `travelAgents` collection in `TelecallingWorkspace` and Team Travel Agents, and Admin continues downloading all documents in batches. The partial UI rendering improvement does NOT fix Firestore read volume, database-wide search, real-time listener pressure or 200k-record scalability. Do not deploy this as a claimed performance fix.

Required next implementation steps:
1. Define canonical indexed fields and role-safe query shapes for statuses, phone presence, assignment and last-call/due date. Inventory legacy fields first.
2. Migrate existing 200k Travel Agent records in a resumable, throttled job preserving IDs and audit history; verify distribution and mismatches.
3. Replace Telecalling's global listener with server-indexed, paginated queues. Use bounded, owner-scoped activity and handover queries. Query needed fields and current page only.
4. Replace Admin directory's auto-fetch-all loader with cursor pagination AND implement server-backed search/export so full-database functionality does not silently break.
5. Replace Team Travel Agent / Engagement / Lead global subscriptions with role-scoped bounded queries and summary docs; verify Firestore rules for each role.
6. Add aggregate dashboard counts and measure against real or representative 200k dataset while a 30k import runs.
7. Complete a staging build, Firestore Emulator rules checks and load tests prior to production deployment.

No Firebase rules, indexes, live database or deployed app were changed here.
