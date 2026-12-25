import Link from "next/link";
import { getCurrentUser } from "@/server/auth/session";
import { homeFor } from "@/server/auth/guards";
import { listPublicCatalog } from "@/server/services/catalog";
import { getSettings } from "@/server/services/settings";
import { listActivePlans } from "@/server/services/billing";
import { LinkButton } from "@/components/ui/button";
import { ProjectStatusBadge } from "@/components/ui/status-badges";
import { PlatformMark } from "@/components/shared/platform-mark";
import { PlatformRequestForm } from "@/components/shared/platform-request-form";
import { APP_NAME } from "@/lib/config";
import { pricingLabel, waLink } from "@/lib/format";

export const dynamic = "force-dynamic";

const STEPS = [
  { emoji: "📝", title: "Sign up", text: "Naam, email aur WhatsApp do. Bas itna hi." },
  { emoji: "📞", title: "Team connects", text: "Hamari team WhatsApp pe baat karke aapko login ID deti hai." },
  { emoji: "🧭", title: "Pick platform & project", text: "Jo platform aap use karte ho, uska project chuno." },
  { emoji: "✅", title: "Task by task", text: "Har project chapters aur Task 1, 2, 3… mein bata hai, step-by-step guide ke saath." },
];

const FEATURES = [
  { emoji: "🌐", title: "Any platform", text: "Outlier, Turing, Handshake AI, AfterQuery… aur list mein na ho toh naam batao, hum add karenge." },
  { emoji: "📚", title: "Clear guides", text: "Har task ki apni guide — kya karna hai, kaise karna hai, kya dhyan rakhna hai." },
  { emoji: "🤹", title: "Many projects at once", text: "Ek dashboard pe saare projects. Kahan ho, agla task kya hai — sab dikhta hai." },
  { emoji: "🎯", title: "Quality first", text: "Har submission review hoti hai, taaki aapka kaam platform pe accept ho." },
  { emoji: "🔥", title: "Fun to use", text: "XP, levels, streaks aur badges — kaam bhi, mazaa bhi." },
  { emoji: "🔒", title: "Your account, your work", text: "Aap apne platform account se kaam karte ho. Hum kabhi password nahi maangte." },
];

const FAQ = [
  {
    q: "Kya mujhe apna platform account dena hoga?",
    a: "Nahi. Aap hamesha apne account se khud kaam karte ho. Hum guide, tips aur review dete hain — password kabhi nahi maangte.",
  },
  {
    q: "Mera platform list mein nahi hai, kya karun?",
    a: "Upar wale box mein platform aur project ka naam bhejo. Hum use add karke aapko WhatsApp pe bata denge.",
  },
  { q: "Login ID kaise milegi?", a: "Sign up ke baad hamari team aapse WhatsApp pe baat karegi aur aapko login ID + password bhejegi." },
  { q: "Kya ek account do devices pe chala sakte hain?", a: "Nahi. Security ke liye ek account ek hi device pe chalta hai. Device badalna ho toh team ko batao." },
];

/** Decorative mini dashboard in the hero (not interactive). */
function HeroMockup() {
  const tasks = ["Account setup", "Read the guidelines", "Practice task", "First real task"];
  return (
    <div aria-hidden className="float-y relative mx-auto w-full max-w-sm">
      <div className="rounded-2xl bg-white p-5 text-ink-900 shadow-2xl ring-1 ring-black/5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-ink-500">Outlier</p>
            <p className="font-semibold">Coding Project</p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">● Live</span>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-ink-100">
          <div className="xp-fill h-full w-3/4 rounded-full bg-brand-600" />
        </div>
        <p className="mt-1 text-xs text-ink-500">3 of 4 done</p>
        <ul className="mt-4 space-y-2">
          {tasks.map((t, i) => (
            <li key={t} className="flex items-center gap-3 rounded-lg bg-ink-50 px-3 py-2 text-sm">
              {i < 3 ? (
                <span className="tick-in flex size-5 items-center justify-center rounded-full bg-emerald-500 text-[11px] text-white" style={{ animationDelay: `${0.6 + i * 0.5}s` }}>
                  ✓
                </span>
              ) : (
                <span className="size-5 rounded-full border-2 border-brand-500" />
              )}
              <span className={i < 3 ? "text-ink-500 line-through" : "font-medium"}>
                Task {i + 1}. {t}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -right-3 -top-4 rotate-6 rounded-xl bg-amber-300 px-3 py-1.5 text-sm font-bold text-amber-950 shadow-lg">+100 XP 🎉</div>
      <div className="absolute -bottom-4 -left-3 -rotate-3 rounded-xl bg-white px-3 py-1.5 text-sm font-semibold text-ink-900 shadow-lg ring-1 ring-black/5">🔥 7-day streak</div>
    </div>
  );
}

export default async function Home() {
  // Shown to everyone; logged-in users get a "Dashboard" button instead of login/signup.
  const [user, platforms, settings, [plan]] = await Promise.all([getCurrentUser(), listPublicCatalog(), getSettings(), listActivePlans()]);
  const home = user ? homeFor(user) : null;

  const projectCount = platforms.reduce((n, p) => n + p.projects.length, 0);
  const taskCount = platforms.reduce((n, p) => n + p.projects.reduce((m, pr) => m + pr.taskCount, 0), 0);
  const liveCount = platforms.reduce((n, p) => n + p.projects.filter((pr) => pr.status === "LIVE").length, 0);
  const support = waLink(settings.supportWhatsapp, `Hi ${APP_NAME} team, mujhe help chahiye.`);

  const stats = [
    { label: "Platforms", value: platforms.length },
    { label: "Projects", value: projectCount },
    { label: "Tasks with guides", value: taskCount },
    { label: "Acceptance rate", value: settings.acceptanceRate },
  ];

  return (
    <div className="min-h-dvh bg-white">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-900/80 text-white backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            {APP_NAME}
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-white/80 md:flex">
            <a href="#platforms" className="hover:text-white">Platforms</a>
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#request" className="hover:text-white">Request a platform</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </nav>
          <div className="flex gap-2">
            {home ? (
              <LinkButton href={home} variant="light">Dashboard →</LinkButton>
            ) : (
              <>
                <Link href="/login" className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-white hover:bg-white/10">
                  Log in
                </Link>
                <LinkButton href="/signup" variant="light">Sign up</LinkButton>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative -mt-[57px] overflow-hidden bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 pt-[57px] text-white">
        <span className="blob left-[-6rem] top-10 size-72 bg-fuchsia-500" aria-hidden />
        <span className="blob bottom-[-4rem] right-[-4rem] size-80 bg-amber-400" aria-hidden style={{ animationDelay: "-5s" }} />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm ring-1 ring-white/20">
              ✨ Humara apna software{liveCount > 0 && (
                <span className="text-emerald-300">
                  · {liveCount} project{liveCount === 1 ? "" : "s"} live
                </span>
              )}
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
              Kisi bhi platform ka task ho, <span className="bg-gradient-to-r from-amber-200 to-yellow-300 bg-clip-text text-transparent">hum karwa denge aasaan.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">
              Humne apna software banaya hai jo aapko AI-training platforms ke tasks step-by-step samjhata hai — Outlier, Turing, Handshake AI, AfterQuery
              aur bahut kuch. Platform list mein nahi? Naam batao, hum add karenge.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {home ? (
                <LinkButton href={home} size="lg" variant="light">Open my dashboard →</LinkButton>
              ) : (
                <>
                  <LinkButton href="/signup" size="lg" variant="light">Get started — {settings.paymentsEnabled ? "task 1 free" : "it's free"} 🚀</LinkButton>
                  <Link href="/login" className="inline-flex h-11 items-center rounded-lg px-5 text-base font-medium text-white ring-1 ring-white/40 hover:bg-white/10">
                    I have a login ID
                  </Link>
                </>
              )}
            </div>
            <p className="mt-4 text-sm text-white/70">⭐ {settings.acceptanceRate} acceptance rate · Step-by-step guides · WhatsApp support</p>
          </div>
          <HeroMockup />
        </div>

        {/* Platform names marquee */}
        <div className="relative border-t border-white/10 bg-black/10 py-4">
          <div className="overflow-hidden">
            <div className="marquee gap-3" aria-hidden>
              {[...platforms, ...platforms].map((p, i) => (
                <span key={`${p.id}-${i}`} className="mx-1.5 whitespace-nowrap rounded-full bg-white/10 px-4 py-1.5 text-sm text-white/90 ring-1 ring-white/15">
                  {p.name}
                </span>
              ))}
            </div>
          </div>
          <p className="sr-only">Supported platforms: {platforms.map((p) => p.name).join(", ")}</p>
        </div>
      </section>

      {/* Stats */}
      <section className="mx-auto -mt-px max-w-6xl px-4 py-12 sm:px-6">
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl border border-ink-200 bg-white px-5 py-5 text-center shadow-xs">
              <dd className="text-3xl font-bold tabular-nums text-brand-700">{s.value}</dd>
              <dt className="mt-1 text-sm text-ink-600">{s.label}</dt>
            </div>
          ))}
        </dl>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 bg-ink-50">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight text-ink-900">Kaise kaam karta hai?</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-ink-600">4 simple steps. Baaki hum sambhaal lenge.</p>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl bg-white p-5 shadow-xs ring-1 ring-ink-200 transition hover:-translate-y-1 hover:shadow-md">
                <span className="absolute right-4 top-4 text-xs font-bold text-ink-300">0{i + 1}</span>
                <span className="text-3xl" aria-hidden>{s.emoji}</span>
                <h3 className="mt-3 font-semibold text-ink-900">{s.title}</h3>
                <p className="mt-1 text-sm text-ink-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Platforms */}
      <section id="platforms" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-ink-900">Platforms & projects</h2>
            <p className="mt-1 text-ink-600">Har project ki guide chapters aur tasks mein. Login karke poori guide kholo.</p>
            <p className="mt-1 text-sm font-medium text-brand-700">{pricingLabel(settings.paymentsEnabled, plan)}</p>
          </div>
          <a href="#request" className="text-sm font-medium text-brand-600 hover:underline">Platform nahi mila? →</a>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {platforms.map((p) => (
            <article key={p.id} className="group flex flex-col rounded-2xl border border-ink-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-md">
              <div className="flex items-center gap-3">
                <PlatformMark name={p.name} className="transition group-hover:bg-brand-600 group-hover:text-white" />
                <div className="min-w-0">
                  <h3 className="font-semibold text-ink-900">{p.name}</h3>
                  {p.websiteUrl && (
                    <a href={p.websiteUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-brand-600 hover:underline">
                      {p.websiteUrl.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} ↗
                    </a>
                  )}
                </div>
              </div>
              <p className="mt-2 line-clamp-3 text-sm text-ink-600">{p.description}</p>
              {p.projects.length === 0 ? (
                <p className="mt-4 text-xs text-ink-400">Projects coming soon</p>
              ) : (
                <ul className="mt-4 space-y-2 border-t border-ink-100 pt-3">
                  {p.projects.map((pr) => (
                    <li key={pr.id} className="flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink-800">{pr.name}</p>
                        <p className="text-xs text-ink-500">
                          {pr.chapterCount > 0 && `${pr.chapterCount} topic${pr.chapterCount === 1 ? "" : "s"} · `}
                          {pr.taskCount} task{pr.taskCount === 1 ? "" : "s"} · {pricingLabel(settings.paymentsEnabled)}
                        </p>
                      </div>
                      <ProjectStatusBadge status={pr.status} />
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Request a platform */}
      <section id="request" className="scroll-mt-20 px-4 pb-16 sm:px-6">
        <div className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl bg-gradient-to-br from-amber-50 via-white to-brand-50 p-6 ring-1 ring-ink-200 sm:p-10">
          <span className="absolute -right-6 -top-6 text-8xl opacity-20" aria-hidden>🔎</span>
          <h2 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">Aapka platform list mein nahi hai?</h2>
          <p className="mt-2 max-w-xl text-ink-600">Koi baat nahi! Platform aur project ka naam bhejo — hum guide banakar add kar denge aur aapko bata denge.</p>
          <div className="mt-6">
            <PlatformRequestForm />
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="bg-ink-900 text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">Yahan kya-kya milta hai</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10 transition hover:bg-white/10">
                <span className="text-3xl" aria-hidden>{f.emoji}</span>
                <h3 className="mt-3 font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-white/70">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight text-ink-900">Sawaal-jawaab</h2>
        <div className="mt-8 space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-xl border border-ink-200 bg-white px-5 py-4 open:shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink-900">
                {f.q}
                <span className="text-ink-400 transition group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <p className="mt-2 text-sm text-ink-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-4 pb-16 sm:px-6">
        <div className="mx-auto max-w-4xl rounded-3xl bg-gradient-to-r from-brand-600 to-brand-900 px-6 py-12 text-center text-white sm:px-10">
          <h2 className="text-3xl font-bold tracking-tight">Ready? Chaliye shuru karte hain 🚀</h2>
          <p className="mx-auto mt-2 max-w-lg text-white/80">Sign up karo — hamari team WhatsApp pe aapse connect karegi.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <LinkButton href={home ?? "/signup"} size="lg" variant="light">
              {home ? "Open my dashboard" : "Sign up now"}
            </LinkButton>
            {support && (
              <a href={support} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-lg px-5 font-medium ring-1 ring-white/40 hover:bg-white/10">
                💬 WhatsApp us
              </a>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-ink-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-ink-500 sm:px-6">
          <p>© {new Date().getFullYear()} {APP_NAME}. You always work on each platform with your own account.</p>
          <div className="flex gap-4">
            <Link href="/login" className="hover:text-ink-900">Log in</Link>
            <Link href="/signup" className="hover:text-ink-900">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
