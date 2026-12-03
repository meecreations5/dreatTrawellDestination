import { collection, getDocs, query, where, or, orderBy, documentId, limit, startAfter } from 'firebase/firestore';
import { db } from './firebase';
import { canAccessRecord } from './rolePermissions';
import { readCursorPages } from './readCursorPages.mjs';
const fields=['agentId','travelAgentId','agencyId','travelAgentRefId','agentRefId','travelAgent.id','travelAgent.agentId'];
// Four IDs x seven aliases = 28 Firestore disjunctions, below the 30 limit.
export async function readRelationshipEvidence(agentIds,user,isCurrent=()=>true){
 const result={engagements:[],leads:[],leadsAvailable:true};
 for(let i=0;i<agentIds.length&&isCurrent();i+=4){
  const ids=agentIds.slice(i,i+4);
  const condition=or(...fields.map(f=>where(f,'in',ids)));
  for(const name of ['engagements','leads']){
   try{
    const docs=await readCursorPages(async(cursor,size)=>{
     const constraints=[condition,orderBy(documentId()),limit(size)];
     if(cursor)constraints.push(startAfter(cursor));
     return (await getDocs(query(collection(db,name),...constraints))).docs;
    },{isCurrent});
    if(!docs)return null;
    const records=docs.map(d=>({...d.data(),id:d.id}));
    // Agent portfolio authorization is checked by the caller. Lead evidence is
    // additionally restricted by the existing lead record visibility policy.
    const allowed=name==='leads'?records.filter(r=>canAccessRecord(user,'leads.view',r,'lead')):records;
    if(name==='leads'&&allowed.length!==records.length)result.leadsAvailable=false;
    result[name].push(...allowed);
   }catch(e){if(name==='leads')result.leadsAvailable=false;else throw e;}
  }
 }
 return isCurrent()?result:null;
}
