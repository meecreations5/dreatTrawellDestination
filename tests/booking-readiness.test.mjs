import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookingReadiness} from '../lib/bookingReadiness.mjs';
import {serviceDraftFromLead,validateBookingDocument,customerSafeBookingDocument,safeDocumentFilename} from '../lib/bookingOperationsCore.mjs';
test('only issued document types count and irrelevant services excluded',()=>{const r=bookingReadiness([{type:'itinerary',status:'approved'},{type:'hotel_voucher',status:'issued'}],['hotel_voucher','hotel_voucher']);assert.equal(r.total,2);assert.equal(r.completed,1);assert.equal(r.documentReady,false)});
test('service voucher approval requires complete service details',()=>{const d=serviceDraftFromLead({leadCode:'DT1',guestName:'Guest'},'transfer_voucher');assert.equal(validateBookingDocument(d,{issue:true}).valid,false);Object.assign(d,{serviceName:'Airport transfer',serviceDate:'2026-12-01',serviceTime:'10:00',meetingPoint:'Arrival hall',confirmation:'ABC',serviceDetails:'Private car'});assert.equal(validateBookingDocument(d,{issue:true}).valid,true);assert.match(safeDocumentFilename(d),/Transfer_Voucher/);assert.equal('cost' in customerSafeBookingDocument({...d,cost:200}),false)});
test('nested itinerary fields are allowlisted',()=>{const d=customerSafeBookingDocument({type:'itinerary',days:[{title:'Arrival',vendorCost:500}]});assert.deepEqual(d.days,[{title:'Arrival'}])});
