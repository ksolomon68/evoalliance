import { requireMember } from "@/lib/auth/session";
import { query, safeQueryOne } from "@/lib/db/mysql";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { MemberBillingPanel } from "@/components/portal/MemberBillingPanel";
import { isBillingSandboxed } from "@/lib/stripe/client";

export default async function PortalDuesPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; welcome?: string; required?: string }>;
}) {
  const member = await requireMember({ allowUnpaid: true });
  const params = await searchParams;

  const { row: billing, dbAvailable } = await safeQueryOne<{
    stripe_customer_id: string | null; subscription_status: string | null;
    founding_approved: number; founding_redeemed: number;
    cancel_at_period_end: number; current_period_end: Date | string | null;
  }>("SELECT * FROM member_billing WHERE member_id = ?", [member.id]);
  const { row: foundingStats } = await safeQueryOne<{ total: number }>(
    "SELECT COUNT(*) AS total FROM member_billing WHERE org_id = ? AND founding_redeemed = 1",
    [member.orgId]
  );
  const foundingSpotsRemaining = Math.max(0, 25 - Number(foundingStats?.total ?? 0));
  const { row: plan } = await safeQueryOne<{ slug: string }>("SELECT slug FROM membership_plans WHERE id = ? AND org_id = ?", [member.planId, member.orgId]);

  const invoices = await query<{
    id: string;
    description: string;
    amount: number;
    due_date: string | Date;
    status: "pending" | "paid" | "void";
  }>(
    `SELECT id, description, amount, due_date, status
     FROM dues_invoices
     WHERE member_id = ? AND status != 'void'
     ORDER BY due_date DESC`,
    [member.id]
  );

  const today = new Date();
  const outstanding = invoices.filter((i) => i.status === "pending");
  const outstandingTotal = outstanding.reduce(
    (sum, i) => sum + Number(i.amount),
    0,
  );

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-off-white">
        Dues &amp; Billing
      </h1>
      <p className="mt-1 mb-6 text-sm text-text-muted">
        Your membership plan and dues payment history.
      </p>
      {!member.isOrgAdmin && member.status !== "active" && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-[#22C8E5]/35 bg-[#003258]/60 p-4 text-sm text-slate-100"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={member.status === "lapsed" ? "danger" : "amber"}>
              {member.status === "lapsed"
                ? "Membership Lapsed"
                : member.status === "archived"
                  ? "Account Archived"
                  : "Activation Required"}
            </Badge>
            <strong className="font-semibold text-white">
              {member.status === "lapsed"
                ? "Renew your membership to restore portal access."
                : member.status === "archived"
                  ? "This membership account is archived."
                  : "Complete membership payment to unlock the Business Intelligence Hub."}
            </strong>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            {member.status === "lapsed"
              ? "Your portal features are paused until billing is current. Choose a plan or open Manage billing below to restore full access."
              : member.status === "archived"
                ? "Please contact EVOALLIANCE support if you believe this is an error."
                : "Your account has been created. Select your membership level below and complete Stripe Checkout — your Business Intelligence Hub unlocks automatically as soon as payment is confirmed."}
          </p>
        </div>
      )}
      {params.checkout === "success" && <p role="status" className="mb-6 rounded-lg border border-cyan/30 bg-cyan/10 p-4 text-sm">Checkout returned successfully. Your membership status updates when Stripe confirms payment. Refresh this page in a moment if it is still pending.</p>}
      {params.checkout === "cancelled" && <p role="status" className="mb-6 text-sm text-slate-300">Checkout was canceled. You can choose a membership and try again.</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <MemberBillingPanel
          defaultPlan={
            (billing?.founding_redeemed || foundingSpotsRemaining === 0) && plan?.slug === "founding-alliance"
              ? "growth-alliance"
              : plan?.slug || "business-membership"
          }
          canManage={["primary", "billing"].includes(member.repRole) && member.status !== "archived"}
          available={dbAvailable && !isBillingSandboxed() && !!process.env.STRIPE_WEBHOOK_SECRET}
          hasCustomer={!!billing?.stripe_customer_id} status={billing?.subscription_status || null}
          foundingSpotsRemaining={foundingSpotsRemaining} foundingRedeemed={!!billing?.founding_redeemed}
          cancelAtPeriodEnd={!!billing?.cancel_at_period_end}
          periodEnd={billing?.current_period_end ? new Date(billing.current_period_end).toLocaleDateString("en-US", { timeZone: "America/Chicago" }) : null}
        />

        <Card className="!p-0 overflow-hidden">
          <div className="px-5 pt-4 pb-2 text-sm font-semibold text-off-white">
            Other Alliance Invoices
          </div>
          <p className="px-5 pb-3 text-xs text-slate-400">Subscription invoices and receipts are available in Manage billing. {outstanding.length > 0 ? `Other outstanding invoices: $${outstandingTotal.toLocaleString()}. Contact EVOAlliance to arrange payment.` : ""}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/5 text-xs uppercase tracking-wide text-text-muted">
                <tr>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => {
                  const isOverdue =
                    invoice.status === "pending" &&
                    new Date(invoice.due_date) < today;
                  return (
                    <tr key={invoice.id} className="border-t border-card-border">
                      <td className="px-4 py-3 text-text-muted">
                        {new Date(invoice.due_date).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 font-medium text-off-white">
                        {invoice.description}
                      </td>
                      <td className="px-4 py-3 text-off-white">
                        ${Number(invoice.amount).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            invoice.status === "paid"
                              ? "green"
                              : isOverdue
                                ? "danger"
                                : "gold"
                          }
                        >
                          {invoice.status === "paid"
                            ? "Paid"
                            : isOverdue
                              ? "Overdue"
                              : "Pending"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-text-dim">
                      No invoices yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
