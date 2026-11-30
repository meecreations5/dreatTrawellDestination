import test from 'node:test';
import assert from 'node:assert/strict';
import { TELECALL_OUTCOMES, getTelecallExclusionStatus, isAgentContactable, validateTelecall } from '../lib/telecallingCore.mjs';
import { buildTelecallingActivityLists } from '../lib/telecallingActivity.mjs';

const cases = {
  invalid_number: 'invalid_number',
  wrong_details: 'wrong_details',
  wrong_contact_person: 'wrong_details',
  business_shut_down: 'business_shut_down',
  temporarily_closed: 'temporarily_closed',
  duplicate: 'duplicate',
  do_not_contact: 'do_not_contact',
  not_interested: 'not_interested'
};
for (const [outcome, status] of Object.entries(cases)) {
  test(`${outcome} has a select option, suppresses calling, and forbids a follow-up`, () => {
    assert.ok(TELECALL_OUTCOMES.some(o => o.value === outcome));
    assert.equal(getTelecallExclusionStatus(outcome), status);
    assert.equal(isAgentContactable({status}), false);
    assert.equal(isAgentContactable({telecallerLastOutcome: outcome}), false);
    assert.throws(() => validateTelecall({outcome, summary:'Confirmed with the contact', followUpAt:'2027-01-01T10:00'}), /cannot have a new Telecalling follow-up/);
    assert.doesNotThrow(() => validateTelecall({outcome, summary:'Confirmed with the contact'}));
    const agent = {id:'a', status, telecallerLastOutcome:outcome, telecallerLastCalledByUid:'caller1'};
    const buckets = buildTelecallingActivityLists({agents:[agent], userUid:'caller1'});
    assert.equal(buckets.queue.length,0);
    assert.equal(buckets.excluded.length,1);
    assert.equal(buckets.called.length,1);
  });
}
test('new unassigned valid agent remains callable', () => {
  assert.equal(isAgentContactable({status:'active'}),true);
});
