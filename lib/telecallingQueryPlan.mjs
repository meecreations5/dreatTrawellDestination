// Each non-queue view uses existing persisted fields; never infer ownership
// from assignment. Historical calls use actual agent document IDs.
export function telecallingQueryPlan({ view, uid, adminView, isTelecaller, calledAgentIds = [] }) {
  const own = { field: 'telecallerLastCalledByUid', op: '==', value: uid };
  const history = [...new Set(calledAgentIds.filter(id => typeof id === 'string' && id && !id.includes('/')))];
  const chunks = [];
  for (let i = 0; i < history.length; i += 30) chunks.push({ ids: history.slice(i, i + 30) });
  if (view === 'queue') return [{ queue: true }];
  if (view === 'handed') return [isTelecaller ? { field: 'telecallerHandoffByUid', op: '==', value: uid } : { order: 'telecallerHandoffByUid' }];
  if (view === 'followups') return [adminView ? { order: 'telecallerFollowUpAt' } : own];
  if (view === 'interested' && adminView) return [{ field: 'telecallerQualification', op: '==', value: 'qualified' }];
  return [own, ...chunks];
}
