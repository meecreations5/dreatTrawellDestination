import test from 'node:test';
import assert from 'node:assert/strict';
import { isAssignedAgentRecord, isAgentOwnedByUser } from '../lib/agentAssignment.mjs';
import { isAgentUnassigned, isHandoffEligible } from '../lib/telecallingCore.mjs';
import { buildTelecallingActivityLists } from '../lib/telecallingActivity.mjs';
import {
  customerSafeBookingDocument, defaultHotelPolicies, hotelDraftFromLead,
  itineraryDraftFromLead, isWonBookingLead, validateBookingDocument, safeDocumentFilename
} from '../lib/bookingOperationsCore.mjs';

test('assigned-to-email legacy records are not callable in Telecalling', () => {
  assert.equal(isAssignedAgentRecord({assignedToEmail:'user@example.com'}),true);
  assert.equal(isAgentUnassigned({assignedToEmail:'user@example.com'}),false);
  assert.equal(isHandoffEligible({assignedToEmail:'user@example.com',telecallerQualification:'qualified'}),false);
});
test('assigned-status-only legacy records are excluded; explicit Unassigned is available', () => {
  assert.equal(isAssignedAgentRecord({assignmentStatus:'Assigned'}),true);
  assert.equal(isAssignedAgentRecord({assignmentStatus:'Reassigned'}),true);
  assert.equal(isAssignedAgentRecord({assignmentStatus:'On Hold'}),true);
  assert.equal(isAssignedAgentRecord({assignedTo:'Unassigned',assignmentStatus:'Unassigned'}),false);
  assert.equal(isAgentUnassigned({assignedToName:'—',assignmentStatus:'Unassigned'}),true);
});
test('manager sees only own assignment by UID or email, never another managers', () => {
  const user={uid:'own-uid',email:'manager@example.com',name:'Mr A'};
  assert.equal(isAgentOwnedByUser({assignedToUid:'own-uid'},user),true);
  assert.equal(isAgentOwnedByUser({assignedToEmail:'MANAGER@example.com'},user),true);
  assert.equal(isAgentOwnedByUser({assignedToUid:'other-uid',assignedToName:'Mr A'},user),false);
  assert.equal(isAgentOwnedByUser({assignmentStatus:'Assigned'},user),false);
});
test('handed-over agents disappear from the active queue but remain in own call history', () => {
  const agent={id:'agency-1',assignedToEmail:'manager@example.com',telecallerLastCalledByUid:'tele-1',telecallerLastCallAt:new Date(),telecallerLastOutcome:'interested',telecallerQualification:'qualified'};
  const list=buildTelecallingActivityLists({agents:[agent],userUid:'tele-1'});
  assert.equal(list.queue.length,0);assert.equal(list.followups.length,0);assert.equal(list.interested.length,0);assert.equal(list.called.length,1);
});
test('won lead alone can start post-booking documents', () => {
  assert.equal(isWonBookingLead({stage:'converted'}),true);
  assert.equal(isWonBookingLead({stage:'closed_won'}),true);
  assert.equal(isWonBookingLead({stage:'quote_sent'}),false);
  assert.equal(isWonBookingLead({stage:'payment_pending'}),false);
});
test('voucher is a separate document against one lead, not an additional booking', () => {
  const voucher=hotelDraftFromLead({leadCode:'DT-123',destination:'Thailand',customerName:'Guest A',vendorCostInr:999});
  assert.equal(voucher.bookingId,'DT-123');assert.equal(voucher.type,'hotel_voucher');
  assert.equal(voucher.hotelConfirmation,'');
  assert.equal(voucher.checkInTime,'');
  assert.equal(defaultHotelPolicies.some(term=>term.toLowerCase().includes('dubai')),false);
  assert.equal('vendorCostInr' in voucher,false);
  assert.equal(validateBookingDocument(voucher).valid,true);
  assert.equal(validateBookingDocument(voucher,{issue:true}).valid,false);
});
test('voucher approval requires hotel confirmation, dates, local times and guest details', () => {
  const voucher={...hotelDraftFromLead({leadCode:'DT-123',guestName:'Guest A'}),hotelName:'Hotel X',hotelAddress:'Street 1',city:'Phuket',hotelConfirmation:'HCN123',checkIn:'2027-01-04',checkInTime:'14:00',checkOut:'2027-01-08',checkOutTime:'11:00',rooms:'1',roomCategory:'Deluxe',mealPlan:'Breakfast'};
  assert.equal(validateBookingDocument(voucher,{issue:true}).valid,true);
  assert.equal(validateBookingDocument({...voucher,checkOut:'2027-01-02'},{issue:true}).valid,false);
});
test('itinerary requires at least one real day with activity information', () => {
  const data=itineraryDraftFromLead({leadCode:'DT-123',customerName:'Guest A',destination:'Thailand'});
  assert.equal(validateBookingDocument(data,{issue:true}).valid,false);
  const complete={...data,days:[{id:'1',title:'Arrival',transfers:'Airport to hotel'}]};
  assert.equal(validateBookingDocument(complete,{issue:true}).valid,true);
});
test('PDF fields cannot accidentally expose financial or vendor-internal fields',()=>{
  const data={...hotelDraftFromLead({leadCode:'DT-123'}),vendorCostInr:8000,internalMargin:6000,vendorPhone:'123',supplierRate:4000,hotelName:'Hotel X'};
  const clean=customerSafeBookingDocument(data);
  assert.equal(clean.hotelName,'Hotel X');
  assert.equal('vendorCostInr' in clean,false);
  assert.equal('internalMargin' in clean,false);
  assert.equal('supplierRate' in clean,false);
  assert.match(safeDocumentFilename(data),/Hotel_Voucher_DT-123_R1\.pdf$/);
});
