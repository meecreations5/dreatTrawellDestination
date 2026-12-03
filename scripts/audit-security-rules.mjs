// Conservative offline screening, not a Firebase rules parser or authorization proof.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function screenRules(source,kind){
 const findings=[];const text=source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'');
 if(!text.trim())return [`${kind}: empty rules`];
 const matches=[...text.matchAll(/allow\s+([^:;]+):\s*if\s+([^;]+);/g)];
 if(!matches.length)findings.push(`${kind}: no recognizable allow clauses`);
 for(const m of matches){const condition=m[2].trim();if(/^true$/.test(condition)||/\|\|\s*true\b/.test(condition))findings.push(`${kind}: unconditional allow ${m[1].trim()}`);if(/^request\.auth\s*!=\s*null$/.test(condition))findings.push(`${kind}: authentication-only allow ${m[1].trim()} requires scope review`);}
 if(/match\s+\/\{\w+=\*\*\}/.test(text))findings.push(`${kind}: recursive wildcard present; verify overlapping allow clauses cannot bypass restrictions`);
 return [...new Set(findings)];
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [firestore,storage]=process.argv.slice(2);if(!firestore||!storage){console.error('Usage: node scripts/audit-security-rules.mjs firestore.rules storage.rules');process.exitCode=2;}else{try{const findings=[...screenRules(readFileSync(firestore,'utf8'),'Firestore'),...screenRules(readFileSync(storage,'utf8'),'Storage')];for(const f of findings)console.error(f);console.log('Offline screening only; emulator authorization tests and deployed-rules comparison are mandatory.');process.exitCode=findings.length?1:0;}catch(e){console.error(e.message);process.exitCode=2;}}
}
