# EVOGOVCON → EVOALLIANCE Opportunity Feed

EVOGOVCON pushes curated solicitations into the EVOALLIANCE Business Opportunity
Center. EVOALLIANCE members then see them on `/opportunities` and in the member
portal, with a link back to the full solicitation on EVOGOVCON and a
"Find a teaming partner" button.

## Endpoint

```
POST https://alliance.evobrand.net/api/v1/ecosystem/evogovcon/opportunities
Content-Type: application/json
X-EVOGOVCON-Timestamp: <unix seconds>
X-EVOGOVCON-Signature: sha256=<hex HMAC>
```

## Signing

Both sides share one secret (32+ random characters). EVOALLIANCE reads it from
`EVOGOVCON_FEED_SECRET`. Never send it in a request or put it in client code.

```
signature = "sha256=" + hex( HMAC_SHA256( secret, timestamp + "." + rawBody ) )
```

- `timestamp` is the current Unix time in seconds, sent in `X-EVOGOVCON-Timestamp`.
- `rawBody` is the exact bytes sent as the request body.
- Requests more than 5 minutes from EVOALLIANCE's clock are rejected (replay protection).

### Node.js

```js
import crypto from "node:crypto";

const body = JSON.stringify({ opportunities: [/* ... */] });
const ts = String(Math.floor(Date.now() / 1000));
const sig =
  "sha256=" +
  crypto.createHmac("sha256", process.env.EVOALLIANCE_FEED_SECRET).update(`${ts}.${body}`).digest("hex");

await fetch("https://alliance.evobrand.net/api/v1/ecosystem/evogovcon/opportunities", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-EVOGOVCON-Timestamp": ts,
    "X-EVOGOVCON-Signature": sig,
  },
  body,
});
```

### PHP

```php
$body = json_encode(['opportunities' => $items]);
$ts = (string) time();
$sig = 'sha256=' . hash_hmac('sha256', $ts . '.' . $body, getenv('EVOALLIANCE_FEED_SECRET'));
// POST $body with headers X-EVOGOVCON-Timestamp: $ts and X-EVOGOVCON-Signature: $sig
```

## Body

Either `{ "opportunities": [ ... ] }` (up to 100 items, 512 KB) or a single
opportunity object.

```json
{
  "opportunities": [
    {
      "id": "EVG-2026-0042",
      "title": "Cybersecurity Assessment Services",
      "summary": "City of Dallas seeks a small business for annual cybersecurity assessments.",
      "category": "subcontracting",
      "url": "https://evogovcon.com/opportunities/EVG-2026-0042",
      "naics_codes": ["541512", "541519"],
      "capabilities_needed": ["Cybersecurity", "Penetration testing"],
      "set_asides": ["8(a)", "HUBZone"],
      "agency": "City of Dallas",
      "solicitation_number": "BVZ-26-001",
      "location": "Dallas, TX",
      "estimated_value_band": "$250K–$500K",
      "response_deadline": "2027-01-31",
      "updated_at": "2026-12-07T15:04:05Z"
    },
    { "id": "EVG-2026-0017", "action": "withdraw" }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | EVOGOVCON's own stable ID. Letters, digits, `. _ : - /`, up to 191 chars. This is the de-duplication key. |
| `action` | no | `upsert` (default) or `withdraw`. A withdraw needs only `id`. |
| `title` | upsert | 3–255 chars. |
| `summary` | upsert | 15–5000 chars. |
| `category` | no | One of `gov_contract` (default), `subcontracting`, `rfp`, `rfq`, `joint_venture`, `commercial_contract`, `supplier_opportunity`, `strategic_partnership`, `business_referral`, `collaboration`, `workforce`, `sponsorship`. |
| `url` | no | `https://` link to the full solicitation on EVOGOVCON. Members are sent here; EVOALLIANCE adds `utm_*` referral parameters. |
| `naics_codes` | no | Array of strings. Drives teaming-partner matching. |
| `capabilities_needed` | no | Array of strings. Drives teaming-partner matching. |
| `set_asides` | no | Array of strings, shown with the requirements. |
| `agency`, `solicitation_number`, `requirements` | no | Combined into the requirements text. |
| `location`, `estimated_value_band` | no | Display only. |
| `response_deadline` | no | ISO date (`2027-01-31`, open through the end of that day UTC) or date-time. The listing disappears after it. |
| `updated_at` | no | ISO date-time with offset. If sent, an older copy never overwrites a newer one. |

**Each upsert replaces the whole record.** Send every field each time; a field
left out is cleared.

## Behaviour

- **New item** → created as *pending* (admin approval in `/opportunity-admin`),
  or published immediately when `EVOGOVCON_FEED_AUTO_PUBLISH=true`.
- **Same `id` again** → updated in place; its approval status is kept.
- **`withdraw`** → hidden from members (shown as *Withdrawn* to admins). Sending
  the item again later brings it back.
- **Archived by an EVOALLIANCE admin** → stays archived even if EVOGOVCON updates it.

## Response

`200` with per-item results. One bad item does not reject the batch.

```json
{
  "received": 2, "created": 1, "updated": 0, "withdrawn": 1,
  "unchanged": 0, "stale": 0, "not_found": 0, "rejected": 0,
  "auto_publish": false,
  "results": [
    { "id": "EVG-2026-0042", "outcome": "created", "opportunity_id": "…" },
    { "id": "EVG-2026-0017", "outcome": "withdrawn", "opportunity_id": "…" }
  ]
}
```

| Status | Meaning |
|---|---|
| 200 | Processed; check `results` for per-item `error`s. |
| 400 | Body is not JSON, empty, or over 100 items. |
| 401 | Missing/invalid signature or timestamp outside ±5 minutes. Do not retry unchanged. |
| 413 | Body over 512 KB. |
| 429 | Rate limited (60 requests/minute); honour `Retry-After`. |
| 503 | Feed not configured on EVOALLIANCE (no secret set). |

Retrying a request is safe: items are keyed by `id`.

## EVOALLIANCE setup

1. Run `migrations/002_evogovcon_opportunity_feed.sql` once on the database.
2. Set `EVOGOVCON_FEED_SECRET` (32+ random characters) in the Node.js app's
   environment variables and restart the app. Give the same secret to EVOGOVCON.
3. Optional: `EVOGOVCON_FEED_AUTO_PUBLISH=true` to skip admin approval.
4. Optional: `EVOGOVCON_SEARCH_URL` — EVOGOVCON's search URL with
   `{naics}`, `{certifications}` and `{state}` placeholders, e.g.
   `https://evogovcon.com/search?naics={naics}&set_aside={certifications}&state={state}`.
   Members then get a "Search EVOGOVCON for Your NAICS Codes" button built from
   their profile. Restart the app after setting it.
