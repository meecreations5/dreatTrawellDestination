const TEMPLATE_HEADERS = [
  "Agency Name",
  "Agency Type",
  "Website",
  "Status",
  "Phone",
  "Email",
  "Address Line 1",
  "Address Line 2",
  "City",
  "State",
  "Country",
  "Pincode",
  "SPOC Name",
  "SPOC Email",
  "SPOC Mobile",
  "SPOC Designation",
  "SPOC Department",
  "Relationship Stage",
  "KYC Status",
  "Destination IDs",
  "Destinations",
  "Product Types",
  "Strengths",
  "Weaknesses",
  "Preferred Language",
  "Preferred Call",
  "Preferred Email",
  "Preferred Whatsapp",
  "GST Number",
  "PAN Number",
  "Google Map Link",
  "Team",
  "USP",
  "Internal Notes",
  "Avg Ticket Size"
];

const TEMPLATE_CSV = `${TEMPLATE_HEADERS.join(",")}
Geo Holidays,,https://geoholidays.in,active,9893887773,akash@geoholidays.in,Bhopal,,Bhopal,,India,,Akash,akash@geoholidays.in,9893887773,,,New,Pending,,,Tours|Packages,,,English,false,true,true,,,,,,,`;

const clean = value => String(value || "").trim();

const normalize = value => clean(value).toLowerCase();

const normalizePhone = value => clean(value).replace(/\D/g, "");

const toBool = value => {
  const v = normalize(value);
  return ["true", "yes", "1", "y"].includes(v);
};

const toNumberOrNull = value => {
  const v = clean(value);
  if (!v) return null;

  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const toArray = value => {
  if (!value) return [];

  return String(value)
    .split("|")
    .map(item => item.trim())
    .filter(Boolean);
};

const pick = (row, keys, fallback = "") => {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== "") {
      return row[key];
    }
  }

  return fallback;
};

const isValidAgencyName = value => {
  const name = clean(value);

  if (!name) return false;

  const hasLetter = /[a-zA-Z]/.test(name);

  if (!hasLetter) return false;

  if (name.startsWith(",") || name.includes(",,,,,")) {
    return false;
  }

  return true;
};

const buildAgentPayload = (row, generatedAgentCode, timestamp) => {
  const agencyName = clean(pick(row, ["Agency Name", "agencyName"]));

  const spocName = clean(pick(row, ["SPOC Name", "spocName"]));
  const spocEmail = clean(pick(row, ["SPOC Email", "spocEmail"]));
  const spocMobile = clean(pick(row, ["SPOC Mobile", "spocMobile"]));

  const genericEmail = clean(pick(row, ["Email", "genericEmail"]));
  const genericPhone = clean(pick(row, ["Phone", "genericPhone"]));

  return {
    accountManagerUid: clean(
      pick(row, ["Account Manager UID", "accountManagerUid"])
    ),

    address: {
      city: clean(pick(row, ["City", "city"])),
      country: clean(pick(row, ["Country", "country"], "India")) || "India",
      line1: clean(pick(row, ["Address Line 1", "line1"])),
      line2: clean(pick(row, ["Address Line 2", "line2"])),
      pincode: clean(pick(row, ["Pincode", "pincode"])),
      state: clean(pick(row, ["State", "state"]))
    },

    agencyName,
    agencyType: clean(pick(row, ["Agency Type", "agencyType"])),
    agentCode: generatedAgentCode,
    assignedTo: clean(pick(row, ["Assigned To", "assignedTo"])),

    avgTicketSize: toNumberOrNull(
      pick(row, ["Avg Ticket Size", "avgTicketSize"])
    ),

    createdAt: timestamp,
    createdByUid: clean(pick(row, ["Created By UID", "createdByUid"])),

    destinationIds: toArray(
      pick(row, ["Destination IDs", "destinationIds"])
    ),

    destinations: toArray(
      pick(row, ["Destinations", "destinations"])
    ),

    genericContact: {
      email: genericEmail || spocEmail,
      phone: genericPhone || spocMobile
    },

    googleMapLink: clean(
      pick(row, ["Google Map Link", "googleMapLink"])
    ),

    gstNumber: clean(pick(row, ["GST Number", "gstNumber"])),
    internalNotes: clean(
      pick(row, ["Internal Notes", "internalNotes"])
    ),

    kycStatus:
      clean(pick(row, ["KYC Status", "kycStatus"])) || "Pending",

    logoUrl: clean(pick(row, ["Logo URL", "logoUrl"])),
    panNumber: clean(pick(row, ["PAN Number", "panNumber"])),

    preferredCommunication: {
      call: toBool(pick(row, ["Preferred Call", "preferredCall"])),
      email:
        clean(pick(row, ["Preferred Email", "preferredEmail"])) === ""
          ? true
          : toBool(pick(row, ["Preferred Email", "preferredEmail"])),
      whatsapp:
        clean(pick(row, ["Preferred Whatsapp", "preferredWhatsapp"])) === ""
          ? true
          : toBool(
              pick(row, ["Preferred Whatsapp", "preferredWhatsapp"])
            )
    },

    preferredLanguage:
      clean(
        pick(row, ["Preferred Language", "preferredLanguage"])
      ) || "English",

    productTypes: toArray(
      pick(row, ["Product Types", "productTypes"])
    ),

    relationshipStage:
      clean(
        pick(row, ["Relationship Stage", "relationshipStage"])
      ) || "New",

    spocs:
      spocName || spocEmail || spocMobile
        ? [
            {
              department: clean(
                pick(row, ["SPOC Department", "spocDepartment"])
              ),
              designation: clean(
                pick(row, ["SPOC Designation", "spocDesignation"])
              ),
              email: spocEmail,
              isPrimary: true,
              mobile: spocMobile,
              name: spocName
            }
          ]
        : [],

    status:
      clean(pick(row, ["Status", "status"])).toLowerCase() === "inactive"
        ? "inactive"
        : "active",

    strengths: toArray(pick(row, ["Strengths", "strengths"])),
    team: clean(pick(row, ["Team", "team"])),

    updatedAt: timestamp,
    importedAt: timestamp,
    importSource: "csv",

    usp: clean(pick(row, ["USP", "usp"])),
    weaknesses: toArray(pick(row, ["Weaknesses", "weaknesses"])),
    website: clean(pick(row, ["Website", "website"]))
  };
};


const {createHash}=require('node:crypto');
const keyHash = value => createHash('sha256').update(value).digest('hex');
const phoneKey = value => { const n=normalizePhone(value); return n.length===12 && n.startsWith('91') ? n.slice(2) : n.length===11 && n.startsWith('0') ? n.slice(1) : n; };
function keys(agent) {
 const contacts=[agent.genericContact||{}, ...(Array.isArray(agent.spocs)?agent.spocs:[])];
 const list=[];
 for(const c of contacts){if(normalize(c.email))list.push('email:'+normalize(c.email)); const p=phoneKey(c.mobile||c.phone);if(p)list.push('phone:'+p);}
 const name=normalize(agent.agencyName).replace(/\s+/g,' '), city=normalize(agent.address?.city||agent.city).replace(/\s+/g,' ');
 if(name&&city)list.push('agency:'+name+'|'+city);
 return [...new Set(list)].map(keyHash);
}
function prepare(row, uid, timestamp){
 const payload=buildAgentPayload(row,'',timestamp); const errors=[];
 if(!payload.agencyName || !/\p{L}/u.test(payload.agencyName))errors.push('Agency name required');
 for(const c of [payload.genericContact,...payload.spocs]){if(c.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email))errors.push('Invalid email'); const phone=c.mobile||c.phone;if(phone&&(phoneKey(phone).length<7||phoneKey(phone).length>15))errors.push('Invalid phone');}
 payload.createdByUid=uid; payload.accountManagerUid=''; payload.assignedTo=''; payload.genericContact.email=normalize(payload.genericContact.email); payload.genericContact.phone=phoneKey(payload.genericContact.phone); payload.spocs=payload.spocs.map(c=>({...c,email:normalize(c.email),mobile:phoneKey(c.mobile)}));
 return {payload,errors:[...new Set(errors)],keys:keys(payload)};
}
module.exports={TEMPLATE_HEADERS,TEMPLATE_CSV,keys,prepare,phoneKey,keyHash};
