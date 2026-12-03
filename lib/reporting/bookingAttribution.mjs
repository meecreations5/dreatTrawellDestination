const clean=v=>String(v??'').trim();
export function captureBookingAttribution(lead={},date=''){
 return {version:1,wonDateKey:clean(date),generatorUid:clean(lead.createdByUid),generatorName:clean(lead.createdByName),converterUid:clean(lead.assignedToUid),converterName:clean(lead.assignedToName),converterRole:clean(lead.assignedToRole),source:'confirmation_snapshot'};
}
export function bookingAttribution(lead={}){
 const s=lead.bookingAttribution;
 if(s?.version===1)return s;
 return {generatorUid:clean(lead.createdByUid),generatorName:clean(lead.createdByName),converterUid:clean(lead.dealWonExecutiveUid),converterName:clean(lead.dealWonExecutiveName),converterRole:'',source:'legacy_recorded_fields'};
}
