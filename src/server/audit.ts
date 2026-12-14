import { db, schema, type Tx } from "@/server/db";

export type AuditAction =
  | "user.registered"
  | "user.login"
  | "user.login_failed"
  | "onboarding.submitted"
  | "member.status_changed"
  | "member.contact_logged"
  | "member.alias_regenerated"
  | "catalog.platform_saved"
  | "catalog.project_saved"
  | "catalog.task_saved"
  | "catalog.task_deleted"
  | "catalog.guide_imported"
  | "catalog.guide_previewed"
  | "catalog.guide_discarded"
  | "catalog.project_deleted"
  | "catalog.platform_deleted"
  | "settings.saved"
  | "platform_request.created"
  | "platform_request.updated"
  | "member.login_issued"
  | "member.password_changed"
  | "device.bound"
  | "device.conflict"
  | "device.allowed"
  | "device.blocked"
  | "device.banned"
  | "device.unbanned"
  | "grant.created"
  | "grant.revoked"
  | "submission.reviewed"
  | "plan.saved"
  | "subscription.created"
  | "subscription.updated"
  | "subscription.cancelled"
  | "billing.event_unmatched"
  | "user.reapplied";

export async function audit(
  entry: {
    actorId?: string | null;
    action: AuditAction;
    targetType?: string;
    targetId?: string;
    meta?: Record<string, unknown>;
  },
  tx: Tx = db,
): Promise<void> {
  await tx.insert(schema.auditLogs).values({
    actorId: entry.actorId ?? null,
    action: entry.action,
    targetType: entry.targetType ?? null,
    targetId: entry.targetId ?? null,
    meta: entry.meta ?? null,
  });
}
