import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const s=readFileSync(new URL('../storage.rules',import.meta.url),'utf8');
test('candidate denies unmatched paths and direct import job access',()=>{assert.match(f,/match \/\{document=\*\*\} \{ allow read,write: if false;/);assert.match(f,/match \/agentImportJobs\/\{job\}\/\{path=\*\*\} \{ allow read,write: if false;/);assert.match(s,/match \/\{path=\*\*\} \{ allow read,write: if false;/);});
test('client user writes denied and import flags disabled in example',()=>{assert.match(f,/allow write: if false; \/\/ Admin SDK only/);assert.equal(readFileSync(new URL('../functions/.env.example',import.meta.url),'utf8'),'DT_AGENT_IMPORT_ENABLED=false\nDT_AGENT_IMPORT_RULES_VERIFIED=false\n\nDT_AGENT_IMPORT_ADMIN_UIDS=\n');});
test('candidate deployment configuration separate from default',()=>{const read=n=>JSON.parse(readFileSync(new URL('../'+n,import.meta.url),'utf8'));assert.equal(read('firebase.json').firestore,undefined);assert.equal(read('firebase.security-candidate.json').firestore.rules,'firestore.rules');});
