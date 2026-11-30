export function importError(e){
 const code=String(e?.code||'').replace(/^functions\//,'');
 const messages={'internal':'Import service could not respond. Check that the latest Firebase Functions are deployed and review the function logs.','unavailable':'Import service is unavailable. Try again after checking the Firebase Functions deployment.','not-found':'Import service or record was not found. Check the deployment.','unauthenticated':'Your session has expired. Sign in again.','permission-denied':'Your account is not authorised to manage imports.','deadline-exceeded':'The request timed out. Refresh import history before retrying.'};
 return messages[code]||e?.message||'Import request failed. Please retry.';
}
export function importProgress(j){const total=Number(j.total)||0;const importing=['importing','completed'].includes(j.status)||j.resumeStatus==='importing';const denominator=importing?Number(j.ready)||0:total;const n=Number(importing?j.processed:j.validated)||0;return denominator?Math.min(100,Math.max(0,Math.round(n/denominator*100))):j.status==='completed'?100:0;}
export function filterImportJobs(jobs,filter,search){const q=search.trim().toLowerCase();return jobs.filter(j=>(filter==='all'||j.status===filter)&&(!q||String(j.name||'').toLowerCase().includes(q)));}
