import { Badge, type BadgeTone } from "./primitives";
import { humanize } from "@/lib/format";
import type { AccountStatus, DeviceAccess, ProgressStatus, ProjectStatus, SubscriptionStatus } from "@/server/db/schema";

/** One mapping per status type, so the same status always looks the same everywhere. */
const account: Record<AccountStatus, BadgeTone> = {
  PENDING_FORM: "neutral",
  PENDING_REVIEW: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  SUSPENDED: "danger",
  LOCKED: "danger",
};
const progress: Record<ProgressStatus, BadgeTone> = {
  IN_PROGRESS: "info",
  SUBMITTED: "warning",
  CHANGES_REQUESTED: "danger",
  COMPLETED: "success",
};
const project: Record<ProjectStatus, BadgeTone> = {
  LIVE: "success",
  UPCOMING: "info",
  PAUSED: "warning",
  ENDED: "neutral",
};
const deviceAccess: Record<DeviceAccess, BadgeTone> = {
  ACTIVE: "success",
  PENDING: "warning",
  BLOCKED: "danger",
};
const subscription: Record<SubscriptionStatus, BadgeTone> = {
  PENDING: "neutral",
  ACTIVE: "success",
  PAST_DUE: "warning",
  CANCELLED: "neutral",
  EXPIRED: "danger",
};

export const AccountStatusBadge = ({ status }: { status: AccountStatus }) => <Badge tone={account[status]}>{humanize(status)}</Badge>;
export const ProgressBadge = ({ status }: { status: ProgressStatus }) => <Badge tone={progress[status]}>{humanize(status)}</Badge>;
export const SubscriptionBadge = ({ status }: { status: SubscriptionStatus }) => <Badge tone={subscription[status]}>{humanize(status)}</Badge>;
export const ProjectStatusBadge = ({ status }: { status: ProjectStatus }) => (
  <Badge tone={project[status]}>{status === "LIVE" ? "● Live" : humanize(status)}</Badge>
);
export const DeviceAccessBadge = ({ status }: { status: DeviceAccess }) => (
  <Badge tone={deviceAccess[status]}>{status === "PENDING" ? "Waiting for admin" : humanize(status)}</Badge>
);
