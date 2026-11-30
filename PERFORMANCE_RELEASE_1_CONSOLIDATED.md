# Release 1 consolidated staging candidate — 2026-11-30

Base: Index Integration ZIP. No live Firebase changes. This is NOT a completed Release 1.

Changes: My Travel Agents uses 200-document cursor requests for each existing assignment query (including compatibility fallback); deduplication uses actual document IDs, and stale sessions cannot publish completed reads. All assigned rows are still accumulated to preserve existing substring search and filters. Admin dashboard listeners now use stable session identity instead of user object identity, clear prior session records and stop while auth is unresolved. Admin directory, shared Telecalling and existing reporting behavior are otherwise retained. The review-only merged index file preserves all 16 exported definitions plus the proposed engagement index; the duplicate nextFollowUpAt field in the export is unresolved. Do not deploy this review file as-is. No rules changes.

Verification: npm run test:all passed 130/130 (five new cursor helper tests). npm run build failed because Next.js is not installed in this environment. No Firebase emulator, live data, browser or load tests performed. Cursor tests use simulated pages, not Firestore.

Outstanding: full indexed search with legacy substring semantics, genuinely bounded general User Travel Agents and Telecalling queues, indexed follow-up queries, database aggregation for dashboards, production index validation, production build and performance validation. Existing global authenticated read/write rule is a critical security exposure. Do not treat this candidate as production sign-off. No Release 2 work started.
