import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentAudit, auditAgent } from '../lib/agentIndexAudit.mjs';
test('audit preserves legacy assignments, exclusions and deleted records', () => {
 const c = createAgentAudit();
 for (const a of [{assignedTo:'legacy@example.com'}, {assignedToUid:'u1'}, {genericContact:{phone:'9876543210'}}, {telecallerLastOutcome:'do_not_contact'}, {deleted:true}]) auditAgent(c,a);
 assert.equal(c.total,5); assert.equal(c.assigned,2); assert.equal(c.assignedWithoutUid,1); assert.equal(c.unassigned,2); assert.equal(c.contactableQueue,1); assert.equal(c.queueWithPhone,1); assert.equal(c.deleted,1);
});
test('audit detects incompatible legacy ownership and follow-up fields', () => {
 const c = createAgentAudit();
 for (const a of [{assignedToUid:'a',accountManagerUid:'b'}, {telecallerFollowUpAt:'2026-12-01',telecallerQualification:'qualified'}, {telecallerFollowUpAt:'invalid'}, {telecallerFollowUpAt:'2026-12-01',telecallerLastOutcome:'do_not_contact'}]) auditAgent(c,a);
 assert.equal(c.conflictingOwnerUids,1); assert.equal(c.followUps,2); assert.equal(c.invalidFollowUpAt,1); assert.equal(c.followUpsWithoutCaller,2); assert.equal(c.eligibleFollowUps,1); assert.equal(c.qualifiedQueue,1);
});
