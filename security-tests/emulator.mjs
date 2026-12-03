// Run against local emulator only, never production. Requires @firebase/rules-unit-testing and firebase.
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,deleteDoc} from 'firebase/firestore';
import {ref,uploadBytes,getBytes} from 'firebase/storage';
import {readFileSync} from 'node:fs';
if(!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) throw new Error('Both local emulator hosts required');
const env=await initializeTestEnvironment({projectId:'demo-dreamtrawell-security',firestore:{rules:readFileSync('firestore.rules','utf8')},storage:{rules:readFileSync('storage.rules','utf8')}});
try {
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();for(const [id,role,active] of [['admin','admin',true],['rm','employee',true],['other','employee',true],['inactive','admin',false]])await setDoc(doc(db,'users',id),{uid:id,role,active});await setDoc(doc(db,'travelAgents','a'),{assignedToUid:'rm'});await setDoc(doc(db,'agentImportJobs','j'),{status:'queued'});await setDoc(doc(db,'leaves','l'),{uid:'rm'});});
 const rm=env.authenticatedContext('rm'),admin=env.authenticatedContext('admin'),other=env.authenticatedContext('other'),inactive=env.authenticatedContext('inactive'),anon=env.unauthenticatedContext();
 await assertSucceeds(getDoc(doc(rm.firestore(),'travelAgents','a')));
 await assertFails(getDoc(doc(other.firestore(),'travelAgents','a')));
 await assertFails(getDoc(doc(inactive.firestore(),'travelAgents','a')));
 await assertFails(setDoc(doc(rm.firestore(),'users','rm'),{role:'admin'}));
 await assertFails(deleteDoc(doc(admin.firestore(),'agentImportJobs','j')));
 await assertFails(getDoc(doc(anon.firestore(),'leaves','l')));
 await assertFails(setDoc(doc(anon.firestore(),'leaves','l'),{uid:'rm'}));
 await assertFails(setDoc(doc(rm.firestore(),'unknown','x'),{}));
 await assertSucceeds(uploadBytes(ref(rm.storage(),'uploads/lead-references/rm/test.pdf'),new Uint8Array([1]),{contentType:'application/pdf'}));
 await assertFails(getBytes(ref(other.storage(),'uploads/lead-references/rm/test.pdf')));
 console.log('Candidate emulator smoke cases passed');
} finally {await env.cleanup();}
