# Matching and coverage rules

Both calculations are deterministic, run on the server, need no paid AI service, and are implemented as pure functions with unit tests.

- Coverage: `lib/services/coverage.ts` (tests: `tests/build-a-team.test.mjs`)
- Partner ranking: `lib/services/team-matching.ts`
- Capability vocabulary: `lib/services/capabilities.ts` and the `capability_taxonomy` table (seeded by migration 004)

## Confirmed coverage

```
confirmed coverage = 100 × (sum of weights of confirmed applicable requirements)
                         ÷ (sum of weights of all applicable requirements)
```

- **Applicable** means approved or manually added, and not optional. Suggested requirements (for example, ones copied from a listing) do not count until the lead approves them.
- **Default weight** is 1. A lead can change a requirement's weight from 0.1 to 100.
- **Confirmed** means the lead (owner or administrator) confirmed a claim from a business that is an **active** team member, and any evidence the claim relies on has not expired.
- **Each requirement counts once**, however many businesses cover it.
- **Invitations never change confirmed coverage.** A pending invitation shows only as "invited" in the requirement list.
- **Recompute on change.** Coverage is computed whenever it is read, so removal, leaving, an expired invitation or expired evidence takes effect immediately.
- **Nothing to score:** when there are no applicable requirements, the page shows **"Assessment pending"** instead of a percentage.
- Each requirement also shows its own state (confirmed, claimed, invited, gap, or expired evidence) and its mandatory flag. Mandatory gaps are listed first on the Overview tab and on the dashboard.

Regression example (verified end to end in `tests/e2e/build-a-team.e2e.cjs`):

| Step | Coverage |
|---|---|
| 6 requirements, lead confirms 2 | 33.3% |
| Invite an electrical firm for 2 more | 33.3% |
| Firm accepts; lead confirms its 2 claims | 66.7% |
| A second firm covers the same 2 requirements | 66.7% |
| First firm removed (second still covers) | 66.7% |
| Second firm removed | 33.3% |

## Partner ranking for a gap

A lead picks a gap (one requirement, or all open gaps). Every visible business in the same chapter is scored against it. A business is excluded if it is private, is already on the team, was dismissed for this pursuit, or has said it is unwilling to join teams.

| Factor | Default weight | What earns points | Missing data |
|---|---|---|---|
| Additional coverage of missing capabilities | 35 | Share of the open gaps that its listed capabilities would cover | 0 (never rewarded) |
| Relevant experience | 15 | Past projects linked to the gap capabilities, weighted by evidence status | 0, listed under "unknown" |
| Geography | 15 | Service area or location matches the pursuit location; remote-capable counts for remote work | 0, listed under "unknown" |
| Certifications and licences | 15 | Valid licences, certifications and insurance relevant to the gap; required qualifications are checked by name | 0. **Expired** credentials score 0 and are shown as "Expired credential", which is a disqualifier. Missing required qualifications are shown as "Not listed". |
| Availability | 10 | Stated availability (available now > limited > unknown) | 0 |
| Strategic fit | 5 | Willing to join teams; desired partner types and project size match | 0 |
| Profile verification | 5 | Evidence completeness: verified > documented > self-reported | 0 |

- The total is out of 100, but the page shows the **factor breakdown, reasons, unknowns and disqualifiers**, not just a number. Evidence completeness appears as its own label.
- Ties are broken by name so the order is stable.
- **No invented matches.** If nobody scores above zero coverage for the gap, the page shows an empty state with: invite a business by email (sandboxed in development), post a partner need, or ask for assisted search (concierge queue).
- **Feedback and dismissals:** "Not a fit" stores a dismissal with an optional reason in `match_feedback`, and the business no longer appears for that pursuit. Shortlisting is stored there as well.
- **Ranking never uses** protected personal characteristics (none are stored), popularity, ratings or paid placement.

## Opportunity fit (marketplace)

Each open listing shows **"You cover X of Y"** against its listed capabilities, plus the named gaps. This uses the same taxonomy resolution, so "electrician" and "electrical contracting" resolve to the same capability. A listing with no stated capabilities says fit cannot be assessed; it is never shown as a match.

## Alerts

The rule that decides whether a listing matches a saved search is `matchesSearch` in `lib/services/opportunity-search.ts`. The marketplace page and the alert job both use it, so an alert always corresponds to what the member would see by running the saved search.

- **Listings considered:** approved, not closed, and not past their deadline or expiry.
- **Filters:**
  - keyword (title, summary and issuer)
  - capability (taxonomy id)
  - location
  - minimum value (an unknown value does not match)
  - due within N days (no deadline does not match)
  - category and source
  - "partly covered by me"
  - saved only
- **Partner needs:** a business matches when it lists the needed capability and passes the same privacy rules as partner discovery (`isPartnerNeedMatch`). Needs without a capability are never auto-matched.
- **Baseline:** matches present when the search or need is created, or when alerts are turned on, are recorded as baseline and never shown.
- **Email frequency:** `shouldEmail`, with the options instant, weekly (at most every 7 days) and in-app only.
- **Dashboard:** unread alerts become an `alert` action, ranked above generic opportunity suggestions and below mandatory gaps.

## Growth assessment

`lib/services/growth-assessment.ts` combines the member's answers with profile facts: capabilities, evidence, expiring credentials, teams and matching open opportunities. From those it produces strengths, evidence gaps, partner types, readiness bars, one "do this first" action and a 30-day plan. Every item is traceable to an answer or a stored fact. No paid AI service is used.

## Dashboard recommended action

`lib/services/next-action.ts rankActions` orders candidates by fixed priority. Ties go to the nearer due date:

1. Pending invitations
2. Team deadlines within 7 days
3. Overdue tasks
4. Pending applications to review
5. Mandatory gaps
6. Matching opportunities
7. Growth-plan tasks
8. Setup steps

Dismissed actions stay hidden. Snoozed actions return after the snooze period (1 to 30 days). Done applies only to growth and setup items.
