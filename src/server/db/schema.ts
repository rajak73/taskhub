/**
 * Database schema (Drizzle ORM, PostgreSQL).
 *
 * Flow: Signup → Onboarding form → Admin review (call/WhatsApp) → Approved →
 *       Platform → Project → Tasks (free task first; the rest need an active
 *       subscription or an admin grant) → Submission → Admin review.
 *
 * Privacy rule: members never see each other. Real names/phones are admin-only;
 * anything member-visible uses `users.alias`. Messaging is member ↔ admin only.
 *
 * Money is always stored as integer paise (₹1 = 100 paise). Never floats.
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@/lib/ids";

// ------------------------------------------------------------------ helpers

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const ts = (name: string) => timestamp(name, { withTimezone: true });

// ------------------------------------------------------------------ enums

export const roleEnum = pgEnum("role", ["MEMBER", "ADMIN"]);

export const accountStatusEnum = pgEnum("account_status", [
  "PENDING_FORM", // signed up, onboarding form not filled
  "PENDING_REVIEW", // form submitted, waiting for admin review/call
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
  "LOCKED", // device lock: logged in from a second device; admin decides which device stays
]);

export const contactChannelEnum = pgEnum("contact_channel", ["WHATSAPP", "CALL", "EMAIL", "OTHER"]);

export const progressStatusEnum = pgEnum("progress_status", [
  "IN_PROGRESS",
  "SUBMITTED",
  "CHANGES_REQUESTED",
  "COMPLETED",
]);

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "PENDING", // created, first payment not completed
  "ACTIVE",
  "PAST_DUE", // renewal failed; access continues until grace period ends
  "CANCELLED", // cancelled by member/admin; access until currentPeriodEnd
  "EXPIRED",
]);

/** Shown to members so they know which projects they can work on right now. */
export const projectStatusEnum = pgEnum("project_status", ["LIVE", "UPCOMING", "PAUSED", "ENDED"]);

export const paymentStatusEnum = pgEnum("payment_status", ["CREATED", "CAPTURED", "FAILED", "REFUNDED"]);

// ------------------------------------------------------------------ users

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull().unique(),
    /** Username the admin issues on approval (members can log in with it or their email). */
    loginId: text("login_id").unique(),
    /** Null until the admin issues a login. */
    passwordHash: text("password_hash"),
    /** Set when the admin issues/resets a temporary password; cleared once the member picks their own. */
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    whatsapp: text("whatsapp"),
    role: roleEnum("role").notNull().default("MEMBER"),
    status: accountStatusEnum("status").notNull().default("PENDING_FORM"),
    /** Real name — admin-only. */
    fullName: text("full_name").notNull(),
    /** Anonymous handle like "Member-7K2Q". The only identity other parts of the app expose. */
    alias: text("alias").notNull().unique(),
    statusReason: text("status_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("users_role_status_idx").on(t.role, t.status)],
);

/** Server-side sessions so admins can force logout and suspended users lose access instantly. */
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    userAgent: text("user_agent"),
    deviceId: text("device_id").references(() => devices.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_device_idx").on(t.deviceId)],
);

/** Onboarding form. Separate table so the form can change without touching users. */
export const onboardingProfiles = pgTable("onboarding_profiles", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  phone: text("phone").notNull(),
  whatsapp: text("whatsapp"),
  city: text("city"),
  education: text("education").notNull(),
  skills: text("skills").array().notNull().default(sql`'{}'::text[]`),
  experience: text("experience").notNull(),
  interestedPlatformIds: text("interested_platform_ids").array().notNull().default(sql`'{}'::text[]`),
  hoursPerWeek: integer("hours_per_week").notNull(),
  howHeard: text("how_heard"),
  agreedToTerms: boolean("agreed_to_terms").notNull(),
  submittedAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Log of every call / WhatsApp / email the admin has with a person. */
export const contactLogs = pgTable(
  "contact_logs",
  {
    id: id(),
    memberId: text("member_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    adminId: text("admin_id")
      .notNull()
      .references(() => users.id),
    channel: contactChannelEnum("channel").notNull(),
    note: text("note").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("contact_logs_member_idx").on(t.memberId, t.createdAt)],
);

// ------------------------------------------------------------------ catalog: Platform → Project → Task

export const platforms = pgTable("platforms", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  websiteUrl: text("website_url"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const projects = pgTable(
  "projects",
  {
    id: id(),
    platformId: text("platform_id")
      .notNull()
      .references(() => platforms.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    status: projectStatusEnum("status").notNull().default("LIVE"),
    /** Unused: members pay through plans, not per task. Kept so existing values aren't lost. */
    pricePerTaskPaise: integer("price_per_task_paise").notNull().default(0),
    /** The last Markdown guide imported for this project; tasks are built from it. */
    guideMarkdown: text("guide_markdown"),
    guideUpdatedAt: ts("guide_updated_at"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("projects_platform_slug_uq").on(t.platformId, t.slug)],
);

/**
 * A training/guidance task. Members do real work on the external platform
 * with their OWN account; this table only holds our guide and checklist.
 */
export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** 1-based order within the project. */
    position: integer("position").notNull(),
    /** Chapter heading from the imported guide (null for hand-made tasks). */
    chapter: text("chapter"),
    /**
     * Stable identity across guide imports (normalised title), so re-importing
     * an updated guide updates the same task and keeps members' progress.
     */
    sourceKey: text("source_key"),
    /** Set when a re-import no longer contains this task. It is hidden, not deleted. */
    removedFromGuideAt: ts("removed_from_guide_at"),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    /** Guide body in Markdown. */
    content: text("content").notNull(),
    /** Instructions for what the member submits for review. */
    submissionHint: text("submission_hint"),
    /** Free tasks are open to every approved member without payment. */
    isFree: boolean("is_free").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("tasks_project_position_uq").on(t.projectId, t.position)],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("enrollments_user_project_uq").on(t.userId, t.projectId)],
);

export const taskProgress = pgTable(
  "task_progress",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    status: progressStatusEnum("status").notNull().default("IN_PROGRESS"),
    submission: text("submission"),
    submittedAt: ts("submitted_at"),
    feedback: text("feedback"),
    reviewerId: text("reviewer_id").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: ts("reviewed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("task_progress_user_task_uq").on(t.userId, t.taskId),
    index("task_progress_status_idx").on(t.status),
  ],
);

/** Admin override that unlocks one task for one member without payment. */
export const taskGrants = pgTable(
  "task_grants",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    grantedBy: text("granted_by")
      .notNull()
      .references(() => users.id),
    reason: text("reason"),
    expiresAt: ts("expires_at"),
    revokedAt: ts("revoked_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("task_grants_user_task_uq").on(t.userId, t.taskId)],
);

/** History of guide imports per project: what changed and when. */
export const guideImports = pgTable(
  "guide_imports",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    adminId: text("admin_id").references(() => users.id, { onDelete: "set null" }),
    /** "claude" or "headings" — which parser split the guide into tasks. */
    engine: text("engine").notNull(),
    /** DRAFT = parsed and waiting for the admin to check the preview; PUBLISHED = applied; DISCARDED. */
    status: text("status").notNull().default("PUBLISHED"),
    markdown: text("markdown").notNull(),
    /** Parsed tasks (ParsedTask[]) kept between preview and publish. */
    parsed: jsonb("parsed"),
    publishedAt: ts("published_at"),
    added: integer("added").notNull(),
    updated: integer("updated").notNull(),
    removed: integer("removed").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("guide_imports_project_idx").on(t.projectId, t.createdAt)],
);

// ------------------------------------------------------------------ settings & requests

/** Small key/value store for admin-editable settings (payments switch, home-page numbers). */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

/** "My platform isn't listed" requests from the home page. */
export const platformRequests = pgTable(
  "platform_requests",
  {
    id: id(),
    platformName: text("platform_name").notNull(),
    projectName: text("project_name"),
    contactName: text("contact_name"),
    contact: text("contact"),
    note: text("note"),
    /** NEW → DONE (added to catalog) or DISMISSED. */
    status: text("status").notNull().default("NEW"),
    createdAt: createdAt(),
  },
  (t) => [index("platform_requests_status_idx").on(t.status, t.createdAt)],
);

// ------------------------------------------------------------------ devices (one account ↔ one device)

export const deviceAccessEnum = pgEnum("device_access", ["ACTIVE", "PENDING", "BLOCKED"]);

/**
 * A browser/computer, identified by a random id the browser keeps in a
 * cookie + localStorage + IndexedDB (only its hash is stored). The
 * fingerprint is a helper signal to recognise the device after storage is
 * cleared. A banned device bans every account that tries to use it.
 */
export const devices = pgTable("devices", {
  id: id(),
  keyHash: text("key_hash").notNull().unique(),
  fingerprint: text("fingerprint"),
  label: text("label"),
  userAgent: text("user_agent"),
  /** Screen, timezone, language, GPU… as reported by the browser (for the admin's eyes). */
  details: jsonb("details"),
  firstIp: text("first_ip"),
  lastIp: text("last_ip"),
  firstSeenAt: createdAt(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  bannedAt: ts("banned_at"),
  banReason: text("ban_reason"),
});

export const userDevices = pgTable(
  "user_devices",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: text("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    status: deviceAccessEnum("status").notNull(),
    lastLoginAt: ts("last_login_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("user_devices_user_device_uq").on(t.userId, t.deviceId), index("user_devices_device_idx").on(t.deviceId)],
);

/** Every login attempt and its outcome, for the admin's security view. */
export const loginEvents = pgTable(
  "login_events",
  {
    id: id(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    deviceId: text("device_id").references(() => devices.id, { onDelete: "set null" }),
    identifier: text("identifier"),
    outcome: text("outcome").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("login_events_user_idx").on(t.userId, t.createdAt), index("login_events_created_idx").on(t.createdAt)],
);

// ------------------------------------------------------------------ billing

export const plans = pgTable("plans", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  intervalMonths: integer("interval_months").notNull().default(1),
  /** Provider-side plan id (Razorpay "plan_xxx"). Not needed for the mock provider. */
  providerPlanId: text("provider_plan_id"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => plans.id),
    provider: text("provider").notNull(),
    providerSubscriptionId: text("provider_subscription_id").notNull().unique(),
    status: subscriptionStatusEnum("status").notNull().default("PENDING"),
    currentPeriodEnd: ts("current_period_end"),
    /** Provider time of the newest event applied; older events arriving late are ignored. */
    lastEventAt: ts("last_event_at"),
    cancelledAt: ts("cancelled_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("subscriptions_user_status_idx").on(t.userId, t.status)],
);

export const payments = pgTable("payments", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  subscriptionId: text("subscription_id").references(() => subscriptions.id, { onDelete: "set null" }),
  provider: text("provider").notNull(),
  providerPaymentId: text("provider_payment_id").notNull().unique(),
  amountPaise: integer("amount_paise").notNull(),
  status: paymentStatusEnum("status").notNull(),
  createdAt: createdAt(),
});

/** Webhook idempotency: each provider event is applied once. */
export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  type: text("type").notNull(),
  receivedAt: createdAt(),
});

// ------------------------------------------------------------------ messaging (member ↔ admin team only)

export const threads = pgTable(
  "threads",
  {
    id: id(),
    memberId: text("member_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    memberReadAt: ts("member_read_at"),
    adminReadAt: ts("admin_read_at"),
    lastMessageAt: ts("last_message_at").notNull().defaultNow(),
    lastSenderRole: roleEnum("last_sender_role"),
  },
  (t) => [index("threads_last_message_idx").on(t.lastMessageAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    threadId: text("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    senderId: text("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("messages_thread_idx").on(t.threadId, t.createdAt)],
);

// ------------------------------------------------------------------ audit

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    meta: jsonb("meta"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_created_idx").on(t.createdAt),
    index("audit_logs_target_idx").on(t.targetType, t.targetId),
  ],
);

// ------------------------------------------------------------------ relations

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(onboardingProfiles, { fields: [users.id], references: [onboardingProfiles.userId] }),
  enrollments: many(enrollments),
  progress: many(taskProgress),
  subscriptions: many(subscriptions),
}));

export const onboardingProfilesRelations = relations(onboardingProfiles, ({ one }) => ({
  user: one(users, { fields: [onboardingProfiles.userId], references: [users.id] }),
}));

export const devicesRelations = relations(devices, ({ many }) => ({ users: many(userDevices) }));

export const userDevicesRelations = relations(userDevices, ({ one }) => ({
  user: one(users, { fields: [userDevices.userId], references: [users.id] }),
  device: one(devices, { fields: [userDevices.deviceId], references: [devices.id] }),
}));

export const platformsRelations = relations(platforms, ({ many }) => ({ projects: many(projects) }));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  platform: one(platforms, { fields: [projects.platformId], references: [platforms.id] }),
  tasks: many(tasks),
}));

export const tasksRelations = relations(tasks, ({ one }) => ({
  project: one(projects, { fields: [tasks.projectId], references: [projects.id] }),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  user: one(users, { fields: [enrollments.userId], references: [users.id] }),
  project: one(projects, { fields: [enrollments.projectId], references: [projects.id] }),
}));

export const taskProgressRelations = relations(taskProgress, ({ one }) => ({
  user: one(users, { fields: [taskProgress.userId], references: [users.id] }),
  task: one(tasks, { fields: [taskProgress.taskId], references: [tasks.id] }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(users, { fields: [subscriptions.userId], references: [users.id] }),
  plan: one(plans, { fields: [subscriptions.planId], references: [plans.id] }),
}));

// ------------------------------------------------------------------ inferred types

export type User = typeof users.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type AccountStatus = (typeof accountStatusEnum.enumValues)[number];
export type Platform = typeof platforms.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type TaskProgress = typeof taskProgress.$inferSelect;
export type ProgressStatus = (typeof progressStatusEnum.enumValues)[number];
export type Plan = typeof plans.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type SubscriptionStatus = (typeof subscriptionStatusEnum.enumValues)[number];
export type ProjectStatus = (typeof projectStatusEnum.enumValues)[number];
export type GuideImport = typeof guideImports.$inferSelect;
export type Device = typeof devices.$inferSelect;
export type DeviceAccess = (typeof deviceAccessEnum.enumValues)[number];
export type ContactChannel = (typeof contactChannelEnum.enumValues)[number];
