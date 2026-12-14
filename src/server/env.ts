import { z } from "zod";
import "@/lib/zod-messages";

/**
 * Single source of truth for configuration. Validated once at startup so a
 * missing variable fails loudly instead of breaking at runtime.
 */
const schema = z
  .object({
    APP_NAME: z.string().default("TaskHub"),
    APP_URL: z.string().url().default("http://localhost:3000"),
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
    DATABASE_URL: z.string().min(1),
    PAYMENT_PROVIDER: z.enum(["mock", "razorpay"]).default("mock"),
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
    /** Claude splits imported Markdown guides into chapters/tasks. Optional: without it the free heading parser is used. */
    ANTHROPIC_API_KEY: z.string().optional(),
    CLAUDE_MODEL: z.string().default("claude-opus-5-5"),
    /** Groq (free tier) powers the in-app assistant chatbot. Optional: the chatbot says it's off without it. */
    GROQ_API_KEY: z.string().optional(),
    GROQ_MODEL: z.string().default("llama-3.1-8b-instant"),
    /** Lets you run a production build locally with test payments. Never set on a real server. */
    ALLOW_MOCK_PAYMENTS: z.enum(["true", "false"]).default("false"),
    /**
     * How many proxies sit in front of the app and append to X-Forwarded-For (Vercel/Nginx: 1,
     * Cloudflare → Nginx: 2). The client IP is read from that position, never from the
     * client-controlled first entry. 0 = no proxy: forwarded headers are ignored.
     */
    TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  })
  .superRefine((v, ctx) => {
    if (v.PAYMENT_PROVIDER === "razorpay") {
      for (const key of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"] as const) {
        if (!v[key]) ctx.addIssue({ code: "custom", path: [key], message: `${key} is required for Razorpay` });
      }
    }
    if (v.NODE_ENV === "production" && v.PAYMENT_PROVIDER === "mock" && v.ALLOW_MOCK_PAYMENTS !== "true") {
      ctx.addIssue({
        code: "custom",
        path: ["PAYMENT_PROVIDER"],
        message: "mock payments are blocked in production (set PAYMENT_PROVIDER=razorpay, or ALLOW_MOCK_PAYMENTS=true for local testing only)",
      });
    }
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
      throw new Error(`Invalid environment configuration:\n${issues}`);
    }
    cached = parsed.data;
  }
  return cached;
}
