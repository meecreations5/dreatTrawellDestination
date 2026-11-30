# Release 1 - incremental performance patch (staging only)

Base: DreamTrawell_Release1_Initial_Staging_Patch_20261130(1).zip.

Changes:
- Admin directory fetches 200 documents on entry. Next 200 and explicit full directory loading are available. In partial mode search, sorting, location filters and totals apply only to loaded records; CSV is disabled. Full sync publishes batches of up to 2000 and requires a reload after errors. Full sync is still expensive and is not server-side search.
- Team directory and shared Telecalling reuse unchanged document objects across snapshots. Team and My Travel Agents defer search/filter rendering. Telecalling caches phone/search values and ID lookups.
- Admin dashboard reuses snapshot projections and removes a large diagnostic log. Existing totals and date rules are unchanged.
- No live data, security rules, indexes, permissions or backend schema changed.

Validation: npm run test:all: 123 passed, 0 failed. TypeScript parser: no syntax diagnostics in six changed implementation files. npm run build could not start because Next.js was not installed in the available environment. Browser UAT, Firestore emulator, live permissions and load testing were not performed.

Remaining release blockers: canonical fields, legacy reconciliation, role-safe indexed server queries and migration, full-directory server search/export, paginated Telecalling and Team queries, dashboard aggregates, Firebase rules and indexes, production build and representative load tests. Team and Telecalling retain global listeners to avoid silently losing legacy records and historical totals. This patch is not a completed Release 1 or production-ready release.

Staging UAT: verify Admin initial 200 read limit, next 200, full directory, exact CSV after full load, search scope labels, reload after error, team filtering and assignment, all Telecalling tabs and outcomes, follow-up preservation, monthly dashboard reconciliation and each role's access. Use existing project rules and staging credentials; do not deploy rules from this ZIP (none are provided).
