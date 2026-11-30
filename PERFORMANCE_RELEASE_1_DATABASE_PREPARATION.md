# Release 1 database preparation (staging only)
Base: DreamTrawell_Release1_Followup_Staging_20261130.zip.

## Implemented
- User Front My Travel Agents combines up to six existing ownership equality lookups using Firestore OR, with fallback to the previous independent queries. Deduplication and ownership/permission checks are retained. This does not implement database pagination or fix legacy name-only ownership.
- User Front Travel Agents clears cached data on sign-out; My Travel Agents clears prior records during reload and on loss of access.
- Expanded the read-only audit with conflicting ownership UID fields, missing status/call dates, invalid and ownerless follow-ups, and eligible follow-up and qualification counts. No individual agent values are printed. No data writes.
- config/release1/observed-indexes.partial.json transcribes the ten visible indexes in the supplied screenshot. It is intentionally NOT wired into firebase.json: six indexes and single-field overrides are unknown. Never deploy this partial file.
- Unit regression: 125 tests passed. Production Next build, emulator, live data, and browser tests not run.

## Required operator checks
From an authenticated Firebase CLI, export the complete current indexes with `firebase firestore:indexes --project YOUR_PROJECT_ID > current-firestore-indexes.json` (or use the console screenshot for all 16). Use the actual project; the default project in .firebaserc is not verified as staging.
Run audit from project root using a staging project and Application Default Credentials with read-only Firestore access:

    $env:DT_AUDIT_PROJECT="YOUR_STAGING_PROJECT_ID"
    $env:DT_AUDIT_CONFIRM="YOUR_STAGING_PROJECT_ID"
    node scripts/audit-agent-indexes.mjs

Share only aggregate JSON and index definitions, not credentials. Audit reads all agents in batches of 200 and incurs reads. No migration is performed.

## Security review of supplied rules
Overlapping Firestore allow clauses are additive. The recursive authenticated read/write rule overrides collection-level restrictions (including user and role records); leaves are publicly readable/updatable; destinations have public read without publication checks and authenticated writes. This is a critical access-control issue. Do not use the existing rules as a security boundary. Restrict access to trusted accounts pending remediation. Do not remove the catch-all in production without testing explicit permissions for every affected collection and nested path; do not deploy an untested replacement. A staged explicit allowlist and role/ownership matrix are necessary; Admin SDK endpoints also need independent authorization. Existing rules were not changed or deployed by this patch.

## Still outstanding
Canonical indexed field migration, full database search/filtering, User Front cursor pagination, bounded Telecalling queues and follow-up history, Admin dashboard aggregates, explicit security rules, complete index manifest, integration/build/load testing. Do not classify this patch as final Release 1. No Release 2 work included.
