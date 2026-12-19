# Role matrix

Every rule below is checked in the server action or route handler, not only by hiding buttons. The source of truth is `lib/services/team-permissions.ts` (`MATRIX`) and `lib/teams/access.ts`.

## Who acts

- **Person and business.** A person (user) can represent several businesses through `business_representatives`. They choose the active business in the portal header. The choice is stored in a cookie and **re-validated against their representations on every request**. A tampered business id is ignored (verified in E2E).
- **Billing-only representatives** can view the business but cannot act for it in teams (`canActForBusiness = false`).
- **Chapter staff** (`org_members`: staff, admin or owner) run the administrator pages. Staff are **not** given access to private team workspaces, files or financials. They see only the aggregates in Growth, Teams & Impact.

## Team roles (per business, per team)

| Capability | Owner | Administrator | Proposal manager | Contributor | Reviewer | Observer |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| View workspace | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Comment / discuss | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Update a task assigned to own business | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Upload files | ✓ | ✓ | ✓ | ✓ | | |
| Claim coverage for own business | ✓ | ✓ | ✓ | ✓ | | |
| Review proposal sections | ✓ | ✓ | ✓ | | ✓ | |
| Manage tasks and milestones | ✓ | ✓ | ✓ | | | |
| Find partners | ✓ | ✓ | ✓ | | | |
| Approve files, export package | ✓ | ✓ | ✓ | | | |
| Manage requirements | ✓ | ✓ | | | | |
| Confirm coverage | ✓ | ✓ | | | | |
| Invite businesses, review applications | ✓ | ✓ | | | | |
| Change roles, remove members | ✓ | ✓ | | | | |
| Change pursuit status, edit pursuit | ✓ | ✓ | | | | |
| Record award and shares | ✓ | ✓ | | | | |
| Transfer ownership or delete | ✓ | | | | | |

Removed or departed businesses lose access immediately. They get a 404 on the workspace, its files and the join page of a private team. Their history is kept and listed under "Former participants".

## Visibility of sensitive data

| Data | Who can see it |
|---|---|
| Private team (visibility "private") | Active members only. Everyone else gets a 404, including on invitations addressed to someone else. |
| Recruiting summary of a members/public team | Any member of the same chapter. Workspace content stays private. |
| Team file, visibility "team" | Active team members |
| Team file, "managers only" | Owner and administrators |
| Confidential pricing (`uploader_only`) | **Only the uploading business.** Never included in the proposal package export. |
| Award total | All active team members |
| Award shares | A business sees its own share. Owner and administrators see all shares. |
| Payments received | **Only the business that received them**, including leads |
| Business credential, visibility "members" / "teams only" / "private" | Chapter members / teams it belongs to / the business itself |
| Private business profile | Never appears in discovery, ranking, recruiting or introductions. Enforced server-side. |
| Impact report (portal) | The active business only. Other firms' shares and receipts are never included. |
| Organisation impact export (`scope=org`) | Chapter staff only; members get 404 |
| A business's alerts and alert email setting | That business only |
| Listing draft (and its preview) | The business that started it. Any other business gets a 404. Billing-only representatives can view the list but cannot create, edit or submit. Staff see a listing only once it is submitted. |
| Submitted listing before approval | The submitting business (My listings) and chapter staff (Opportunity Center). Not in the marketplace, search or alerts. |
| Run alerts (all chapters) | The scheduler holding `CRON_SECRET`. The endpoint is 404 when the secret is unset and 401 for a wrong token. |
| Run alerts (one chapter) | Chapter staff ("Run alerts now") |

## Evidence status

| Label | Set by |
|---|---|
| Self-reported | The member |
| Documented | The member, stating they hold the document. Not independently checked. |
| Verified | Only chapter staff, and a verification source must be recorded. Members cannot choose this option, and the server refuses it. |
