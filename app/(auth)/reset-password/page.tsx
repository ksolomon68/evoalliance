import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-white">
        {sp.token ? "Set a New Password" : "Reset Your Password"}
      </h1>
      <p className="mt-1 mb-6 text-sm text-slate-300">
        {sp.token
          ? "Enter a new password for your EVOAlliance account."
          : "Enter your account email and we will send a single-use reset link."}
      </p>

      <ResetPasswordForm token={sp.token} />

      <div className="mt-6 text-center text-xs text-slate-400">
        <Link href="/login" className="text-[#22C8E5] hover:underline">
          ← Back to Sign In
        </Link>
      </div>
    </div>
  );
}
