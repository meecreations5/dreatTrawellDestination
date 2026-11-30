# DreamTrawell Release 1 — Kickoff patch (NOT final 200k performance release)

## Implemented in this patch
- Three explicit Telecalling call outcomes: Invalid / incorrect business details, Business permanently shut down, Business temporarily closed.
- Each outcome is saved in the existing engagement history and last-call audit fields, and moves the agent to Excluded; repeat calling is blocked until the agent's status is reviewed/corrected.
- A descriptive note of at least 12 characters is required for these outcomes. Follow-up scheduling is disabled to avoid automatically re-calling suppressed agents.
- Telecalling list renders 50 matching agents initially, with a Show 50 more control. This lowers DOM work but **does not** reduce Firestore reads.
- Existing tests plus new outcome tests: 113/113 pass using `node --test tests/*.test.mjs`.

## NOT implemented yet; do NOT call this a complete Release 1
- Removing full travelAgents, engagements, and leads collection listeners from Telecalling and Team Travel Agents.
- Server-side query pagination for the 200,000-agent master directory.
- Indexed global search (agency, city, phone, SPOC, code) and assignment-filter backfill.
- Admin Travel Agents listing still scans all agents in 200-document background batches.
- Firestore rules/indexes/migration and production-like concurrency load test.
- Build/Next.js rendering verification (node_modules absent in provided source).

## Required next implementation sequence
1. Canonical searchable summary fields plus non-destructive backfill; preserve original IDs, leads, assigned owners, engagements, consent/suppression.
2. Server-filtered, cursor-paginated Admin and Team travel agent query services; never imply locally-loaded results cover the full database.
3. Telecalling-specific indexed queues (unassigned/callable, my calls, due followups, qualified pending handover, exclusions); avoid whole-directory realtime subscriptions.
4. History queries and count summaries without scanning all engagements/leads; Firestore composite indexes and emulator permission tests.
5. Benchmark real 200k-sized staging dataset, multi-user sessions, 30k import concurrency, and verify full functionality before production deployment.

Do not deploy this kickoff patch as the solution to 200k-record performance. Keep existing production source as fallback.
