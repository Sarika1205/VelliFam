import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertOctagon, CheckCircle2, Info } from "lucide-react";
import { api, type Contradiction, type Side } from "../api";
import { Empty, Modal, PageHeader, SkeletonList, useLoad, useToast } from "../ui";

const sev: Record<string, string> = { HIGH: "bg-rose-50 text-rose-700 ring-rose-200", MEDIUM: "bg-amber-50 text-amber-700 ring-amber-200", LOW: "bg-stone-100 text-stone-600 ring-stone-200" };
const typeLabel = (t: string) => t.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

function SideCard({ s, tag }: { s: Side; tag: string }) {
  return (
    <Link to={`/app/documents/${s.documentId}?page=${s.page}`} className="block rounded-xl border border-stone-200 bg-stone-50/60 p-4 hover:border-brand-300">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">{tag}</p>
      <p className="mt-1 text-sm font-medium text-stone-800 truncate">{s.documentName}</p>
      <p className="text-xs text-stone-500">page {s.page} · {s.field}</p>
      <p className="mt-2 text-base font-semibold text-stone-900 break-words">{s.value || "—"}</p>
    </Link>
  );
}

export default function Consistency() {
  const toast = useToast();
  const list = useLoad<Contradiction[]>(api.contradictions);
  const [filter, setFilter] = useState<"OPEN" | "ALL">("OPEN");
  const [acting, setActing] = useState<{ c: Contradiction; status: "RESOLVED" | "DISMISSED" } | null>(null);
  const [note, setNote] = useState("");
  const items = (list.data || []).filter((c) => filter === "ALL" || c.status === "OPEN");

  const submit = async () => {
    if (!acting) return;
    try { await api.resolveContradiction(acting.c.id, { status: acting.status, note }); toast("success", acting.status === "RESOLVED" ? "Marked resolved" : "Dismissed"); setActing(null); setNote(""); list.reload(); }
    catch (e) { toast("error", (e as Error).message); }
  };

  return (
    <div>
      <PageHeader title="Consistency check" subtitle="Where your documents disagree with each other — mismatched names, dates of birth, addresses, nominees, expiries and duplicates." />
      <div className="card p-4 mb-6 flex gap-3 items-start bg-brand-50/40 border-brand-100">
        <Info className="h-5 w-5 text-brand-700 shrink-0 mt-0.5" />
        <p className="text-sm text-stone-700">Nothing is changed automatically. VelliFam only points out differences; you decide which document is correct and update records with the issuing authority where needed.</p>
      </div>
      <div className="flex gap-2 mb-4">{(["OPEN", "ALL"] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`chip px-3.5 py-1.5 ring-1 ${filter === f ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200 text-stone-600"}`}>{f === "OPEN" ? "Open" : "All"}</button>)}</div>
      {list.loading ? <SkeletonList n={3} /> : items.length === 0 ? (
        <div className="card"><Empty icon={CheckCircle2} title="No contradictions found" body="Your documents agree with each other. We re-check every time you upload or correct a value." /></div>
      ) : (
        <div className="space-y-4">
          {items.map((c) => (
            <article key={c.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <AlertOctagon className={`h-5 w-5 ${c.severity === "HIGH" ? "text-rose-600" : c.severity === "MEDIUM" ? "text-amber-600" : "text-stone-500"}`} />
                <h3 className="font-semibold text-stone-900">{typeLabel(c.type)}</h3>
                <span className={`chip ring-1 ${sev[c.severity]}`}>{c.severity.toLowerCase()} severity</span>
                {c.status !== "OPEN" && <span className="chip bg-emerald-50 text-emerald-700">{c.status.toLowerCase()}</span>}
              </div>
              <p className="mt-2 text-sm text-stone-600">{c.explanation}</p>
              <div className={`mt-4 grid gap-3 ${c.b ? "md:grid-cols-2" : ""}`}><SideCard s={c.a} tag="Document A" />{c.b && <SideCard s={c.b} tag="Document B" />}</div>
              {c.resolutionNote && <p className="mt-3 text-sm text-stone-500 italic">Note: {c.resolutionNote}</p>}
              {c.status === "OPEN" && (
                <div className="mt-4 flex gap-2 justify-end">
                  <button className="btn-ghost" onClick={() => setActing({ c, status: "DISMISSED" })}>Dismiss</button>
                  <button className="btn-primary" onClick={() => setActing({ c, status: "RESOLVED" })}>Mark resolved</button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <Modal open={!!acting} onClose={() => setActing(null)} title={acting?.status === "RESOLVED" ? "Mark as resolved" : "Dismiss this item"}>
        <label className="label" htmlFor="note">Note for your family (what did you check or fix?)</label>
        <textarea id="note" className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Passport has the correct DOB; PAN correction requested." />
        <p className="text-xs text-stone-500 mt-2">This doesn't modify any document or extracted value.</p>
        <div className="mt-5 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setActing(null)}>Cancel</button><button className="btn-primary" onClick={submit}>Confirm</button></div>
      </Modal>
    </div>
  );
}
