# Administrator guide (chapter staff)

Sign in with a staff account. The administrator area is the left-hand navigation of the main (non-portal) app.

## Opportunity Center (`/opportunity-admin`)

- **Member reports** appear at the top. Members can report a listing as expired, duplicate, inaccurate or inappropriate. Mark each report *Resolved* (after fixing the listing) or *Dismiss* it.
- **Approve or archive** member-submitted and EVOGOVCON-fed listings as before. Members now write listings as drafts, preview them and submit them, so only submitted listings reach this queue. A member can withdraw a listing while it is pending; it then disappears from the queue. Archiving a pending listing tells the member it was not approved, and they can revise and resubmit it as a new submission.
- **Edit details, amend or close.** Each listing has an expandable panel:
  - **Fields:** issuer, estimated value and currency, deadline in a chosen time zone, teaming policy (open, invitation only, no teaming), listing kind (open, forecast, historical award) and application instructions.
  - **Amendment note.** Filling it in records an amendment. Every team built on the listing is flagged in its workspace and the change is added to the team's activity log.
  - **Close listing.** Records a reason, hides the listing from the marketplace, stops new teams and applications for it, and flags linked teams. **Reopen** reverses this. Team history is never deleted.

## Growth, Teams & Impact (`/growth-admin`)

- **Adoption:**
  - active businesses
  - businesses with capabilities listed
  - completed assessments
  - teams created and active
  - invitations sent and accepted
  - pending join requests
  - open partner needs
  - open opportunities
  - proposals
  - awards
- **Outcomes.** Organisation totals for pipeline, proposed value, awarded value (each award counted once), assigned shares and payments received. They are shown separately and never added together, with evidence counts. **CSV** and **PDF** exports cover the whole chapter.
- **Concierge queue.** Requests come from members, most often from "Ask for assisted search" when a partner search is empty.
  - Set the status, a follow-up date and the resolution, and choose *Assign to me*.
  - A request cannot be resolved without recording what was done.
  - Respect the consent flag. If a member did not allow sharing, do not pass their details to other businesses.
- **Pilot (optional, up to 50 businesses).** Enrol a business only after it has agreed. The consent checkbox is required and the consent time is recorded. Record baseline goals, periodic reviews and feedback. Pilot members' concierge requests are tagged.

## Alerts (`/growth-admin#alerts`)

Members turn alerts on for a saved search (Opportunity Center) or a partner need (Growth Plan).

- **Only new matches alert.** Listings or businesses that already matched when the alert was turned on are recorded silently.
- **Each match alerts once.** Running alerts twice never duplicates an alert or an email.
- **In-app first.** Alerts always appear in the member's Alerts panel and on their dashboard.
- **Email follows the member's choice:** as they happen, weekly digest (the default) or in-app only. At most one digest per business per run. Every email links to the setting.
- **Partner-need alerts follow discovery privacy.** Private businesses, businesses closed to introductions and businesses unwilling to join teams are never surfaced.

**Running alerts.** Press **Run alerts now** for this chapter, or schedule the job for all chapters. On cPanel, add a cron job such as hourly:

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<your-site>/api/cron/alerts
```

The last five runs, with counts and any error, are listed on the page. Emails go to the sandbox outbox until live delivery (`EMAIL_DELIVERY_MODE`) is configured. Turn on live email only with explicit authorisation, and test with staff addresses first.

## Verifying evidence

Members label their own evidence as *self-reported* or *documented*. Only staff can mark evidence **verified**, and only after checking it against a source such as a licensing board lookup. The source must be recorded.

The verification queue is on **Capabilities & Evidence** (`/portal/profile/capabilities`) when you are signed in with a staff role and a linked business. Verified evidence earns the profile-verification factor in partner ranking.

## What staff cannot see

Staff cannot open private team workspaces, team files, the shares of individual teams, or a business's payments. The aggregates on Growth, Teams & Impact are the only financial view. This is deliberate. See `docs/ROLE-MATRIX.md`.

## Outreach and safety

- Invitations and alerts use the sandbox outbox in development.
- In production, an email invitation to someone outside the platform requires the sender to tick an explicit confirmation.
- EVOALLIANCE never submits bids, signs agreements or shares one competitor's confidential files with another. Team participation creates no agreement.
- Do not enrol or contact real members for testing. Use the fictional seed (`docs/MIGRATIONS.md`).
