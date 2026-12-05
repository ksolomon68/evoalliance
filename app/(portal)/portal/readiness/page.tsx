import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import { ReadinessAssessmentSuite } from "@/components/portal/ReadinessAssessmentSuite";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function PortalReadinessPage() {
  const member = await requireMember();

  const [{ rows: assessments }, { rows: consentRows }] = await Promise.all([
    safeQuery<{
      id: string;
      assessment_type: string;
      readiness_stage: string;
      recommendations_json: string | string[];
      completed_at: string | Date;
    }>(
      "SELECT id, assessment_type, readiness_stage, recommendations_json, completed_at FROM readiness_assessments WHERE member_id = ? AND org_id = ? ORDER BY completed_at DESC LIMIT 6",
      [member.id, member.orgId]
    ),
    safeQuery<{ target_division: string; consented: number | boolean }>(
      "SELECT target_division, consented FROM ecosystem_consents WHERE member_id = ?",
      [member.id]
    ),
  ]);

  const consents: Record<string, boolean> = {};
  consentRows.forEach((c) => {
    consents[c.target_division] = Boolean(c.consented);
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Business Readiness &amp; EVOBRAND ONE Privacy Controls
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Benchmark AI, GovCon, and partnership readiness while maintaining full control over cross-ecosystem data sharing.
        </p>
      </div>

      <ReadinessAssessmentSuite consents={consents} />

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Completed Readiness Roadmaps ({assessments.length})
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {assessments.map((a) => {
            const recs = parseStringArrayJson(a.recommendations_json);
            return (
              <div
                key={a.id}
                className="rounded-xl border border-white/10 bg-obsidian p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="cyan">
                    {a.assessment_type.replace(/_/g, " ").toUpperCase()}
                  </Badge>
                  <span className="text-[11px] text-slate-400">
                    {new Date(a.completed_at).toLocaleDateString()}
                  </span>
                </div>
                <div className="mt-2 font-semibold text-white">
                  Stage: {a.readiness_stage}
                </div>
                <ul className="mt-2 flex flex-col gap-1 text-xs text-slate-300">
                  {recs.map((r, idx) => (
                    <li key={idx}>• {r}</li>
                  ))}
                </ul>
              </div>
            );
          })}
          {assessments.length === 0 && (
            <p className="text-xs text-slate-400">
              Complete a diagnostic track above to generate your first readiness roadmap.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
