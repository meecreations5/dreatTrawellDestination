import { isAgentUnassigned, isAgentContactable, getTelecallOutcome } from './telecallingCore.mjs';
import { hasTelecallingPhone } from './telecallingContacts.mjs';
import { telecallingTimeMs } from './telecallingActivity.mjs';
export const CLAIM_MS = 15 * 60 * 1000;
export function claimBlocked(a, uid, now = Date.now()) {
  return Boolean(a?.telecallerClaimUid && a.telecallerClaimUid !== uid && (telecallingTimeMs(a.telecallerClaimUntil) ?? 0) > now);
}
export function callPriority(a, uid, now = Date.now(), retryHours = 24) {
  if (!a || a.deleted || a.isDeleted || !isAgentUnassigned(a) || !isAgentContactable(a) || !hasTelecallingPhone(a) || claimBlocked(a, uid, now)) return Infinity;
  const due = telecallingTimeMs(a.telecallerFollowUpAt);
  const last = telecallingTimeMs(a.telecallerLastCallAt);
  if (due != null) return a.telecallerLastCalledByUid === uid && due <= now ? 0 : Infinity;
  if (a.telecallerQualification === 'qualified') return Infinity; // pending assignment, not general prospecting
  if (last == null) return 1;
  if (['busy','no_answer','switched_off'].includes(a.telecallerLastOutcome) && now - last >= retryHours*60*60*1000) return 2;
  return Infinity;
}
export function rankCalls(rows, uid, now = Date.now(), retryHours = 24) {
  return rows.filter(a => Number.isFinite(callPriority(a,uid,now,retryHours))).sort((a,b)=>callPriority(a,uid,now,retryHours)-callPriority(b,uid,now,retryHours) || (telecallingTimeMs(a.telecallerFollowUpAt) ?? telecallingTimeMs(a.telecallerLastCallAt) ?? 0)-(telecallingTimeMs(b.telecallerFollowUpAt) ?? telecallingTimeMs(b.telecallerLastCallAt) ?? 0) || String(a.id).localeCompare(String(b.id)));
}
export function dailyCallStats(rows, now = Date.now()) {
  const day = t => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
  const today = rows.filter(r=>r.source==='telecalling' && telecallingTimeMs(r.createdAt)!=null && day(telecallingTimeMs(r.createdAt))===day(now));
  const connected = today.filter(r=>r.callConnected===true || getTelecallOutcome(r.callSourceOutcome)?.connected===true);
  const unique = rs => new Set(rs.map(r=>r.agentId).filter(Boolean)).size;
  return { attempts:today.length, unique:unique(today), connected:connected.length, interested:unique(connected.filter(r=>r.callSourceOutcome==='interested')), rate:today.length?Math.round(1000*connected.length/today.length)/10:0 };
}
export function normalizeQualification(value = {}) {
  const allowed=['FIT','Group','MICE','Domestic','International'];
  return { segments:allowed.filter(x=>Array.isArray(value.segments)&&value.segments.includes(x)), potential:['low','medium','high','unknown'].includes(value.potential)?value.potential:'unknown', profileShared:value.profileShared===true, destinations:String(value.destinations||'').trim().slice(0,300) };
}
