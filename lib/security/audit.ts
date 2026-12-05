import crypto from "crypto";
import { execute } from "@/lib/db/mysql";

export type AuditEventInput = {
  orgId?: string | null;
  actorUserId?: string | null;
  actorMemberId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

/**
 * Writes an immutable security/operational audit record to `audit_logs`.
 * Non-throwing if database is temporarily unavailable so primary error handling remains clean.
 */
export async function logAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    const id = crypto.randomUUID();
    await execute(
      `INSERT INTO audit_logs (
        id, org_id, actor_user_id, actor_member_id, action, entity_type, entity_id, metadata_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.orgId ?? null,
        input.actorUserId ?? null,
        input.actorMemberId ?? null,
        input.action,
        input.entityType,
        input.entityId ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
      ]
    );
  } catch {
    // Graceful fallback when running unit tests or before migration 001 is applied
  }
}
