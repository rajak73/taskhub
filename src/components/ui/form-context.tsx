"use client";

import { createContext, useContext } from "react";
import type { ActionState } from "@/server/action";

export const FormStateContext = createContext<{ state: ActionState; pending: boolean }>({ state: null, pending: false });

/** Field components use this to show their own error message. */
export function useFieldError(name?: string): string | undefined {
  const { state } = useContext(FormStateContext);
  return name ? state?.fieldErrors?.[name] : undefined;
}

export function useFormState() {
  return useContext(FormStateContext);
}
