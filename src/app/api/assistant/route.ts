import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { askAssistant } from "@/server/services/assistant";
import { assistantInput } from "@/server/schemas";
import { isAppError } from "@/server/errors";

/** Chatbot endpoint for the assistant panel. Logged-in, approved users only. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  const parsed = assistantInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid message." }, { status: 400 });

  try {
    const reply = await askAssistant(user, parsed.data.messages);
    return NextResponse.json({ reply });
  } catch (err) {
    if (isAppError(err)) {
      const status = err.code === "RATE_LIMITED" ? 429 : err.code === "FORBIDDEN" ? 403 : 503;
      return NextResponse.json({ error: err.message }, { status });
    }
    console.error("[assistant]", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
