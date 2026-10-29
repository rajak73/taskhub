import { notFound } from "next/navigation";
import { isAppError } from "@/server/errors";

/** For pages: turn a service's NOT_FOUND into the Next.js 404 page. */
export async function loadOr404<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (isAppError(err) && err.code === "NOT_FOUND") notFound();
    throw err;
  }
}
