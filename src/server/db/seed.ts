/**
 * Seeds the first admin and a starter plan. Safe to run more than once.
 *   npm run db:seed            → admin + plan
 *   npm run db:seed -- --demo  → also adds a sample platform/project/tasks
 *   npm run db:seed -- --platforms → also adds ~20 popular AI-training platforms (no projects)
 */
import "./load-env";
import { eq } from "drizzle-orm";
import { db, schema } from "./index";
import { hashPassword } from "@/server/auth/password";
import { createAlias, slugify } from "@/lib/ids";

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "";
  if (!email || password.length < 8) throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (8+ chars) in .env");

  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (existing) {
    console.log(`Admin ${email} already exists.`);
    return;
  }
  await db.insert(schema.users).values({
    email,
    passwordHash: await hashPassword(password),
    fullName: "Admin",
    alias: createAlias(),
    role: "ADMIN",
    status: "APPROVED",
  });
  console.log(`Created admin ${email}. Change the password after first login.`);
}

async function seedPlan() {
  await db
    .insert(schema.plans)
    .values({
      code: "monthly",
      name: "Monthly",
      description: "Unlocks every task in every project. Cancel anytime.",
      amountPaise: 49900,
      intervalMonths: 1,
    })
    .onConflictDoNothing();
}

async function seedDemoCatalog() {
  const [platform] = await db
    .insert(schema.platforms)
    .values({
      slug: "demo-platform",
      name: "Demo Platform",
      description: "A sample platform to show how the catalog works. Rename or hide it from the admin panel.",
      websiteUrl: "https://example.com",
    })
    .onConflictDoNothing()
    .returning();
  if (!platform) {
    console.log("Demo catalog already exists.");
    return;
  }
  const [project] = await db
    .insert(schema.projects)
    .values({
      platformId: platform.id,
      slug: "getting-started",
      name: "Getting Started Project",
      description: "Learn the basics of the platform: account setup, qualification, and your first real task.",
    })
    .returning();

  const tasks = [
    {
      title: "Set up your account the right way",
      summary: "Create and verify your own account on the platform.",
      content:
        "# Set up your account\n\nYou always work with **your own account**. We never ask for your password.\n\n## Steps\n\n1. Sign up on the platform website with your own email.\n2. Complete identity verification.\n3. Fill your profile honestly — skills, education, availability.\n\n## Checklist\n\n- [ ] Account created\n- [ ] Email verified\n- [ ] Profile 100% complete\n",
      submissionHint: "Tell us when your account is verified and your profile is complete (no passwords, no screenshots of personal IDs).",
    },
    {
      title: "Pass the qualification",
      summary: "How to prepare for and clear the qualification test.",
      content: "# Qualification\n\nRead the official guidelines twice before you start.\n\n## Tips\n\n- Take notes on every rule.\n- Do practice questions slowly.\n- Never rush the final test.\n",
      submissionHint: "Share your result and what you found hardest.",
    },
    {
      title: "Your first real task",
      summary: "A walkthrough of doing and self-checking your first task.",
      content: "# First task\n\nPick a task you understand fully. Quality beats speed.\n\n## Self-check\n\n| Check | Why |\n|---|---|\n| Followed every instruction | Most rejections come from skipped rules |\n| Re-read before submit | Catches small mistakes |\n",
      submissionHint: "Describe the task you did and how you checked your work.",
    },
  ];
  await db.insert(schema.tasks).values(tasks.map((t, i) => ({ ...t, projectId: project.id, position: i + 1 })));
  console.log("Added demo platform, project and 3 tasks.");
}

/** Starter list of AI-training platforms. Descriptions are short and editable in Admin → Catalog. */
const AI_PLATFORMS: Array<{ name: string; websiteUrl: string | null; description: string }> = [
  { name: "Outlier", websiteUrl: "https://outlier.ai", description: "Remote AI training work: write, rate and improve AI model responses across subjects and languages." },
  { name: "Handshake AI", websiteUrl: "https://joinhandshake.com", description: "Handshake's AI program where students and subject experts help train and evaluate AI models." },
  { name: "AfterQuery", websiteUrl: "https://afterquery.com", description: "Expert-led data projects for training and evaluating frontier AI models." },
  { name: "Turing", websiteUrl: "https://turing.com", description: "Coding, reasoning and domain-expert projects to train and evaluate large language models." },
  { name: "DataAnnotation", websiteUrl: "https://dataannotation.tech", description: "AI training tasks such as chatbot evaluation, coding, writing and fact-checking." },
  { name: "Mercor", websiteUrl: "https://mercor.com", description: "Contract roles for experts on AI lab data and evaluation projects." },
  { name: "Alignerr", websiteUrl: "https://alignerr.com", description: "Expert AI training and evaluation work (by Labelbox)." },
  { name: "Scale AI", websiteUrl: "https://scale.com", description: "Data labeling and RLHF projects for AI models through its contributor programs." },
  { name: "Remotasks", websiteUrl: "https://remotasks.com", description: "Data labeling and AI training microtasks with in-app training courses." },
  { name: "Appen", websiteUrl: "https://appen.com", description: "Data annotation, search evaluation, transcription and linguistic projects." },
  { name: "TELUS Digital AI Community", websiteUrl: null, description: "Search rating, data annotation and linguistic tasks for AI systems." },
  { name: "Invisible Technologies", websiteUrl: "https://invisible.co", description: "AI training roles for writers, coders and domain experts." },
  { name: "micro1", websiteUrl: "https://micro1.ai", description: "Expert roles on human-data projects for AI labs." },
  { name: "Toloka", websiteUrl: "https://toloka.ai", description: "Crowd data labeling and expert AI training tasks." },
  { name: "Mindrift", websiteUrl: "https://mindrift.ai", description: "AI training projects for domain experts and writers (by Toloka)." },
  { name: "Prolific", websiteUrl: "https://prolific.com", description: "Paid research studies and AI evaluation tasks." },
  { name: "Surge AI", websiteUrl: "https://surgehq.ai", description: "High-quality human data and RLHF projects for AI models." },
  { name: "Snorkel AI", websiteUrl: "https://snorkel.ai", description: "Expert data development and evaluation projects for AI." },
  { name: "OneForma", websiteUrl: "https://oneforma.com", description: "Data collection, transcription, translation and annotation projects." },
  { name: "Clickworker", websiteUrl: "https://clickworker.com", description: "Microtasks including AI training data, surveys and text work." },
];

async function seedPlatforms() {
  const rows = await db
    .insert(schema.platforms)
    .values(AI_PLATFORMS.map((p, i) => ({ ...p, slug: slugify(p.name), sortOrder: (i + 1) * 10 })))
    .onConflictDoNothing()
    .returning({ id: schema.platforms.id });
  console.log(`Added ${rows.length} platform(s) (${AI_PLATFORMS.length - rows.length} already existed).`);
}

async function main() {
  await seedAdmin();
  await seedPlan();
  if (process.argv.includes("--demo")) await seedDemoCatalog();
  if (process.argv.includes("--platforms")) await seedPlatforms();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
