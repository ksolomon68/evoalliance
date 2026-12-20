import Link from "next/link";
import { JoinAllianceForm } from "@/components/auth/JoinAllianceForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export const metadata = {
  title: "Join the Alliance",
};

export default async function JoinAlliancePage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
      <div className="text-center">
        <Badge tone="cyan">EVOALLIANCE membership</Badge>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">
          Join the Alliance
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-300">
          Choose your membership and set up your business account. After activation, complete your profile to discover potential partners.
        </p>
      </div>

      <Card className="mt-10 border-[#22C8E5]/25 bg-[#06213B]/95 p-4 sm:p-8">
        <JoinAllianceForm defaultPlan={sp.plan} />

        <div className="mt-6 border-t border-white/10 pt-4 text-center text-xs text-slate-400">
          Already an Alliance Member or Administrator?{" "}
          <Link href="/login" className="font-semibold text-[#22C8E5] hover:underline">
            Sign in to your Hub →
          </Link>
        </div>
      </Card>
    </div>
  );
}
