import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { AiSandboxInteractive } from "@/components/portal/AiSandboxInteractive";
import { Badge } from "@/components/ui/Badge";

export default async function PortalAiSandboxPage() {
  const member = await requireMember();

  const { rows: reservations } = await safeQuery<{ cohort_code: string }>(
    "SELECT cohort_code FROM sandbox_cohort_reservations WHERE member_id = ? AND org_id = ? AND status = 'reserved'",
    [member.id, member.orgId]
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="cyan">EVOLVE · AI Executive Sandbox</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">
            AI Executive Sandbox &amp; Practice Labs
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Hands-on role templates for Business Owners, Operations, Finance, and Marketing — plus cohort reservations for {member.businessName}.
          </p>
        </div>
        <Link
          href="/portal/readiness"
          className="text-xs font-semibold text-[#22C8E5] hover:underline"
        >
          Take AI Readiness Assessment →
        </Link>
      </div>

      <AiSandboxInteractive
        reservedCodes={reservations.map((r) => r.cohort_code)}
      />
    </div>
  );
}
