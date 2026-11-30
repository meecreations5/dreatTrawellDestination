# V2.7.5.12.24.7 - Team Member Name Variable Visibility

Based on V2.7.5.12.24.6.

## Scope
- Display `{{teamMemberName}}` in the Admin Communication Templates Supported Variables chips.
- Mention it in the Create/Edit WhatsApp and Email field help.
- No change to placeholder substitution or account permissions.

## Existing behavior verified in source
- `components/engagement/SendCommunicationModal.js` already passes `teamMemberName: getUserName(user, profile)` to `compileTemplate`.
- This represents the **logged-in sender**, not necessarily the Travel Agent's assigned Relationship Executive.
- `{{spocName}}` represents the travel agent contact.
- The placeholder `{{signature}}` is available separately if sender signature is desired.

## Deployment
Copy the two modified `app/admin/communication-templates` page files to your app, preserving directories, then restart your Next.js development server.

## Recommended manual test
- Open Admin > Communication Templates and check the new variable chip.
- Create a WhatsApp template containing `Hi {{spocName}}, this is {{teamMemberName}}.`
- Preview/send from an authorised Relationship Executive account and verify the actual sender name.
- If sending on behalf of an assigned executive from the Telecaller account, do not use `{{teamMemberName}}` for the assigned executive, because it resolves to the Telecaller.

## Validation scope
Minimal presentation-only JSX string changes. The complete Next.js build and live Firebase integration were not run for this patch.
