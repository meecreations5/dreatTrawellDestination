# Release 1 scoped-query staging candidate (2026-11-30)

Base: DreamTrawell_Release1_Consolidated_Candidate_20261130.zip. This is NOT final sign-off. No production Firebase changes or Release 2 work.

## Implemented
- Shared Admin/User Telecalling: initial queue limited to 200 documents; incremental expansion or explicitly loading the complete queue; My Calls and Excluded query last-caller plus historical agent IDs in groups of 30; Follow-ups query last-caller for personal views or existing follow-up field for management; Interested and Handed Over query existing fields. Existing pure qualification, call, handover and follow-up rules retained. Non-selected view totals are not shown as zero; they are unavailable until the view is selected. Queue priority and search are only valid over loaded rows until full queue is requested. No new canonical agent fields or index migration.
- User Travel Agents: initial 200-document subscription; related engagement and lead queries constrained to loaded agent IDs in groups of 30; explicit expansion and full-directory fallback. Search, location choices, statistics and ordering cover loaded rows until full directory is requested. Full mode retains the legacy collection reads. Session cleanup and query failure reporting added.
- All prior Admin directory cursor reads, independent CSV export, My Travel Agents batch reads, dashboard listener improvements and existing 16 index definitions retained.

## Verification
134/134 Node unit tests passed (four new query-plan tests). Three modified JavaScript/JSX modules parsed without TypeScript syntax diagnostics. Tests are not Firebase integration tests. Production build attempted; `next` was not installed. No browser, live Firebase, emulator or representative load testing.

## Outstanding / decisions
- Incremental expansion increases a live query limit; this is not cursor paging and may re-read records. Full-directory fallback can still be expensive. Full indexed substring search, canonical queue eligibility/priority fields, migration/synchronization, true cursor paging on both shared screens, and bounded historical views remain incomplete.
- Management follow-ups may include documents with null follow-up dates; eligibility and dates are checked using existing client rules. Exact caller/agent ID field matching assumes canonical IDs. Legacy malformed/whitespace variants have not been audited against production data.
- Admin and User dashboard database-level aggregates remain incomplete; existing financial definitions unchanged. Role-based data security is not enforced by the current permissive Firestore rules; no rule or index deployment is included. Existing indexes plus proposed additions are review-only, not validated deployment configuration.
- The reduced initial view changes default directory/queue completeness. UI labels disclose the subset and offer full-directory fallback. This is an explicit trade-off for immediate smaller reads, not the originally requested full indexed search. Validate in a non-production environment before deployment. Do not classify Release 1 as complete.
