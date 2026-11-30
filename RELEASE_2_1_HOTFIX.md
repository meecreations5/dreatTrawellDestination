# Release 2.1 - Import Centre hotfix

Base: Release 2 Bulk Upload Candidate, 30 November 2026.

- Redesigned Import Centre with scoped CSS independent of Tailwind utility generation, file drop, local column mapping and first-five-row preview, responsive history table, filename/status filters, progress and retry actions.
- New callable `agentImportHealth` in us-central1 distinguishes disabled background imports from connectivity failures. The UI stops polling while unavailable, provides actionable error messages, allows local CSV preparation, and blocks job mutations until ready.
- Explicit region for import callables and worker. Two fail-closed environment flags now required: DT_AGENT_IMPORT_ENABLED and DT_AGENT_IMPORT_RULES_VERIFIED. Do not set either to true under current permissive rules. The second flag is an operator acknowledgement, not automated verification of security rules.
- Existing small-file importer remains available; do not run it concurrently with background jobs. All prior Release 2 limitations continue to apply.

## Deployment
Deploy frontend via normal workflow. Deploy the health callable from project root: `firebase deploy --only functions:agentImportHealth --project dreamtrawel-c646f`. To apply backend gate to all existing import endpoints and scheduled worker, also deploy `firebase deploy --only functions:agentImportStart,functions:agentImportChunk,functions:agentImportAction,functions:agentImportStatus,functions:agentImportResults,functions:agentImportWorker --project dreamtrawel-c646f` (quote the --only argument in PowerShell). Do not enable background imports. Review logs with `firebase functions:log --only agentImportHealth --project dreamtrawel-c646f` if readiness fails. Verify project ID before deployment.

## Verification and remaining gaps
145 unit tests passed, including four new UI helper tests. JSX parse and backend syntax passed. Next.js production build failed because dependencies are not installed (`next: not found`). No live function logs, browser test, actual import, native Excel reader or production rules replacement. Exact cause of the original internal error remains unconfirmed. No live configuration or data modified. Security hardening and actual background import validation remain outstanding.
