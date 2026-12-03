# Release 6.3.1 — security candidate (NOT FOR PRODUCTION)
Base: Release 6.3. No live changes. Candidate rules deny unmatched access, all direct import-job access and all client user writes. Public destination and branding media retained; Firestore public destinations require published + active. Storage uploads scoped by UID; financial files restricted to finance/admin; lead files scoped by lead. These are conservative drafts, not a complete authorization implementation.

## Blockers
- Existing functions/index.js creates user documents with random document IDs; candidate rules and agentImport.cjs assume users/{Auth UID}. Verify and migrate canonical identities via trusted server tooling after checking role records against authoritative staff list. Existing rules allowed self-escalation, so do not blindly trust current roles. Existing user login email lookups and team directory queries may fail; scope and migrate them. Do not copy legacy role data blindly.
- Firestore rules are not filters: unscoped list queries in existing pages will fail. Telecalling unassigned queue, assignment, client counters, booking document writes, payment updates, public enquiry writes, SEO/HR/template role compatibility, settings and legacy document reads need explicit reconciliation. Booking writes intentionally disabled. Lead document fields may contain financial information; field-level confidentiality needs separate documents/server projections. Lead field allowlists and payment audit immutability require further work. Storage download-token URLs can bypass rules; audit and revoke exposed tokens as appropriate. Repository access is staff-wide pending document ACL mapping. Public media paths need actual file audit.
- No Firebase CLI or emulator dependencies installed here; rules not compiled or evaluated. Existing JS tests and new static checks are not proof of security. No 30k test, no production build, no deployment. No activation flags changed.
- firestore.indexes.json is previously supplied index snapshot, not verified live. Do not deploy it until compared with current indexes.

## Local test only
Default firebase.json intentionally unchanged to avoid accidental rules deployment. Candidate config is firebase.security-candidate.json. Install Firebase CLI and local test dependencies in a disposable copy, then run:
```
npm install
npm install --no-save @firebase/rules-unit-testing
firebase emulators:exec --config firebase.security-candidate.json --project demo-dreamtrawell-security --only firestore,storage "node security-tests/emulator.mjs"
```
Smoke harness is unrun and not comprehensive. Expand it for every role, every client query, all state transitions, direct import access, disabled users, legacy UID migration, public website and financial data. Inspect actual deployed rules and IAM, backup records, and test on an isolated project before rollout. If exposure is suspected, investigate access logs and revoke compromised credentials/tokens. Keep import flags false until independently verified. Do not deploy these drafts to dreamtrawel-c646f.
