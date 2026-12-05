"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import crypto from "crypto";
import { execute, queryOne } from "@/lib/db/mysql";
import { requireOrg, requireMember } from "@/lib/auth/session";
import { canEditMembers, canDeleteMembers } from "@/lib/auth/permissions";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean } | undefined;

const EVENT_TYPES = [
  "executive_roundtable",
  "strategic_networking",
  "business_matchmaking",
  "govcon_workshop",
  "ai_workshop",
  "procurement_readiness",
  "business_showcase",
  "partner_hosted",
  "founding_gathering",
  "general",
] as const;

const EventSchema = z.object({
  title: z.string().min(1, "Title is required."),
  eventType: z.enum(EVENT_TYPES).default("strategic_networking"),
  format: z.enum(["in_person", "virtual", "hybrid"]).default("in_person"),
  isPrivate: z.boolean().default(false),
  sponsorshipAvailable: z.boolean().default(false),
  description: z.string().optional(),
  location: z.string().optional(),
  virtualUrl: z.string().optional(),
  startsAt: z.string().min(1, "Start date/time is required."),
  price: z.coerce.number().min(0).optional(),
  capacity: z.coerce.number().int().min(1).optional(),
});

export async function createEvent(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) {
    return { error: "You don't have permission to create Alliance events." };
  }

  const parsed = EventSchema.safeParse({
    title: formData.get("title"),
    eventType: formData.get("eventType") || "strategic_networking",
    format: formData.get("format") || "in_person",
    isPrivate: formData.get("isPrivate") === "on",
    sponsorshipAvailable: formData.get("sponsorshipAvailable") === "on",
    description: formData.get("description") || undefined,
    location: formData.get("location") || undefined,
    virtualUrl: formData.get("virtualUrl") || undefined,
    startsAt: formData.get("startsAt"),
    price: formData.get("price") || undefined,
    capacity: formData.get("capacity") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const eventId = crypto.randomUUID();
  const d = parsed.data;
  const startsAt = new Date(d.startsAt);

  try {
    try {
      await execute(
        `INSERT INTO events (
          id, org_id, title, event_type, format, is_private, sponsorship_available,
          description, location, virtual_url, starts_at, price, capacity
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          org.id,
          d.title,
          d.eventType,
          d.format,
          d.isPrivate ? 1 : 0,
          d.sponsorshipAvailable ? 1 : 0,
          d.description ?? null,
          d.location ?? null,
          d.virtualUrl ?? null,
          startsAt,
          d.price ?? null,
          d.capacity ?? null,
        ]
      );
    } catch {
      await execute(
        `INSERT INTO events (id, org_id, title, description, location, starts_at, price, capacity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          org.id,
          d.title,
          d.description ?? null,
          d.location ?? null,
          startsAt,
          d.price ?? null,
          d.capacity ?? null,
        ]
      );
    }
    await logAuditEvent({
      orgId: org.id,
      action: "events.created",
      entityType: "event",
      entityId: eventId,
      metadata: { eventType: d.eventType, format: d.format },
    });
  } catch (error: any) {
    return { error: error?.message || "Could not create Alliance event." };
  }

  revalidatePath("/events");
  revalidatePath("/events-calendar");
  redirect("/events");
}

export async function deleteEvent(eventId: string) {
  const org = await requireOrg();
  if (!canDeleteMembers(org.role)) return;

  await execute("DELETE FROM events WHERE id = ? AND org_id = ?", [
    eventId,
    org.id,
  ]);
  revalidatePath("/events");
  revalidatePath("/events-calendar");
}

export async function registerForEvent(eventId: string) {
  const member = await requireMember();

  // Tenant ownership & capacity verification
  const event = await queryOne<{ id: string; capacity: number | null }>(
    "SELECT id, capacity FROM events WHERE id = ? AND org_id = ?",
    [eventId, member.orgId]
  );
  if (!event) return;

  if (event.capacity !== null) {
    const countRow = await queryOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM event_registrations WHERE event_id = ? AND org_id = ?",
      [eventId, member.orgId]
    );
    if ((countRow?.cnt ?? 0) >= event.capacity) {
      return;
    }
  }

  const regId = crypto.randomUUID();

  await execute(
    `INSERT INTO event_registrations (id, org_id, event_id, member_id)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE id = id`,
    [regId, member.orgId, eventId, member.id]
  );

  revalidatePath("/portal/events");
  revalidatePath("/portal");
}

export async function cancelRegistration(eventId: string) {
  const member = await requireMember();

  await execute(
    "DELETE FROM event_registrations WHERE event_id = ? AND member_id = ? AND org_id = ?",
    [eventId, member.id, member.orgId]
  );

  revalidatePath("/portal/events");
  revalidatePath("/portal");
}

export async function markEventAttended(registrationId: string) {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) return;

  await execute(
    "UPDATE event_registrations SET attended_at = NOW() WHERE id = ? AND org_id = ?",
    [registrationId, org.id]
  );
  revalidatePath("/events");
}
