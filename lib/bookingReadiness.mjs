export const SERVICE_TYPES = ['hotel_voucher','transfer_voucher','activity_voucher'];
export function bookingReadiness(documents=[], requiredServices=[]) {
  const required=['itinerary',...new Set(requiredServices.filter(t=>SERVICE_TYPES.includes(t)))];
  const tasks=required.map(type=>({type,complete:documents.some(d=>d.type===type && d.status==='issued')}));
  return {tasks,completed:tasks.filter(t=>t.complete).length,total:tasks.length,documentReady:tasks.every(t=>t.complete)};
}
