/** One Deal Won lead may contain multiple travel documents but never multiple bookings.
 * Travel documents have no independent won count and never update commercial amounts.
 * Pure, platform-independent operations to validate and seed voucher / itinerary content.
 */
const clean = value => String(value ?? '').trim();
const dateOnly = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''; 
export const DOCUMENT_TYPES = ['hotel_voucher', 'itinerary', 'transfer_voucher', 'activity_voucher'];
export const DOCUMENT_STATES = ['draft', 'approved', 'issued'];
export const defaultHotelPolicies = [
  'Please present the hotel confirmation number and valid identification at check-in.',
  'Check-in and check-out times are as confirmed for this specific hotel.',
  'Early check-in and late check-out are subject to hotel availability and any applicable charges.',
  'Cancellation, no-show, early departure and refund conditions follow the confirmed booking policy.',
  'Any security deposit or local destination fee must be confirmed with the hotel before travel.',
  'For late arrivals or changes, contact DreamTrawell reservations so that the hotel can be notified.'
];
export function isWonBookingLead(lead = {}) {
  const stage = clean(lead.stage || lead.status || lead.leadStatus).toLowerCase().replace(/[\s-]+/g, '_');
  return ['converted', 'closed_won', 'won', 'deal_won', 'booking_confirmed'].includes(stage);
}
export function hotelDraftFromLead(lead = {}) {
  return {
    type: 'hotel_voucher', status: 'draft', revision: 1,
    bookingId: clean(lead.bookingId || lead.bookingReference || lead.leadCode || lead.id),
    destination: clean(lead.destinationName || lead.destination),
    passengerCount: clean(lead.pax || lead.totalPax || lead.numberOfPax || ''),
    guestNames: clean(lead.guestNames || lead.customerName || lead.guestName || lead.clientName || ''),
    hotelName: '', hotelAddress: '', city: '', starRating: '',
    hotelConfirmation: '', checkIn: '', checkInTime: '', checkOut: '', checkOutTime: '',
    rooms: '1', roomCategory: '', mealPlan: '',
    remarks: '', policies: defaultHotelPolicies.join('\n'),
    emergencyPhone: '+91 9137429901', supportEmail: 'Operations@Dreamtrawelldestination.Com'
  };
}
export function itineraryDraftFromLead(lead = {}) {
  return {
    type: 'itinerary', status: 'draft', revision: 1,
    bookingId: clean(lead.bookingId || lead.bookingReference || lead.leadCode || lead.id),
    title: clean(lead.destinationName || lead.destination) ? `${clean(lead.destinationName || lead.destination)} - Final Travel Itinerary` : 'Final Travel Itinerary',
    destination: clean(lead.destinationName || lead.destination),
    guestNames: clean(lead.guestNames || lead.customerName || lead.guestName || lead.clientName),
    passengerCount: clean(lead.pax || lead.totalPax || lead.numberOfPax),
    arrivalDate: dateOnly(lead.travelStartDate), departureDate: dateOnly(lead.travelEndDate),
    meetingDetails: '', emergencyPhone: '+91 9137429901', supportEmail: 'Operations@Dreamtrawelldestination.Com',
    days: [newItineraryDay(1)], inclusions: '', exclusions: '', travelNotes: ''
  };
}
export function newItineraryDay(number = 1) {
  return { id: `day-${number}-${Date.now()}`, title: '', date: '', pickup: '', transfers: '', sightseeing: '', meals: '', hotel: '', remarks: '' };
}
export const isServiceVoucher = type => ['transfer_voucher','activity_voucher'].includes(type);
export const documentLabel = type => ({hotel_voucher:'Hotel Voucher',itinerary:'Final Itinerary',transfer_voucher:'Transfer Voucher',activity_voucher:'Activity Voucher'}[type] || 'Travel Document');
export const serviceFields = [['serviceName','Service name'],['serviceDate','Service date'],['serviceTime','Local pickup / meeting time'],['meetingPoint','Meeting point'],['confirmation','Confirmation reference'],['serviceDetails','Service details'],['remarks','Guest instructions']];
export function serviceDraftFromLead(lead={}, type='transfer_voucher') {
  if (!isServiceVoucher(type)) throw new Error('Invalid service voucher type');
  const base=hotelDraftFromLead(lead);
  return {type,status:'draft',revision:1,bookingId:base.bookingId,destination:base.destination,guestNames:base.guestNames,passengerCount:base.passengerCount,emergencyPhone:base.emergencyPhone,supportEmail:base.supportEmail,...Object.fromEntries(serviceFields.map(([key])=>[key,'']))};
}
export function validateBookingDocument(document = {}, { issue = false } = {}) {
  const missing = [];
  if (!DOCUMENT_TYPES.includes(document.type)) missing.push('Document type');
  if (!clean(document.bookingId)) missing.push('Booking ID');
  if (!clean(document.guestNames)) missing.push('Guest details');
  if (document.type === 'hotel_voucher') {
    for (const [key,label] of [['hotelName','Hotel name'],['hotelAddress','Hotel address'],['city','City'],['hotelConfirmation','Hotel confirmation number'],['checkIn','Check-in date'],['checkInTime','Check-in time'],['checkOut','Check-out date'],['checkOutTime','Check-out time'],['rooms','Number of rooms'],['roomCategory','Room category'],['mealPlan','Meal plan']]) {
      if (!clean(document[key])) missing.push(label);
    }
    if (clean(document.checkIn) && clean(document.checkOut) && document.checkOut <= document.checkIn) missing.push('Check-out must be after check-in');
    if (clean(document.rooms) && (!Number.isInteger(Number(document.rooms)) || Number(document.rooms) < 1)) missing.push('Valid room count');
  }
  if (document.type === 'itinerary') {
    if (!clean(document.title)) missing.push('Itinerary title');
    if (!Array.isArray(document.days) || document.days.length === 0) missing.push('At least one itinerary day');
    (document.days || []).forEach((day,i) => {
      if (!clean(day.title)) missing.push(`Day ${i+1} title`);
      if (!clean(day.sightseeing) && !clean(day.transfers) && !clean(day.remarks) && !clean(day.hotel)) missing.push(`Day ${i+1} activities or instructions`);
    });
    if (clean(document.arrivalDate) && clean(document.departureDate) && document.departureDate < document.arrivalDate) missing.push('Departure date must not precede arrival');
  }
  if (isServiceVoucher(document.type)) {
    for (const [key,label] of serviceFields.slice(0,6)) if (!clean(document[key])) missing.push(label);
  }
  // Drafts are intentionally allowed to be incomplete.
  return { valid: issue ? missing.length === 0 : DOCUMENT_TYPES.includes(document.type), missing };
}
export function customerSafeBookingDocument(document = {}) {
  // Only explicitly selected guest-facing fields can enter the generated PDF.
  const fields = document.type === 'hotel_voucher'
    ? ['type','status','revision','bookingId','destination','passengerCount','guestNames','hotelName','hotelAddress','city','starRating','hotelConfirmation','checkIn','checkInTime','checkOut','checkOutTime','rooms','roomCategory','mealPlan','remarks','policies','emergencyPhone','supportEmail']
    : isServiceVoucher(document.type) ? ['type','status','revision','bookingId','destination','guestNames','passengerCount','emergencyPhone','supportEmail',...serviceFields.map(([key])=>key)]
    : ['type','status','revision','bookingId','title','destination','guestNames','passengerCount','arrivalDate','departureDate','meetingDetails','emergencyPhone','supportEmail','days','inclusions','exclusions','travelNotes'];
  return Object.fromEntries(fields.filter(key => document[key] !== undefined).map(key => [key,key==='days' ? (Array.isArray(document.days)?document.days:[]).map(day=>Object.fromEntries(['id','title','date','pickup','transfers','sightseeing','meals','hotel','remarks'].filter(k=>day?.[k]!==undefined).map(k=>[k,clean(day[k])]))) : document[key]]));
}
export function safeDocumentFilename(doc = {}) {
  const kind = documentLabel(doc.type).replace(/ /g,'_');
  return `DreamTrawell_${kind}_${clean(doc.bookingId || 'Booking').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,60)}_R${Number(doc.revision) || 1}.pdf`;
}
