import Link from "next/link";
import { SignupForm } from "@/components/auth/SignupForm";

export default function AdminSetupPage() {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-white">
        Alliance Administrator Setup
      </h1>
      <p className="mt-1 mb-6 text-sm text-slate-300">
        Initialize the executive administration console for EVOALLIANCE. Looking to enroll your company as a member?{" "}
        <Link href="/join" className="font-semibold text-[#22C8E5] hover:underline">
          Join the Alliance →
        </Link>
      </p>
      <SignupForm planTier="enterprise" />
    </div>
  );
}
