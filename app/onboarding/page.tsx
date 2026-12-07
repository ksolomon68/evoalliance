import Link from "next/link";
import { requireUser } from "@/lib/auth/session";

export default async function OnboardingPage() {
  await requireUser();

  return (
    <div className="flex min-h-screen items-center justify-center bg-obsidian px-4 text-center">
      <div className="max-w-md rounded-2xl border border-card-border bg-[#06213B] p-8">
        <h1 className="font-display text-2xl font-bold text-white">
          Account Setup Pending
        </h1>
        <p className="mt-3 text-sm text-slate-300">
          Your user account is not yet linked to an active EVOALLIANCE organization or Business Intelligence Hub profile. Ask your Alliance Administrator for a team/representative invitation or enroll your company directly.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Link
            href="/join"
            className="inline-block text-sm font-semibold text-[#22C8E5] hover:underline"
          >
            Enroll a Business Membership →
          </Link>
          <Link
            href="/signup"
            className="inline-block text-xs text-slate-400 hover:text-white"
          >
            Initialize an Alliance Administrator Console
          </Link>
        </div>
      </div>
    </div>
  );
}
