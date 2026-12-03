import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCallingSettings,indiaDayRange,teamCallReport} from '../lib/telecallingManagement.mjs';
import {callPriority} from '../lib/telecallingProductivity.mjs';
const now=Date.parse('2026-11-30T10:00:00Z');
test('settings defaults and bounds',()=>{assert.deepEqual(normalizeCallingSettings({dailyTarget:0,retryHours:169}),{dailyTarget:75,retryHours:24});assert.deepEqual(normalizeCallingSettings({dailyTarget:'90',retryHours:'12'}),{dailyTarget:90,retryHours:12});});
test('IST midnight is 18:30 UTC',()=>{assert.equal(indiaDayRange(now).start,Date.parse('2026-11-29T18:30:00Z'));});
test('retry interval configurable',()=>{const a={id:'a',phone:'9876543210',telecallerLastCallAt:now-3*3600000,telecallerLastOutcome:'busy'};assert.equal(callPriority(a,'u',now,2),2);assert.equal(callPriority(a,'u',now,4),Infinity);});
test('report distinguishes calls, agents, qualifications and handovers',()=>{const row={source:'telecalling',agentId:'a',createdByUid:'u',createdAt:now,callSourceOutcome:'interested',qualificationDetails:{},telecallingFollowUpCompleted:true};const report=teamCallReport([row,{...row,telecallingFollowUpCompleted:false},{...row,createdAt:now-86400000}],[{source:'telecalling',createdAt:now,agentId:'a',assignedByUid:'u'}],[{uid:'u',name:'User'},{uid:'v',name:'Idle'}],now);assert.equal(report[0].attempts,2);assert.equal(report[0].unique,1);assert.equal(report[0].qualified,1);assert.equal(report[0].handedOver,1);assert.equal(report[0].followupsCompleted,1);assert.equal(report[1].attempts,0);});
