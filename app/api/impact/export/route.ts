import { NextResponse } from "next/server";
import { getCurrentMember, getCurrentOrg } from "@/lib/auth/session";
import { canEditMembers } from "@/lib/auth/permissions";
import { loadImpact, parseRange } from "@/lib/impact/load";
import { impactCsv, impactPdfLines } from "@/lib/impact/export";
import { textPdf } from "@/lib/services/simple-pdf";

/**
 * GET /api/impact/export?format=csv|pdf&from=YYYY-MM-DD&to=YYYY-MM-DD[&scope=org]
 * Default scope is the signed-in firm's own report (its share and receipts only).
 * scope=org requires an organization staff role and returns the organization-wide report.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const { from, to } = parseRange(url.searchParams.get("from") ?? undefined, url.searchParams.get("to") ?? undefined);
  const rangeLabel = `${from ? from.toISOString().slice(0, 10) : "beginning"} to ${to ? to.toISOString().slice(0, 10) : "today"}`;

  let orgId: string;
  let memberId: string | null;
  let title: string;
  if (url.searchParams.get("scope") === "org") {
    const org = await getCurrentOrg();
    if (!org || !canEditMembers(org.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });
    orgId = org.id;
    memberId = null;
    title = `${org.name}: organization impact report`;
  } else {
    const member = await getCurrentMember();
    if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    orgId = member.orgId;
    memberId = member.id;
    title = `${member.businessName}: impact report`;
  }

  const detail = await loadImpact({ orgId, memberId, from, to });
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (format === "pdf") {
    const body = textPdf(impactPdfLines(title, rangeLabel, detail));
    return new NextResponse(Buffer.from(body), {
      headers: { ...headers, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="impact-${stamp}.pdf"` },
    });
  }
  return new NextResponse(impactCsv(title, rangeLabel, detail), {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="impact-${stamp}.csv"` },
  });
}
