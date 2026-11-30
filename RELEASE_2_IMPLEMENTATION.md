# Release 2 — Bulk upload implementation candidate

Base: Release 1 Scoped Query Candidate. This is a development candidate, not production-certified.

## Implemented
- Admin import centre: CSV UTF-8, column mapping, template, 30,000-row parser limit, resumable same-session file submission, preview counts, explicit confirmation, polling, job history, row-result CSV, and cancellation/retry of eligible jobs.
- Callable functions restrict new import requests to active admin/super_admin user records. A scheduled worker processes jobs after submission, scans legacy agents in bounded document-ID pages, creates hashed contact/name+city lookup documents, validates rows, reserves duplicate keys, and imports accepted rows in transactions with deterministic document IDs, shared agent-code counter, row state and counts. Existing agents are never overwritten. All imported agents are unassigned.
- CSV supports quoted multiline fields and escaped quotes. Email and Indian phone normalization, conservative duplicate matching including all legacy SPOCs, and report formula neutralization. Invalid rows and matching contacts/agency+city are blocked; no automated merging.
- Existing small CSV importer retained at /admin/travel-agents/bulk-upload/legacy as temporary compatibility fallback. It is not safe for large imports and must not run during a background import.

## Required before enabling new importer
1. Existing production rules permit every authenticated user to read/write all Firestore records. This can bypass admin checks by changing user role documents or job state. Do NOT enable this importer under those rules. Replace the permissive recursive match with explicit permissions, protect users, counters, travelAgents, and deny all client reads/writes to agentImportJobs (including subcollections) and agentImportControl. An explicit deny alone does not override the existing allow. Verify all old CRM workflows and rules with Emulator tests before deployment. No replacement rules are included or deployed here.
2. Ensure Cloud Functions scheduled functions / Cloud Scheduler billing and deployment are available. Deploy new callables and worker only after security review. Set DT_AGENT_IMPORT_ENABLED=true in the Functions environment only after these prerequisites. Default is disabled. Do not expose the old importer to concurrent writes while validating/importing; freeze all manual agent creates/edits/imports during the job because the duplicate index is a per-job snapshot, not a live index. This also avoids legacy agent-code counter races. No live writes performed here.
3. Run npm ci at project root and functions, npm run build, npm run test:all, functions lint, and integration tests in a non-production environment. Validate worker scheduling, concurrent requests, retry behavior and permissions. Run a real 30k import and reconcile counts before production use. No claim of actual throughput or cost is made.

## Limitations / remaining scope
- Native XLSX not implemented; save Excel as CSV UTF-8. No new dependency added.
- Upload itself requires browser until all chunks submitted; retry in same session, cancel/restart after page reload. Server processing continues independently after validation submission.
- Per-job indexed duplicate lookup, not permanent searchable index. Full database lookup in Admin/User Front, global pagination, dashboard aggregation, 200k-scale testing remain open. Existing 16 indexes preserved unchanged; current new queries use single-field indexes or document ID ordering. No new composite indexes needed for these specific query shapes.
- Job history shows up to 100 records for the signed-in administrator; no global history, TTL cleanup, manual duplicate merge/review or update-missing-fields workflow. Data retained in job subcollections; define retention before production.
- Background worker currently sequential transactional rows, not bulk batch writes; no Firestore load/throughput test. One job at a time. Duplicate detection is conservative; same agency and city with distinct contacts is blocked for review via report.
- No production build: Next.js dependencies unavailable. No live Firebase, storage, scheduler, security or browser tests. Unit suite includes 30k CSV parsing/mapping only, not actual database import.
