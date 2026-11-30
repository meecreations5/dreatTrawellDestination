export function parseAgentCsv(text){
 const records=[];let row=[],cell='',quoted=false,closed=false;
 const push=()=>{row.push(cell.trim());cell='';closed=false;};
 const end=()=>{push();if(row.some(Boolean))records.push(row);row=[];};
 text=String(text).replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else cell+=c;continue;}if(c==='"'&&!cell&&!closed){quoted=true;continue;}if(c===','){push();continue;}if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;end();continue;}if(closed&&c!==' '&&c!=='\t')throw Error('Unexpected text after quoted field');if(!closed)cell+=c;}
 if(quoted)throw Error('Unclosed quoted field');if(cell||row.length||closed)end();const headers=records.shift()||[];if(!headers.length||headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('Column names must be non-empty and unique');if(records.length>30000)throw Error('Maximum 30,000 records');if(records.some(r=>r.length!==headers.length))throw Error('Column count mismatch in CSV');return {headers,records};
}
export function mapAgentRows(records, mapping){return records.map(r=>Object.fromEntries(Object.entries(mapping).filter(([,i])=>Number.isInteger(i)&&i>=0).map(([k,i])=>[k,r[i]||''])));}
export function csvCell(v){let s=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
