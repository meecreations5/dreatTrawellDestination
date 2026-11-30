// Read-only; uses Application Default Credentials for the explicitly selected staging project.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldPath } from 'firebase-admin/firestore';
import { createAgentAudit, auditAgent } from "../lib/agentIndexAudit.mjs";
const projectId = process.env.DT_AUDIT_PROJECT;
if (!projectId || process.env.DT_AUDIT_CONFIRM !== projectId) throw new Error('Set DT_AUDIT_PROJECT and matching DT_AUDIT_CONFIRM explicitly. Use staging.');
const db = getFirestore(initializeApp({ credential: applicationDefault(), projectId }));
const counts = createAgentAudit();
let cursor;
for (;;) {
  let q = db.collection('travelAgents').orderBy(FieldPath.documentId()).limit(200);
  if (cursor) q = q.startAfter(cursor);
  const snap = await q.get();
  for (const doc of snap.docs) {
    auditAgent(counts, doc.data());
  }
  if (snap.size < 200) break;
  cursor = snap.docs.at(-1);
}
console.log(JSON.stringify({ projectId, ...counts }, null, 2));
