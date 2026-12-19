import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, CircleDashed, CircleHelp, ClipboardCheck, Clock, MinusCircle, XCircle, type LucideIcon } from "lucide-react";
import { api, type CheckStatus, type ChecklistResult, type ChecklistTemplate, type Person } from "../api";
import { Empty, PageHeader, SkeletonList, useLoad, useToast } from "../ui";

export const checkStyle: Record<CheckStatus, { label: string; icon: LucideIcon; cls: string }> = {
  CONFIRMED: { label: "Confirmed", icon: CheckCircle2, cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  POSSIBLE: { label: "Possibly available", icon: CircleHelp, cls: "bg-sky-50 text-sky-700 ring-sky-200" },
  MISSING: { label: "Missing", icon: XCircle, cls: "bg-rose-50 text-rose-700 ring-rose-200" },
  EXPIRED: { label: "Expired", icon: Clock, cls: "bg-orange-50 text-orange-700 ring-orange-200" },
  NEEDS_VERIFICATION: { label: "Needs verification", icon: AlertTriangle, cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  NOT_APPLICABLE: { label: "Not applicable", icon: MinusCircle, cls: "bg-stone-100 text-stone-500 ring-stone-200" },
};

export default function Checklists() {
  const toast = useToast();
  const templates = useLoad<ChecklistTemplate[]>(api.checklists);
  const people = useLoad<Person[]>(api.people);
  const [key, setKey] = useState("");
  const [personId, setPersonId] = useState("");
  const [result, setResult] = useState<ChecklistResult | null>(null);
  const [busy, setBusy] = useState(false);

  const evaluate = async (k = key) => {
    if (!k) return;
    setBusy(true);
    try { setResult(await api.evaluateChecklist(k, personId || undefined)); } catch (e) { toast("error", (e as Error).message); } finally { setBusy(false); }
  };
  const counts = result ? result.items.reduce<Record<string, number>>((a, i) => ({ ...a, [i.status]: (a[i.status] || 0) + 1 }), {}) : {};
  const ready = result ? Math.round(((counts.CONFIRMED || 0) / Math.max(1, result.items.filter((i) => i.status !== "NOT_APPLICABLE").length)) * 100) : 0;

  return (
    <div>
      <PageHeader title="Readiness checklists" subtitle="What would you need for a claim, a loan or an application — and do you already have it?" />
      {templates.loading ? <SkeletonList n={2} /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(templates.data || []).map((t) => (
            <button key={t.key} onClick={() => { setKey(t.key); evaluate(t.key); }} className={`card p-5 text-left transition hover:border-brand-300 ${key === t.key ? "ring-2 ring-brand-500 border-transparent" : ""}`}>
              <ClipboardCheck className="h-5 w-5 text-brand-600" />
              <p className="mt-3 font-semibold text-stone-900">{t.name}</p>
              <p className="text-sm text-stone-500 mt-1 line-clamp-2">{t.description}</p>
              <p className="text-xs text-stone-400 mt-3">{t.items.length} items</p>
            </button>
          ))}
        </div>
      )}
      <div className="mt-6 flex flex-col sm:flex-row gap-3 sm:items-end">
        <div className="sm:w-72"><label className="label" htmlFor="cp">For person</label><select id="cp" className="input" value={personId} onChange={(e) => setPersonId(e.target.value)}><option value="">Whole family</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <button className="btn-primary" disabled={!key || busy} onClick={() => evaluate()}>{busy ? "Checking…" : "Evaluate"}</button>
      </div>

      {!result ? !busy && <div className="card mt-6"><Empty icon={ClipboardCheck} title="Pick a checklist" body="Choose a template above to see which documents you have, which are missing and which need checking." /></div> : (
        <div className="card mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><h2 className="text-lg font-semibold text-stone-900">{result.name}</h2><p className="text-sm text-stone-500">{ready}% confirmed</p></div>
            <div className="flex flex-wrap gap-2">{(Object.keys(checkStyle) as CheckStatus[]).filter((s) => counts[s]).map((s) => <span key={s} className={`chip ring-1 ${checkStyle[s].cls}`}>{counts[s]} {checkStyle[s].label.toLowerCase()}</span>)}</div>
          </div>
          <div className="mt-3 h-2 rounded-full bg-stone-100 overflow-hidden"><div className="h-full bg-emerald-500 rounded-full" style={{ width: `${ready}%` }} /></div>
          <ul className="mt-6 divide-y divide-stone-100">
            {result.items.map((i, idx) => {
              const s = checkStyle[i.status] || { label: i.status, icon: CircleDashed, cls: "bg-stone-100 text-stone-600 ring-stone-200" };
              const I = s.icon;
              return (
                <li key={idx} className="py-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <span className={`chip ring-1 w-fit ${s.cls}`}><I className="h-3.5 w-3.5" />{s.label}</span>
                  <div className="flex-1"><p className="font-medium text-stone-800">{i.label}</p><p className="text-sm text-stone-500">{i.reason}</p></div>
                  {i.documentId ? <Link to={`/app/documents/${i.documentId}`} className="text-sm text-brand-700 hover:underline">{i.documentName}</Link> : i.status === "MISSING" && <Link to="/app/vault" className="btn-secondary py-1.5 text-xs">Upload</Link>}
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs text-stone-500 bg-stone-50 rounded-lg p-3">{result.disclaimer || "This checklist is guidance based on your uploaded documents. Requirements vary by institution — confirm with the relevant authority."}</p>
        </div>
      )}
    </div>
  );
}
