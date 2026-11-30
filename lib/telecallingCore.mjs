// Pure workflow rules shared by the UI and transaction service.
export const TELECALL_OUTCOMES = [
  { value: "interested", label: "Connected - Interested", connected: true, qualified: true },
  { value: "follow_up", label: "Connected - Follow-up required", connected: true, qualified: false },
  { value: "not_interested", label: "Connected - Not interested", connected: true, qualified: false },
  { value: "no_answer", label: "No answer", connected: false, qualified: false },
  { value: "busy", label: "Busy / call later", connected: false, qualified: false },
  { value: "switched_off", label: "Switched off", connected: false, qualified: false },
  { value: "invalid_number", label: "Invalid number", connected: false, qualified: false },
  { value: "wrong_details", label: "Invalid agency details - correction required", connected: true, qualified: false },
  { value: "wrong_contact_person", label: "Wrong contact person - correction required", connected: true, qualified: false },
  { value: "business_shut_down", label: "Business permanently shut down", connected: true, qualified: false },
  { value: "temporarily_closed", label: "Business temporarily closed", connected: true, qualified: false },
  { value: "duplicate", label: "Possible duplicate agency - review", connected: false, qualified: false },
  { value: "do_not_contact", label: "Do not contact - opt-out request", connected: true, qualified: false }
];

// A terminal / review-needed call must suppress further automated outreach.
// Recovery from these statuses is an authorised Master Data correction, never a
// retry made by the same telecaller. Do not delete the agent or its history.
export const TELECALL_EXCLUSION_STATUSES = Object.freeze({
  not_interested: "not_interested",
  invalid_number: "invalid_number",
  wrong_details: "wrong_details",
  wrong_contact_person: "wrong_details",
  business_shut_down: "business_shut_down",
  temporarily_closed: "temporarily_closed",
  duplicate: "duplicate",
  do_not_contact: "do_not_contact"
});
export const getTelecallExclusionStatus = outcome => TELECALL_EXCLUSION_STATUSES[outcome] || "";
export const TELECALLER_HANDOFF_ROLES = ["employee", "operation_executive"];
export const getTelecallOutcome = value => TELECALL_OUTCOMES.find(item => item.value === value) || null;
import { isAssignedAgentRecord } from "./agentAssignment.mjs";
export const isAgentUnassigned = agent => !isAssignedAgentRecord(agent);
const blockedStatus = new Set(["inactive", "invalid_number", "business_shut_down", "not_interested", "temporarily_closed", "wrong_details", "duplicate", "do_not_contact", "blacklisted"]);
export const isAgentContactable = agent => !blockedStatus.has(String(agent?.status || agent?.agentStatus || "").toLowerCase().replace(/[\s-]+/g, "_")) &&
  !getTelecallExclusionStatus(String(agent?.telecallerLastOutcome || "")) && agent?.active !== false;
export const isHandoffEligible = agent => isAgentUnassigned(agent) && isAgentContactable(agent) && agent?.telecallerQualification === "qualified";
export const canReceiveTelecallerHandoff = user => Boolean(user && user.active !== false && TELECALLER_HANDOFF_ROLES.includes(String(user.role || "").toLowerCase()));

export function validateTelecall({ outcome, summary, followUpAt }) {
  const value = getTelecallOutcome(outcome);
  if (!value) throw new Error("Choose a valid call outcome.");
  if (typeof summary !== "string" || summary.trim().length < 5) throw new Error("Enter at least five characters describing the call.");
  if (summary.length > 3000) throw new Error("Call summary must be under 3000 characters.");
  if (followUpAt && !Number.isFinite(new Date(followUpAt).getTime())) throw new Error("Invalid follow-up date.");
  if (getTelecallExclusionStatus(outcome) && followUpAt) throw new Error("Excluded or closed agents cannot have a new Telecalling follow-up. Record a review through Admin instead.");
  if (outcome === "follow_up" && !followUpAt) throw new Error("Please schedule a follow-up date for this outcome.");
  return value;
}
