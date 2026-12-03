# Release 4 - Engagement Intelligence candidate
Base: Release 3.1 Productivity Candidate, 2026-11-30.

## Delivered
- R4-A/B: versioned five-grade rolling 30-day scoring engine. Weights 30/25/20/15/10. Default scoring saturates at two wins, three enquiries, three meaningful discussion days and four active contact days. Recency awards full points within seven days, two thirds within 14 days, one third within 30 days. A+ requires two wins and two active days; A requires an enquiry or win. Incomplete lead evidence withholds grade.
- R4-C: derived lifecycle from current assignment, qualification and rolling evidence; not a persistent lifetime lifecycle.
- R4-D/E: agent engagement profile and suggested next actions, qualification and business potential. Actions are recommendations, not persisted workflow tasks. Blocked master statuses suppress outreach.
- R4-F: pure grade movement comparison helper only; historical persistence and reporting not implemented.
- R4-G/H: Admin intelligence report and engagement performance use V4; assigned agent page has on-demand current-page portfolio (up to 40 agents), not whole portfolio aggregation.
- R4-I: existing engagement and booking evidence reused; duplicate IDs excluded. User evidence is exact linked IDs only; name-only legacy history is not included in scoped queries. Admin retains existing broad reads and legacy name resolution.
- R4-J: configuration validation and shared defaults; admin editing/persistence not implemented.
- R4-K: bounded linked evidence queries for portfolio; background/event-based computation, materialized indexes, legacy backfill and admin aggregation not implemented.
- R4-L: run npm run test:all. Unit regression only; production build, browser integration and load tests outstanding.

Existing Firestore rules and indexes unchanged. Current rules are permissive; UI access checks are not a security boundary. User profile has an application-level assigned-agent check (admin/super_admin exception); verify all permitted role workflows. No production writes or migrations performed. Existing legacy scoring engine retained as an evidence calculator and for backward compatibility. No new functions deployed. This is a development candidate, not a completed release.
