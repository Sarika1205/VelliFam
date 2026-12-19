import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AlertOctagon, CalendarClock, ClipboardCheck, Lock, Network, Quote } from "lucide-react";
import { api } from "../api";
import { useSession } from "../session";
import { useToast } from "../ui";
import { Logo } from "../Layout";

const points = [
  { icon: Network, title: "Family knowledge graph", body: "See how people, properties, policies and documents connect." },
  { icon: ClipboardCheck, title: "Know what's missing", body: "Checklists for claims, loans, admissions and life events." },
  { icon: AlertOctagon, title: "Catch contradictions", body: "Spot mismatched names, dates and nominees across documents." },
  { icon: CalendarClock, title: "Never miss an expiry", body: "Escalating reminders and a calendar feed for the whole family." },
];

export default function Landing({ mode }: { mode?: "login" | "register" }) {
  const { user, login } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [tab, setTab] = useState<"login" | "register">(mode || "register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/app" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (tab === "register" && password.length < 8) return toast("error", "Password must be at least 8 characters.");
    setBusy(true);
    try {
      const r = tab === "login" ? await api.login({ email, password }) : await api.register({ name, email, password });
      await login(r.token, r.user);
      toast("success", tab === "login" ? `Welcome back, ${r.user.name}.` : "Your family workspace is ready.");
      nav("/app");
    } catch (err) { toast("error", (err as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-indigo-950 text-white px-8 sm:px-14 py-10 flex flex-col">
        <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative"><Logo light /></div>
        <div className="relative flex-1 flex flex-col justify-center py-12 max-w-xl">
          <p className="text-brand-200 text-sm font-medium tracking-wide uppercase">Family administrative intelligence</p>
          <h1 className="mt-4 text-4xl sm:text-5xl font-semibold leading-tight tracking-tight">Know what you have, what's missing, and what needs attention.</h1>
          <p className="mt-5 text-lg text-brand-100/80">VelliFam understands your family's documents — not just stores them. Every answer is traced back to the page it came from.</p>
          <div className="mt-10 grid sm:grid-cols-2 gap-4">
            {points.map(({ icon: I, title, body }) => (
              <div key={title} className="rounded-2xl bg-white/[.06] ring-1 ring-white/10 p-4">
                <I className="h-5 w-5 text-brand-300" />
                <p className="mt-3 font-medium">{title}</p>
                <p className="mt-1 text-sm text-brand-100/70">{body}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="relative flex items-start gap-3 text-sm text-brand-100/70 max-w-lg">
          <Quote className="h-4 w-4 shrink-0 mt-0.5" />
          <p>Uncertain readings are never treated as fact. You verify; VelliFam remembers.</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12 bg-stone-50">
        <div className="w-full max-w-md">
          <div className="card p-8">
            <div className="flex rounded-xl bg-stone-100 p-1 mb-8" role="tablist">
              {(["register", "login"] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                  className={`flex-1 rounded-lg py-2 text-sm font-medium transition ${tab === t ? "bg-white shadow-soft text-stone-900" : "text-stone-500"}`}>
                  {t === "login" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>
            <h2 className="text-xl font-semibold text-stone-900">{tab === "login" ? "Welcome back" : "Start your family vault"}</h2>
            <p className="text-sm text-stone-500 mt-1">{tab === "login" ? "Sign in to your workspace." : "We'll create a private family workspace for you."}</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              {tab === "register" && (
                <div><label htmlFor="name" className="label">Full name</label><input id="name" className="input" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
              )}
              <div><label htmlFor="email" className="label">Email</label><input id="email" type="email" className="input" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
              <div>
                <label htmlFor="pw" className="label">Password</label>
                <input id="pw" type="password" className="input" required minLength={tab === "register" ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={tab === "login" ? "current-password" : "new-password"} />
                {tab === "register" && <p className="text-xs text-stone-400 mt-1.5">At least 8 characters.</p>}
              </div>
              <button className="btn-primary w-full py-3" disabled={busy}>{busy ? "Please wait…" : tab === "login" ? "Sign in" : "Create account"}</button>
            </form>
          </div>
          <p className="mt-6 flex items-center justify-center gap-2 text-xs text-stone-500"><Lock className="h-3.5 w-3.5" />Files are encrypted at rest. Links to files expire in 5 minutes.</p>
          <p className="mt-2 text-center text-xs text-stone-400"><Link to="/" className="hover:underline">VelliFam</Link> · Not legal advice.</p>
        </div>
      </section>
    </div>
  );
}
