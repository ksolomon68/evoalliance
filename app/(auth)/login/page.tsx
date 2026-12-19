import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; next?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-white">
        Member &amp; Administrator Sign In
      </h1>
      <p className="mt-1 text-sm text-slate-300">
        Access your EVOALLIANCE Business Intelligence Hub or Executive Console.
      </p>

      {sp.reset === "success" && (
        <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
          Your password has been updated. Sign in with your new credentials.
        </div>
      )}

      <div className="mt-6">
        <LoginForm next={sp.next} />
      </div>

      <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
        <Link href="/reset-password" className="hover:text-white">
          Forgot password?
        </Link>
        <Link href="/join" className="font-semibold text-[#22C8E5] hover:underline">
          Join the Alliance →
        </Link>
      </div>
    </div>
  );
}
