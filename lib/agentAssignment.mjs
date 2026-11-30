/** Canonical, non-destructive Travel Agent assignment interpretation.
 * Older imported records can store only an email or an assignmentStatus.
 * Unknown status without an owner is NOT automatically assigned.
 */
const clean = value => String(value ?? '').trim();
const identityKeys = ['assignedToUid', 'accountManagerUid', 'assignedToEmail', 'assignedToName', 'assignedTo', 'relationshipManagerUid', 'relationshipManagerEmail'];
const emptyLabels = new Set(['', 'unassigned', 'not assigned', 'none', 'null', 'n/a', '-', '—', 'pending assignment']);
export function meaningfulAssignee(value) {
  const raw = clean(value);
  return raw && !emptyLabels.has(raw.toLowerCase()) ? raw : '';
}
export function getAssignedIdentity(agent = {}) {
  const found = {};
  for (const key of identityKeys) found[key] = meaningfulAssignee(agent?.[key]);
  return found;
}
export function isAssignedAgentRecord(agent = {}) {
  const values = Object.values(getAssignedIdentity(agent));
  if (values.some(Boolean)) return true;
  const status = clean(agent?.assignmentStatus).toLowerCase().replace(/[\s-]+/g, '_');
  return ['assigned', 'reassigned', 'on_hold'].includes(status);
}
export function isAgentOwnedByUser(agent = {}, user = {}) {
  if (!isAssignedAgentRecord(agent)) return false;
  const ids = [user?.uid, user?.id, user?.userId].map(meaningfulAssignee).filter(Boolean).map(v => v.toLowerCase());
  const emails = [user?.email, user?.workEmail, user?.officialEmail].map(meaningfulAssignee).filter(Boolean).map(v => v.toLowerCase());
  const identity = getAssignedIdentity(agent);
  const agentIds = [identity.assignedToUid, identity.accountManagerUid, identity.relationshipManagerUid].map(v => v.toLowerCase()).filter(Boolean);
  if (ids.some(id => agentIds.includes(id))) return true;
  const agentEmails = [identity.assignedToEmail, identity.relationshipManagerEmail, identity.assignedTo].map(v => v.toLowerCase()).filter(Boolean);
  if (emails.some(email => agentEmails.includes(email))) return true;
  // Legacy records without a stored UID/email may have the assignee's name only.
  // Avoid using ambiguous names when an explicit identity is present.
  if (agentIds.length || agentEmails.some(v => v.includes('@'))) return false;
  const names = [user?.name, user?.fullName, user?.displayName, user?.employeeName].map(meaningfulAssignee).filter(Boolean).map(v => v.toLowerCase());
  return names.some(name => name === identity.assignedToName.toLowerCase() || name === identity.assignedTo.toLowerCase());
}
