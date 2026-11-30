import { isAssignedAgentRecord, getAssignedIdentity } from './agentAssignment.mjs';
import { isAgentContactable } from './telecallingCore.mjs';
import { hasTelecallingPhone } from './telecallingContacts.mjs';
import { telecallingTimeMs } from './telecallingActivity.mjs';
export const createAgentAudit = () => ({ total:0, deleted:0, assigned:0, unassigned:0, assignedWithoutUid:0, contactableQueue:0, queueWithPhone:0, missingAgencyName:0, missingCreatedAt:0, conflictingOwnerUids:0, missingStatus:0, missingLastCallAt:0, followUps:0, invalidFollowUpAt:0, followUpsWithoutCaller:0, eligibleFollowUps:0, qualifiedQueue:0 });
export function auditAgent(counts, a) {
    counts.total++;
    if (a.deleted || a.isDeleted) { counts.deleted++; return; }
    if (!a.agencyName) counts.missingAgencyName++;
    if (!a.createdAt) counts.missingCreatedAt++;
    if (!a.status && !a.agentStatus) counts.missingStatus++;
    if (telecallingTimeMs(a.telecallerLastCallAt) == null) counts.missingLastCallAt++;
    const id = getAssignedIdentity(a);
    if (new Set([id.assignedToUid, id.accountManagerUid, id.relationshipManagerUid].filter(Boolean)).size > 1) counts.conflictingOwnerUids++;
    const due = telecallingTimeMs(a.telecallerFollowUpAt);
    if (a.telecallerFollowUpAt != null && a.telecallerFollowUpAt !== '' && due == null) counts.invalidFollowUpAt++;
    if (due != null) {
      counts.followUps++;
      if (!a.telecallerLastCalledByUid) counts.followUpsWithoutCaller++;
    }
    if (isAssignedAgentRecord(a)) {
      counts.assigned++;
      if (!id.assignedToUid && !id.accountManagerUid && !id.relationshipManagerUid) counts.assignedWithoutUid++;
    } else {
      counts.unassigned++;
      if (isAgentContactable(a)) { counts.contactableQueue++; if (hasTelecallingPhone(a)) counts.queueWithPhone++; if (due != null) counts.eligibleFollowUps++; if (a.telecallerQualification === "qualified") counts.qualifiedQueue++; }
    }
}
