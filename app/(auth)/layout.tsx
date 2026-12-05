import { EvoBrandLogo } from "@/components/ui/EvoBrandLogo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-obsidian px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <EvoBrandLogo size="md" href="/" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-[#22C8E5]">
            EVOBRAND ONE · CONNECT
          </p>
        </div>
        <div className="rounded-2xl border border-card-border bg-[#06213B]/90 p-8 shadow-xl">
          {children}
        </div>
      </div>
    </div>
  );
}
