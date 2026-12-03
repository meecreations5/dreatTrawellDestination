# Release 4.1 — engagement intelligence follow-up candidate
Base: Release 4 candidate dated 2026-11-30.

Changes:
- Lifetime linked-evidence lifecycle and lifetime enquiry, current confirmed booking and connected-call counts are calculated independently of rolling 30-day score. Not a persisted historical lifecycle; reopened bookings excluded and missing lead evidence marked provisional. Legacy name-only user evidence remains unsupported.
- My Relationship Portfolio now calculates across all assigned agents retrieved by the existing page, rather than its visible 40-row slice. Evidence queries remain paginated in groups of four IDs; only top 50 suggested actions rendered. This is on-demand client calculation, not database aggregation. Legacy assignment lookup limitations remain.
- Admin engagement intelligence includes a validated session-only scoring configuration preview for weights, thresholds and cadence, with reset. Does not publish settings or affect other screens. Score explanation uses preview weights, including zero weights.
- Agent engagement profile displays lifetime counts beside rolling score.

Tests: npm run test:all — 165 passed, 0 failed; six changed JS/JSX sources parsed by TypeScript parser. No production build or Firebase/browser/load tests run.

Outstanding: persisted grade movement, shared secure config, action state transitions, scheduled/event-driven scoring, materialized aggregates, legacy name-only user evidence and complete 360 history. Existing permissive Firestore rules unchanged; no live writes or deployments. Do not treat as production-certified.
