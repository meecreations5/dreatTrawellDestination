// Server deployment configuration, not a mutable CRM role or a client-supplied UID.
function trustedImportAdmin(uid, configured){return typeof uid==='string'&&uid.length>0&&String(configured||'').split(',').map(s=>s.trim()).filter(Boolean).includes(uid);}
module.exports={trustedImportAdmin};
