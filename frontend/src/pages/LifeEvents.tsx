import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Baby, Briefcase, CalendarHeart, Car, GraduationCap, Heart, Home, Landmark, Shield, Sunset, Flower2, Truck, XCircle, CheckCircle2, ListChecks, type LucideIcon } from "lucide-react";
import { api, type LifeEvent, type LifeEventType, type Person } from "../api";
import { Empty, Modal, PageHeader, Skeleton, fmtDate, priorityStyle, useLoad, useToast } from "../ui";

const icons: Record<string, LucideIcon> = {
  MARRIAGE: Heart, BIRTH: Baby, MOVE_HOME: Truck, BUY_PROPERTY: Home, NEW_JOB: Briefcase, RETIREMENT: Sunset,
  EDUCATION_ADMISSION: GraduationCap, INSURANCE_RENEWAL: Shield, LOAN_CLOSURE: Landmark, DEATH: Flower2, VEHICLE: Car,
};

function Result({ ev, typeName }: { ev: LifeEvent; typeName: string }) {
  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-stone-200 p-4">
          <h4 className="font-medium text-stone-900 flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" />Relevant documents</h4>
          {ev.relevantDocuments.length === 0 ? <p className="text-sm text-stone-500 mt-2">None found in your vault yet.</p> : (
            <ul className="mt-2 space-y-2">{ev.relevantDocuments.map((d) => <li key={d.documentId}><Link to={`/app/documents/${d.documentId}`} className="text-sm font-medium text-brand-700 hover:underline">{d.name}</Link><p className="text-xs text-stone-500">{d.why}</p></li>)}</ul>
          )}
        </div>
        <div className="rounded-2xl border border-rose-100 bg-rose-50/30 p-4">
          <h4 className="font-medium text-stone-900 flex items-center gap-2"><XCircle className="h-4 w-4 text-rose-600" />Missing information</h4>
          {ev.missing.length === 0 ? <p className="text-sm text-stone-500 mt-2">Nothing obviously missing.</p> : (
            <ul className="mt-2 space-y-2">{ev.missing.map((m, i) => <li key={i}><p className="text-sm font-medium text-stone-800">{m.label}</p><p className="text-xs text-stone-500">{m.reason}</p></li>)}</ul>
          )}
        </div>
      </div>
      <div className="rounded-2xl border border-stone-200 p-4">
        <h4 className="font-medium text-stone-900 flex items-center gap-2"><ListChecks className="h-4 w-4 text-brand-600" />Tasks created ({ev.tasks.length})</h4>
        <ul className="mt-2 divide-y divide-stone-100">{ev.tasks.map((t) => <li key={t.id} className="py-2 flex items-center gap-3"><span className={`chip ring-1 ${priorityStyle[t.priority]}`}>{t.priority.toLowerCase()}</span><span className="text-sm flex-1">{t.title}</span><span className="text-xs text-stone-500">{fmtDate(t.dueDate)}</span></li>)}</ul>
        {ev.tasks.length > 0 && <Link to="/app/tasks" className="mt-2 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">Go to tasks<ArrowRight className="h-3.5 w-3.5" /></Link>}
      </div>
      {ev.nextSteps.length > 0 && (
        <div className="rounded-2xl bg-brand-50/50 border border-brand-100 p-4">
          <h4 className="font-medium text-stone-900">Suggested next steps</h4>
          <ol className="mt-2 space-y-1.5 list-decimal list-inside text-sm text-stone-700">{ev.nextSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </div>
      )}
      <p className="text-xs text-stone-500 bg-stone-50 rounded-lg p-3">{ev.disclaimer || "This is administrative guidance based on your documents, not legal or financial advice."} <span className="sr-only">{typeName}</span></p>
    </div>
  );
}

export default function LifeEvents() {
  const toast = useToast();
  const types = useLoad<LifeEventType[]>(api.lifeEventTypes);
  const people = useLoad<Person[]>(api.people);
  const history = useLoad<LifeEvent[]>(api.lifeEvents);
  const [type, setType] = useState<LifeEventType | null>(null);
  const [form, setForm] = useState({ personId: "", date: new Date().toISOString().slice(0, 10), notes: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LifeEvent | null>(null);
  const [view, setView] = useState<LifeEvent | null>(null);
  const tName = (k: string) => types.data?.find((t) => t.key === k)?.name || k.replace(/_/g, " ").toLowerCase();

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!type) return;
    setBusy(true);
    try { const r = await api.createLifeEvent({ type: type.key, personId: form.personId || undefined, date: form.date, notes: form.notes || undefined }); setResult(r); history.reload(); toast("success", `${r.tasks.length} tasks created`); }
    catch (err) { toast("error", (err as Error).message); } finally { setBusy(false); }
  };
  const close = () => { setType(null); setResult(null); setForm({ personId: "", date: new Date().toISOString().slice(0, 10), notes: "" }); };

  return (
    <div>
      <PageHeader title="Life events" subtitle="When something big happens, VelliFam works out which documents matter, what's missing and what to do next." />
      {types.loading ? <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div> : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {(types.data || []).map((t) => { const I = icons[t.key] || CalendarHeart; return (
            <button key={t.key} onClick={() => setType(t)} className="card p-5 text-left hover:border-brand-300 hover:-translate-y-0.5 transition group">
              <div className="h-10 w-10 rounded-xl bg-brand-50 text-brand-700 grid place-items-center group-hover:bg-brand-700 group-hover:text-white transition"><I className="h-5 w-5" /></div>
              <p className="mt-3 text-sm font-medium text-stone-900">{t.name}</p>
            </button>
          ); })}
        </div>
      )}

      <h2 className="font-semibold text-stone-900 mt-10 mb-3">Past events</h2>
      <div className="card">
        {history.loading ? <div className="p-4"><Skeleton className="h-16" /></div> : (history.data || []).length === 0 ? <Empty icon={CalendarHeart} title="No life events recorded" body="Pick an event above — even a planned one — to get a tailored plan." /> : (
          <ul className="divide-y divide-stone-100">{history.data!.map((ev) => { const I = icons[ev.type] || CalendarHeart; return (
            <li key={ev.id}><button onClick={() => setView(ev)} className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-stone-50">
              <I className="h-5 w-5 text-brand-600" /><span className="flex-1 font-medium text-stone-800">{tName(ev.type)}</span>
              <span className="text-xs text-stone-500">{ev.tasks.length} tasks · {ev.missing.length} missing</span><span className="text-sm text-stone-500">{fmtDate(ev.date)}</span>
            </button></li>
          ); })}</ul>
        )}
      </div>

      <Modal open={!!type} onClose={close} title={result ? `${type?.name} — your plan` : type?.name || ""} wide={!!result}>
        {result ? <><Result ev={result} typeName={type?.name || ""} /><div className="mt-5 flex justify-end"><button className="btn-primary" onClick={close}>Done</button></div></> : (
          <form onSubmit={submit} className="space-y-4">
            <div className="flex gap-2 text-xs text-stone-500"><span className="chip bg-brand-700 text-white">1 Details</span><span className="chip bg-stone-100">2 Your plan</span></div>
            <div><label className="label" htmlFor="lp">Who is this about?</label><select id="lp" className="input" value={form.personId} onChange={(e) => setForm({ ...form, personId: e.target.value })}><option value="">Whole family</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className="label" htmlFor="ld">Date (past or planned)</label><input id="ld" type="date" required className="input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div><label className="label" htmlFor="ln">Notes <span className="text-stone-400 font-normal">(optional)</span></label><textarea id="ln" rows={2} className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={close}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? "Analysing…" : "Build my plan"}</button></div>
          </form>
        )}
      </Modal>
      <Modal open={!!view} onClose={() => setView(null)} title={view ? `${tName(view.type)} · ${fmtDate(view.date)}` : ""} wide>{view && <Result ev={view} typeName={tName(view.type)} />}</Modal>
    </div>
  );
}
