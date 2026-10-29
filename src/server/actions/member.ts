"use server";

import { redirect } from "next/navigation";
import { action } from "@/server/action";
import {
  messageInput,
  mockPaymentInput,
  planIdInput,
  projectIdInput,
  razorpayConfirmInput,
  submitTaskInput,
  subscriptionIdInput,
  taskIdInput,
} from "@/server/schemas";
import { enroll, startTask, submitTask } from "@/server/services/progress";
import { cancelSubscription, confirmRazorpayCheckout, simulateMockPayment, startSubscription } from "@/server/services/billing";
import { sendMessage } from "@/server/services/messaging";

export const enrollAction = action({
  auth: "approved",
  input: projectIdInput,
  handler: async ({ projectId }, { user }) => {
    await enroll(user.id, projectId);
    redirect(`/app/projects/${projectId}`);
  },
});

export const startTaskAction = action({
  auth: "approved",
  input: taskIdInput,
  handler: async ({ taskId }, { user }) => {
    await startTask(user.id, taskId);
    redirect(`/app/tasks/${taskId}?yay=started`);
  },
});

export const submitTaskAction = action({
  auth: "approved",
  input: submitTaskInput,
  handler: async ({ taskId, submission }, { user }) => {
    await submitTask(user.id, taskId, submission);
    redirect(`/app/tasks/${taskId}?yay=submitted`);
  },
});

export const subscribeAction = action({
  auth: "approved",
  input: planIdInput,
  handler: async ({ planId }, { user }) => {
    const { providerSubscriptionId } = await startSubscription(user, planId);
    redirect(`/app/billing/checkout/${encodeURIComponent(providerSubscriptionId)}`);
  },
});

export const cancelSubscriptionAction = action({
  auth: "approved",
  input: subscriptionIdInput,
  handler: async ({ subscriptionId }, { user }) => {
    await cancelSubscription(user.id, subscriptionId, { asAdmin: false });
    return { message: "Subscription cancelled. You keep access until the end of the paid period." };
  },
});

export const mockPaymentAction = action({
  auth: "approved",
  input: mockPaymentInput,
  handler: async ({ subscriptionId, outcome }, { user }) => {
    await simulateMockPayment(user.id, subscriptionId, outcome);
    if (outcome === "success") redirect("/app/billing?paid=1");
    return { message: "Simulated a failed payment." };
  },
});

export const confirmRazorpayAction = action({
  auth: "approved",
  input: razorpayConfirmInput,
  handler: async (input, { user }) => {
    await confirmRazorpayCheckout(user.id, {
      paymentId: input.razorpay_payment_id,
      subscriptionId: input.razorpay_subscription_id,
      signature: input.razorpay_signature,
    });
    redirect("/app/billing?paid=1");
  },
});

export const memberSendMessageAction = action({
  auth: "approved",
  input: messageInput,
  handler: async ({ body }, { user }) => {
    await sendMessage(user, user.id, body);
  },
});
