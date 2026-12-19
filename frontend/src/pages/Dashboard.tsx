import { Link } from "react-router-dom";
import { AlertOctagon, ArrowRight, Bell, CalendarClock, CheckCircle2, ClipboardList, FileStack, FileWarning, Upload, Users } from "lucide-react";
import { api, type Dashboard as D } from "../api";
import { CategoryIcon, DocStatus, Empty, PageHeader, Skeleton, fmtDate, levelStyle, priorityStyle, useLoad } from "../ui";
import { useSession } from "../session";

function Ring({ score }: { score: number }) {
  const r = 54, c = 2 * Math.PI * r, off = c - (Math.max(0, Math.min(100, score)) / 100) * c;
  const color = score >= 75 ? "#2f968d" : score >= 50 ? "#d97706" : "#e11d48";
  return (
    <svg viewBox="0 0 128 128" className="h-36 w-36 -rotate-90" role="img" aria-label={`Readiness ${score} out of 100`}>
      <circle cx="64" cy="64" r={r} stroke="#e7e5e4" strokeWidth="12" fill="none" />
      <circle cx="64" cy="64" r={r} stroke={color} strokeWidth="12" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} style={{ transition: "stroke-dashoffset 1s ease" }} />
    </svg>
  );
}

function Section({ title, to, children }: { title: string; to?: string; children: React.ReactNode }) {
  return (
    <div className="card p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-stone-900">{title}</h2>
        {to && <Link to={to} className="text-sm text-brand-700 hover:underline inline-flex items-center gap-1">View all<ArrowRight className="h-3.5 w-3.5" /></Link>}
      </div>
      {children}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useSession();
  const { data, loading } = useLoad<D>(api.dashboard);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  if (loading || !data) return (
    <div><Skeleton className="h-8 w-64 mb-8" /><div className="grid lg:grid-cols-3 gap-6"><Skeleton className="h-64 lg:col-span-1" /><Skeleton className="h-64 lg:col-span-2" /></div><div className="grid md:grid-cols-2 gap-6 mt-6"><Skeleton className="h-56" /><Skeleton className="h-56" /></div></div>
  );
  const { readiness, counts } = data;
  const tiles = [
    { label: "Documents", value: counts.documents, icon: FileStack, to: "/app/vault" },
    { label: "People", value: counts.people, icon: Users, to: "/app/family" },
    { label: "Needs review", value: counts.needsReview, icon: FileWarning, to: "/app/vault", warn: counts.needsReview > 0 },
    { label: "Open tasks", value: counts.openTasks, icon: ClipboardList, to: "/app/tasks" },
    { label: "Contradictions", value: counts.contradictions, icon: AlertOctagon, to: "/app/consistency", warn: counts.contradictions > 0 },
    { label: "Expiring soon", value: counts.expiringSoon, icon: CalendarClock, to: "/app/tasks", warn: counts.expiringSoon > 0 },
  ];

  return (
    <div>
      <PageHeader title={`${greet}, ${user?.name?.split(" ")[0] || ""}`} subtitle="Here's what your family's paperwork looks like today."
        actions={<Link to="/app/vault" className="btn-primary"><Upload className="h-4 w-4" />Upload documents</Link>} />

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="card p-6 flex flex-col items-center text-center">
          <div className="relative">
            <Ring score={readiness.score} />
            <div className="absolute inset-0 grid place-items-center"><div><p className="text-4xl font-semibold text-stone-900">{readiness.score}</p><p className="text-xs text-stone-500">of 100</p></div></div>
          </div>
          <p className="mt-3 font-semibold text-stone-900">{readiness.label || "Family readiness"}</p>
          <p className="mt-2 text-xs text-stone-500 bg-stone-50 rounded-lg px-3 py-2">{readiness.note || "Reflects documented completeness and pending tasks, not legal validity."}</p>
        </div>
        <div className="card p-6 lg:col-span-2">
          <h2 className="font-semibold text-stone-900 mb-4">Readiness breakdown</h2>
          <div className="space-y-4">
            {readiness.breakdown.map((b) => (
              <div key={b.name}>
                <div className="flex justify-between text-sm"><span className="font-medium text-stone-700">{b.name} <span className="text-stone-400 font-normal">· weight {Math.round(b.weight * (b.weight <= 1 ? 100 : 1))}%</span></span><span className="text-stone-600">{Math.round(b.score)}</span></div>
                <div className="mt-1.5 h-2 rounded-full bg-stone-100 overflow-hidden"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, b.score)}%` }} /></div>
                <p className="mt-1 text-xs text-stone-500">{b.detail}</p>
              </div>
            ))}
            {readiness.breakdown.length === 0 && <p className="text-sm text-stone-500">Upload documents to see your readiness breakdown.</p>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mt-6">
        {tiles.map(({ label, value, icon: I, to, warn }) => (
          <Link key={label} to={to} className="card p-4 hover:border-brand-300 transition group">
            <I className={`h-5 w-5 ${warn ? "text-amber-600" : "text-brand-600"}`} />
            <p className="mt-3 text-2xl font-semibold text-stone-900">{value}</p>
            <p className="text-xs text-stone-500 group-hover:text-stone-700">{label}</p>
          </Link>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-6 mt-6">
        <Section title="Expiring soon" to="/app/tasks">
          {data.expiring.length === 0 ? <Empty icon={CalendarClock} title="Nothing expiring soon" body="We'll warn you 90, 30 and 0 days before any document expires." /> : (
            <ol className="relative border-l border-stone-200 ml-2 space-y-4">
              {data.expiring.slice(0, 6).map((r, i) => (
                <li key={i} className="ml-5">
                  <span className={`absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full ring-4 ring-white ${r.level === "OVERDUE" ? "bg-rose-500" : r.level === "URGENT" ? "bg-orange-500" : r.level === "WARNING" ? "bg-amber-400" : "bg-stone-300"}`} />
                  <Link to={`/app/documents/${r.documentId}`} className="font-medium text-sm text-stone-800 hover:text-brand-700">{r.documentName}</Link>
                  <div className="flex items-center gap-2 mt-1"><span className="text-xs text-stone-500">{fmtDate(r.dueDate)}</span><span className={`chip ring-1 ${levelStyle[r.level]}`}>{r.daysLeft < 0 ? `${-r.daysLeft}d overdue` : `${r.daysLeft}d left`}</span></div>
                </li>
              ))}
            </ol>
          )}
        </Section>
        <Section title="Open tasks" to="/app/tasks">
          {data.tasks.length === 0 ? <Empty icon={CheckCircle2} title="You're all caught up" body="Tasks from life events and reminders will appear here." /> : (
            <ul className="divide-y divide-stone-100">
              {data.tasks.slice(0, 6).map((t) => (
                <li key={t.id} className="py-3 flex items-center gap-3">
                  <span className={`chip ring-1 ${priorityStyle[t.priority]}`}>{t.priority.toLowerCase()}</span>
                  <span className="text-sm text-stone-800 flex-1">{t.title}</span>
                  <span className="text-xs text-stone-500">{fmtDate(t.dueDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Recent uploads" to="/app/vault">
          {data.recentDocuments.length === 0 ? <Empty icon={Upload} title="No documents yet" body="Start with identity documents, insurance policies and property papers." action={<Link to="/app/vault" className="btn-primary">Upload your first document</Link>} /> : (
            <ul className="space-y-2">
              {data.recentDocuments.slice(0, 6).map((d) => (
                <li key={d.id}><Link to={`/app/documents/${d.id}`} className="flex items-center gap-3 rounded-xl p-2 -mx-2 hover:bg-stone-50">
                  <CategoryIcon category={d.category} size="sm" />
                  <div className="flex-1 min-w-0"><p className="text-sm font-medium text-stone-800 truncate">{d.name}</p><p className="text-xs text-stone-500">{fmtDate(d.uploadedAt)}</p></div>
                  <DocStatus status={d.status} />
                </Link></li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Missing items" to="/app/checklists">
          {data.missing.length === 0 ? <Empty icon={ClipboardList} title="No gaps detected" body="Run a checklist to see what a claim or application would need." /> : (
            <ul className="space-y-2">
              {data.missing.slice(0, 8).map((m, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl bg-rose-50/50 px-3 py-2.5">
                  <Bell className="h-4 w-4 text-rose-500 shrink-0" />
                  <span className="text-sm text-stone-800 flex-1">{m.label}</span>
                  <span className="text-xs text-stone-500">{m.checklist}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      {counts.needsReview > 0 && (
        <Link to="/app/vault?status=NEEDS_REVIEW" className="mt-6 card p-5 flex items-center gap-4 border-amber-200 bg-amber-50/40 hover:bg-amber-50">
          <FileWarning className="h-6 w-6 text-amber-600" />
          <div className="flex-1"><p className="font-medium text-stone-900">{counts.needsReview} document{counts.needsReview > 1 ? "s" : ""} need your review</p><p className="text-sm text-stone-600">Some extracted values have low confidence. Verify them so they can be relied on.</p></div>
          <ArrowRight className="h-5 w-5 text-stone-400" />
        </Link>
      )}
    </div>
  );
}
