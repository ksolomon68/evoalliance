import "server-only";
import { queryOne } from "@/lib/db/mysql";

export type OppRow = {
  id: string;
  title: string;
  summary: string;
  requirements: string | null;
  location: string | null;
  status: string;
  expires_at: Date | null;
  capabilities_needed_json: unknown;
  naics_codes_json: unknown;
  closed_at: Date | null;
  teaming_policy: string | null;
  estimated_value: string | null;
  currency: string | null;
  deadline_at: Date | null;
  deadline_tz: string | null;
};

/** An opportunity the member may build on: same org, approved, not closed or expired. */
export async function loadOpenOpportunity(oppId: string, orgId: string): Promise<OppRow | null> {
  const opp = await queryOne<OppRow>(
    `SELECT o.id, o.title, o.summary, o.requirements, o.location, o.status, o.expires_at,
            o.capabilities_needed_json, o.naics_codes_json,
            d.closed_at, d.teaming_policy, d.estimated_value, d.currency, d.deadline_at, d.deadline_tz
     FROM opportunities o LEFT JOIN opportunity_details d ON d.opportunity_id = o.id
     WHERE o.id = ? AND o.org_id = ?`,
    [oppId, orgId]
  );
  if (!opp || opp.status !== "approved") return null;
  return opp;
}

export function opportunityClosed(o: OppRow): boolean {
  if (o.closed_at) return true;
  if (o.expires_at && new Date(o.expires_at).getTime() < Date.now()) return true;
  return false;
}

