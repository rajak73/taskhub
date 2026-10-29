"use server";

import { redirect } from "next/navigation";
import { action } from "@/server/action";
import {
  adminMessageInput,
  banDeviceInput,
  changeStatusInput,
  deleteCatalogInput,
  deviceIdInput,
  guideImportIdInput,
  memberDeviceInput,
  memberIdInput,
  platformRequestUpdateInput,
  settingsInput,
  deleteTaskInput,
  grantIdInput,
  grantTaskInput,
  importGuideInput,
  logContactInput,
  moveTaskInput,
  planInput,
  platformInput,
  projectInput,
  reviewInput,
  subscriptionIdInput,
  taskInput,
} from "@/server/schemas";
import { changeMemberStatus, grantTask, issueLogin, logContact, revokeGrant } from "@/server/services/members";
import {
  deletePlatform,
  deleteProject,
  deleteTask,
  discardGuideImport,
  moveTask,
  previewProjectGuide,
  publishGuideImport,
  savePlatform,
  saveProject,
  saveTask,
  updatePlatformRequest,
} from "@/server/services/catalog";
import { allowDevice, banDevice, blockDevice, unbanDevice } from "@/server/services/devices";
import { saveSettings } from "@/server/services/settings";
import { reviewSubmission } from "@/server/services/progress";
import { cancelSubscription, savePlan } from "@/server/services/billing";
import { sendMessage } from "@/server/services/messaging";
import { humanize } from "@/lib/format";

// ------------------------------------------------------------- members

export const changeStatusAction = action({
  auth: "admin",
  input: changeStatusInput,
  handler: async (input, { user }) => {
    await changeMemberStatus(user.id, input);
    return { message: `Status changed to ${humanize(input.to).toLowerCase()}.` };
  },
});

/** Approves (if pending) and issues a login ID + temporary password, shown once to the admin. */
export const issueLoginAction = action({
  auth: "admin",
  input: memberIdInput,
  handler: async ({ memberId }, { user }) => {
    const r = await issueLogin(user.id, memberId);
    // No message: the form shows the login itself (IssueLoginCard), errors still appear as usual.
    return { data: { ...r, whatsapp: r.whatsapp ?? "" } };
  },
});

// ------------------------------------------------------------- devices

export const allowDeviceAction = action({
  auth: "admin",
  input: memberDeviceInput,
  handler: async (input, { user }) => {
    await allowDevice(user.id, input);
    return { message: "Device allowed. Other devices are blocked and the account is unlocked." };
  },
});

export const blockDeviceAction = action({
  auth: "admin",
  input: memberDeviceInput,
  handler: async (input, { user }) => {
    await blockDevice(user.id, input);
    return { message: "Device blocked for this member." };
  },
});

export const banDeviceAction = action({
  auth: "admin",
  input: banDeviceInput,
  handler: async (input, { user }) => {
    const n = await banDevice(user.id, input);
    return { message: `Device banned. ${n} account${n === 1 ? "" : "s"} on it suspended.` };
  },
});

export const unbanDeviceAction = action({
  auth: "admin",
  input: deviceIdInput,
  handler: async ({ deviceId }, { user }) => {
    await unbanDevice(user.id, deviceId);
    return { message: "Device unbanned." };
  },
});

// ------------------------------------------------------------- settings & requests

export const saveSettingsAction = action({
  auth: "admin",
  input: settingsInput,
  handler: async (input, { user }) => {
    await saveSettings(user.id, input);
    return { message: "Settings saved." };
  },
});

export const updatePlatformRequestAction = action({
  auth: "admin",
  input: platformRequestUpdateInput,
  handler: async (input, { user }) => {
    await updatePlatformRequest(user.id, input);
  },
});

export const logContactAction = action({
  auth: "admin",
  input: logContactInput,
  handler: async (input, { user }) => {
    await logContact(user.id, input);
    return { message: "Contact logged." };
  },
});

export const grantTaskAction = action({
  auth: "admin",
  input: grantTaskInput,
  handler: async (input, { user }) => {
    await grantTask(user.id, input);
    return { message: "Task unlocked for this member." };
  },
});

export const revokeGrantAction = action({
  auth: "admin",
  input: grantIdInput,
  handler: async ({ grantId }, { user }) => {
    await revokeGrant(user.id, grantId);
    return { message: "Access revoked." };
  },
});

export const adminSendMessageAction = action({
  auth: "admin",
  input: adminMessageInput,
  handler: async ({ memberId, body }, { user }) => {
    await sendMessage(user, memberId, body);
  },
});

// ------------------------------------------------------------- catalog

export const savePlatformAction = action({
  auth: "admin",
  input: platformInput,
  handler: async (input, { user }) => {
    const row = await savePlatform(user.id, input);
    if (!input.id) redirect(`/admin/catalog/platforms/${row.id}`);
    return { message: "Platform saved." };
  },
});

export const saveProjectAction = action({
  auth: "admin",
  input: projectInput,
  handler: async (input, { user }) => {
    const row = await saveProject(user.id, input);
    if (!input.id) redirect(`/admin/catalog/projects/${row.id}`);
    return { message: "Project saved." };
  },
});

export const saveTaskAction = action({
  auth: "admin",
  input: taskInput,
  handler: async (input, { user }) => {
    const row = await saveTask(user.id, input);
    if (!input.id) redirect(`/admin/catalog/tasks/${row.id}`);
    return { message: "Task saved." };
  },
});

/** Parses the guide into a draft and opens its preview. Members see nothing until it's published. */
export const importGuideAction = action({
  auth: "admin",
  input: importGuideInput,
  handler: async (input, { user }) => {
    const draft = await previewProjectGuide(user.id, input);
    redirect(`/admin/catalog/projects/${input.projectId}/imports/${draft.id}`);
  },
});

export const publishGuideAction = action({
  auth: "admin",
  input: guideImportIdInput,
  handler: async ({ importId }, { user }) => {
    const r = await publishGuideImport(user.id, importId);
    redirect(`/admin/catalog/projects/${r.projectId}?published=${r.updated}-${r.added}-${r.removed}`);
  },
});

export const discardGuideAction = action({
  auth: "admin",
  input: guideImportIdInput,
  handler: async ({ importId }, { user }) => {
    const row = await discardGuideImport(user.id, importId);
    redirect(`/admin/catalog/projects/${row.projectId}`);
  },
});

export const deleteProjectAction = action({
  auth: "admin",
  input: deleteCatalogInput,
  handler: async ({ id }, { user }) => {
    const row = await deleteProject(user.id, id);
    redirect(`/admin/catalog/platforms/${row.platformId}`);
  },
});

export const deletePlatformAction = action({
  auth: "admin",
  input: deleteCatalogInput,
  handler: async ({ id }, { user }) => {
    await deletePlatform(user.id, id);
    redirect("/admin/catalog");
  },
});

export const moveTaskAction = action({
  auth: "admin",
  input: moveTaskInput,
  handler: async ({ taskId, direction }, { user }) => {
    await moveTask(user.id, taskId, direction);
  },
});

export const deleteTaskAction = action({
  auth: "admin",
  input: deleteTaskInput,
  handler: async ({ taskId }, { user }) => {
    const task = await deleteTask(user.id, taskId);
    redirect(`/admin/catalog/projects/${task.projectId}`);
  },
});

// ------------------------------------------------------------- submissions

export const reviewSubmissionAction = action({
  auth: "admin",
  input: reviewInput,
  handler: async (input, { user }) => {
    await reviewSubmission(user.id, input);
    redirect("/admin/submissions");
  },
});

// ------------------------------------------------------------- billing

export const savePlanAction = action({
  auth: "admin",
  input: planInput,
  handler: async (input, { user }) => {
    await savePlan(user.id, input);
    return { message: "Plan saved." };
  },
});

export const adminCancelSubscriptionAction = action({
  auth: "admin",
  input: subscriptionIdInput,
  handler: async ({ subscriptionId }, { user }) => {
    await cancelSubscription(user.id, subscriptionId, { asAdmin: true });
    return { message: "Subscription cancelled." };
  },
});
