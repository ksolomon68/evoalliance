# Test results

Run on 2026-12-19 against an isolated local MariaDB 10.11 database (`evoalliance_dev`) seeded only with fictional businesses (`*@example.test`), and a local dev server. Nothing was deployed. No live record, real member or external service was touched.

## Summary

| Check | Command | Baseline (before work) | Final |
|---|---|---|---|
| Unit tests | `node --test tests/*.test.mjs` | 34 / 34 pass | **76 / 76 pass** |
| Type check | `npx tsc --noEmit -p .` | pass | **pass** |
| Lint | `npx eslint .` | 51 errors, 6 warnings | **51 errors, 6 warnings.** All pre-existing; changed and new files lint clean. |
| Production build | `NEXT_DIST_DIR=.next-local npm run build` | pass | **pass** |
| E2E: Build a Team (construction, coverage regression, invitations, permissions) | `NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/build-a-team.e2e.cjs` | n/a | **30 / 30 pass** |
| E2E: technology, creative, empty network, switching, files, impact, growth, dashboard, marketplace, moderation, listing drafts | `NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/features.e2e.cjs` | n/a | **79 / 79 pass** |
| E2E: external (email) invitations: consent, single-use link from the sandbox email, wrong recipient, other chapter, tampering, accept, replay, decline, expiry, withdrawal, drafts | `NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/invitations.e2e.cjs` | n/a | **35 / 35 pass** (twice in a row) |
| E2E: alert delivery (saved searches, partner needs, email preferences, cron endpoint) | `E2E_CRON_SECRET=<same as server> NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/alerts.e2e.cjs` | n/a | **22 / 22 pass** with `E2E_CRON_SECRET`; **20 / 20** on the latest re-run, without it |

All E2E suites use a **separate browser context (separate session) for each business account** and act only through the UI. The database is read to look up ids and to confirm what was stored. Results with per-check details: `docs/verification/e2e-build-a-team.json`, `docs/verification/e2e-features.json`, `docs/verification/e2e-alerts.json`, `docs/verification/e2e-invitations.json`. Screenshots: `docs/verification/screenshots/`.

The suites can be re-run on the same database. Every run creates uniquely named teams, and the opportunity the test closes is reopened at the end.

## Acceptance tests from the brief

| Scenario | Result | Where |
|---|---|---|
| Construction: $2.5M GC pursuit with electrical, plumbing, HVAC partners; coverage regression 33.3 → 33.3 → 66.7 → 66.7 → recompute on removal | Pass | build-a-team suite, screenshots 01–05 |
| Technology: cloud + cyber, missing credentials visible | Pass | features suite, screenshot 10 |
| Creative: branding, production, web, no govcon | Pass | features suite, screenshot 14 |
| Empty network: no invented matches; external invite, partner need and assisted search offered; concierge request recorded | Pass | features suite, screenshot 15 |
| Permissions: private team 404, others' invitations 404, removed firm 404, other-chapter 404, confidential pricing only for uploader, org export staff-only, tampered business switch refused, declined invitation cannot be accepted | Pass | both suites |
| Data integrity: duplicate invitation refused, repeated acceptance gives one membership, multi-firm coverage counted once, one $500k award with $300k/$200k shares and one $40k receipt, each firm sees only its permitted figures, admin export lists the award once | Pass | both suites, screenshots 11–13 |
| Resilience: refresh keeps assessment answers, no AI dependency (none used), email sandboxed, closed opportunity stops applications and disappears from the marketplace | Pass | both suites |
| Alerts: only new matches alert (existing ones are baseline), one alert and one email per match even when re-run, instant/weekly/in-app-only honoured, private businesses never surfaced, dashboard and in-app panels, mark read, per-search off switch, cron endpoint 404 without a secret, 401 for a wrong token, runs all chapters with the right one | Pass | alerts suite, screenshot 19 |
| Listing drafts: a draft survives refresh and stays out of opportunities, the preview renders the marketplace card and blocks submission with reasons until fixed, flags capabilities that will not match, another business gets 404 on the draft, submitting from two tabs creates one pending listing with value and time-zoned deadline, the second tab is told it was already submitted, pending stays out of the marketplace, withdraw returns it to draft and removes it from the staff queue, resubmit and staff approval make it live for other members | Pass | features suite, screenshot 20 |
| External invitations: refused without the consent box; the link reaches the recipient only by email (read from the sandbox outbox) and only its hash is stored; another account, another chapter or a tampered link sees "Invitation unavailable" and nothing about the team; the right recipient joins once with the invited role, as the business named on the page (also for a person representing two businesses); replay from a second tab, reopening, decline, expiry and lead withdrawal all leave no extra membership; a draft emails nothing until sent | Pass | invitations suite, screenshot 21 |
| Usability: mobile Build a Team visible without horizontal scroll (390 px), keyboard-focusable workspace tabs, empty states | Pass | both suites, screenshots 06 and 17 |

## Not verified (honest gaps)

- **Listing drafts, two paths.** Staff archiving a pending listing, then the member revising and resubmitting it, is covered by unit tests of the state rules but not driven in a browser. The same is true of a billing-only representative being refused.
- **Live email for alerts.** Digests were verified in the sandbox outbox only; SMTP delivery and the host's cron schedule were not exercised.
- **Join-team application flow.** The application form's presence and its refusal after closure are verified; lead acceptance of an application is not driven end to end.
- **Staff verification of member evidence.** Server-checked in code (`verifyCredential`), but the fictional admin has no linked business, so it was not driven in a browser.
- **Accessibility.** No automated audit (such as axe) and no screen-reader pass. Labels, captions and focus rings were added by hand.
- **Fault injection** (database down mid-action). Not performed. Actions return error notices through `runAndReturn`.
- **Live services** (SMTP, Stripe, EVOGOVCON feed) and the deployed site were not accessed.
