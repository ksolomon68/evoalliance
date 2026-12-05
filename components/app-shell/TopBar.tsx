import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { UserMenu } from "./UserMenu";
import type { OrgRole } from "@/lib/types/database.types";

const ROLE_LABEL: Record<OrgRole, string> = {
  owner: "Alliance Executive",
  admin: "Alliance Administrator",
  staff: "Alliance Operations",
};

export function TopBar({
  role = "admin",
  marketRegion = "Dallas-Fort Worth, TX",
  userEmail,
}: {
  planTier?: string;
  role?: OrgRole;
  marketRegion?: string;
  userEmail: string;
}) {
  return (
    <header className="flex h-16 items-center justify-between border-b border-card-border bg-[#003258]/60 px-6 backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="cyan">{ROLE_LABEL[role]}</Badge>
        <span className="hidden text-xs text-slate-300 sm:inline">
          Market: <strong className="text-white">{marketRegion}</strong>
        </span>
        <Link
          href="/network"
          target="_blank"
          className="hidden text-xs font-medium text-[#22C8E5] hover:underline md:inline"
        >
          View Public Network ↗
        </Link>
      </div>
      <UserMenu userEmail={userEmail} />
    </header>
  );
}
