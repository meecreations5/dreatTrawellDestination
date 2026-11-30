import test from 'node:test';import assert from 'node:assert/strict';import {importError,importProgress,filterImportJobs} from '../lib/agentImportUi.mjs';
test('internal errors have actionable guidance',()=>assert.match(importError({code:'functions/internal',message:'internal'}),/deployment|deployed/));
test('import progress uses ready row denominator',()=>assert.equal(importProgress({total:100,ready:80,processed:80,status:'completed'}),100));
test('validation progress uses total denominator',()=>assert.equal(importProgress({total:100,validated:50,status:'validating'}),50));
test('history filters by filename and status',()=>assert.deepEqual(filterImportJobs([{name:'Agents.csv',status:'failed'},{name:'Agents2.csv',status:'completed'}],'failed','agents'),[{name:'Agents.csv',status:'failed'}]));
