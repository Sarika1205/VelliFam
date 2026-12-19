import { useMemo, useRef, useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, FileStack, Loader2, Search, UploadCloud, X, XCircle } from "lucide-react";
import { api, CATEGORIES, type Doc, type Person, type SearchHit } from "../api";
import { CategoryIcon, DocStatus, Empty, PageHeader, SkeletonList, categoryMeta, fmtDate, fmtSize, useLoad, useToast } from "../ui";

type Up = { id: string; name: string; pct: number; state: "uploading" | "processing" | "done" | "error"; msg?: string; docId?: string };

export default function Vault() {
  const toast = useToast();
  const [params] = useSearchParams();
  const [category, setCategory] = useState<string>("");
  const [personId, setPersonId] = useState<string>("");
  const [folder, setFolder] = useState<string>("");
  const [statusF] = useState<string>(params.get("status") || "");
  const docs = useLoad<Doc[]>(() => api.documents({ category: category || undefined, personId: personId || undefined }), [category, personId]);
  const people = useLoad<Person[]>(api.people);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [uploads, setUploads] = useState<Up[]>([]);
  const [drag, setDrag] = useState(false);
  const [upPerson, setUpPerson] = useState("");
  const [upFolder, setUpFolder] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const folders = useMemo(() => Array.from(new Set((docs.data || []).map((d) => d.folder).filter(Boolean))) as string[], [docs.data]);
  const visible = (docs.data || []).filter((d) => (!folder || d.folder === folder) && (!statusF || d.status === statusF));
  const personName = (id: string | null) => people.data?.find((p) => p.id === id)?.name;

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!q.trim()) { setHits(null); return; }
    setSearching(true);
    try { setHits(await api.search(q.trim())); } catch (err) { toast("error", (err as Error).message); } finally { setSearching(false); }
  };

  const handleFiles = (files: FileList | File[]) => {
    Array.from(files).forEach((file) => {
      const id = Math.random().toString(36).slice(2);
      setUploads((u) => [{ id, name: file.name, pct: 0, state: "uploading" }, ...u]);
      const set = (p: Partial<Up>) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, ...p } : x)));
      api.uploadDocument(file, { personId: upPerson || undefined, folder: upFolder || undefined }, (pct) => set({ pct, state: pct >= 100 ? "processing" : "uploading" }))
        .then((d) => {
          set({ state: d.status === "FAILED" ? "error" : "done", pct: 100, docId: d.id, msg: d.status === "FAILED" ? "Stored, but automatic reading failed — you can still review it." : `Recognised as ${categoryMeta[d.category]?.label || d.category}` });
          docs.reload();
        })
        .catch((err: Error) => { set({ state: "error", msg: err.message }); toast("error", `${file.name}: ${err.message}`); });
    });
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files); };

  return (
    <div>
      <PageHeader title="Document vault" subtitle="Upload once. VelliFam reads, categorises and extracts key facts — with confidence and page references." />

      <div className="card p-6">
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
          className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${drag ? "border-brand-500 bg-brand-50" : "border-stone-200 bg-stone-50/50"}`}>
          <UploadCloud className="h-10 w-10 mx-auto text-brand-600" />
          <p className="mt-3 font-medium text-stone-800">Drag & drop documents here</p>
          <p className="text-sm text-stone-500 mt-1">PDF, DOCX, images, scans, spreadsheets or text · multiple files supported</p>
          <button className="btn-primary mt-4" onClick={() => input.current?.click()}>Choose files</button>
          <input ref={input} type="file" multiple hidden accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.tif,.tiff,.xlsx,.xls,.csv,.txt"
            onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ""; }} aria-label="Choose files to upload" />
          <div className="mt-5 flex flex-col sm:flex-row gap-3 justify-center max-w-lg mx-auto">
            <select aria-label="Assign uploads to person" className="input" value={upPerson} onChange={(e) => setUpPerson(e.target.value)}>
              <option value="">Belongs to… (optional)</option>
              {people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input aria-label="Folder for uploads" className="input" placeholder="Folder (optional)" value={upFolder} onChange={(e) => setUpFolder(e.target.value)} />
          </div>
        </div>
        {uploads.length > 0 && (
          <ul className="mt-4 space-y-2">
            {uploads.map((u) => (
              <li key={u.id} className="flex items-center gap-3 rounded-xl border border-stone-200 px-4 py-3">
                {u.state === "done" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : u.state === "error" ? <XCircle className="h-5 w-5 text-rose-600" /> : <Loader2 className="h-5 w-5 text-brand-600 animate-spin" />}
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between text-sm"><span className="font-medium truncate">{u.name}</span><span className="text-stone-500 text-xs">{u.state === "uploading" ? `${u.pct}%` : u.state === "processing" ? "Reading document…" : ""}</span></div>
                  {(u.state === "uploading" || u.state === "processing") && <div className="mt-1.5 h-1.5 rounded-full bg-stone-100 overflow-hidden"><div className={`h-full bg-brand-500 transition-all ${u.state === "processing" ? "animate-pulse" : ""}`} style={{ width: `${u.pct}%` }} /></div>}
                  {u.msg && <p className="text-xs text-stone-500 mt-0.5">{u.msg}</p>}
                </div>
                {u.docId && <Link to={`/app/documents/${u.docId}`} className="text-sm text-brand-700 hover:underline">Review</Link>}
                <button aria-label="Remove from list" onClick={() => setUploads((x) => x.filter((y) => y.id !== u.id))} className="text-stone-400 hover:text-stone-600"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={runSearch} className="mt-8 relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-stone-400" />
        <input aria-label="Search inside documents" className="input pl-12 py-3.5 text-base rounded-2xl" placeholder="Search inside every document — names, policy numbers, addresses…" value={q}
          onChange={(e) => { setQ(e.target.value); if (!e.target.value) setHits(null); }} />
        {searching && <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-brand-600 animate-spin" />}
      </form>

      {hits && (
        <div className="card mt-4 p-4">
          <div className="flex justify-between items-center px-2 mb-2"><p className="text-sm font-medium text-stone-700">{hits.length} match{hits.length === 1 ? "" : "es"} for “{q}”</p><button className="btn-ghost text-xs" onClick={() => { setHits(null); setQ(""); }}>Clear</button></div>
          {hits.length === 0 ? <p className="text-sm text-stone-500 px-2 py-4">No matches. Try a different word or a number from the document.</p> : (
            <ul className="divide-y divide-stone-100">
              {hits.map((h, i) => (
                <li key={i}><Link to={`/app/documents/${h.documentId}?page=${h.page}`} className="flex gap-3 p-3 rounded-xl hover:bg-stone-50">
                  <CategoryIcon category={h.category} size="sm" />
                  <div className="min-w-0"><p className="text-sm font-medium text-stone-800">{h.documentName} <span className="text-stone-400 font-normal">· page {h.page}</span></p>
                    <p className="text-sm text-stone-600 mt-0.5 line-clamp-2" dangerouslySetInnerHTML={{ __html: highlight(h.snippet, q) }} /></div>
                </Link></li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        <button onClick={() => setCategory("")} className={`chip px-3.5 py-1.5 ring-1 ${!category ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-stone-600 ring-stone-200 hover:bg-stone-50"}`}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => setCategory(c === category ? "" : c)} className={`chip px-3.5 py-1.5 ring-1 ${category === c ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-stone-600 ring-stone-200 hover:bg-stone-50"}`}>{categoryMeta[c].label}</button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        <select aria-label="Filter by person" className="input w-auto" value={personId} onChange={(e) => setPersonId(e.target.value)}>
          <option value="">Everyone</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Filter by folder" className="input w-auto" value={folder} onChange={(e) => setFolder(e.target.value)}>
          <option value="">All folders</option>{folders.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        {statusF && <span className="chip bg-amber-50 text-amber-700 ring-1 ring-amber-200 self-center">Showing: needs review</span>}
      </div>

      <div className="mt-6">
        {docs.loading ? <SkeletonList n={6} /> : visible.length === 0 ? (
          <div className="card"><Empty icon={FileStack} title="No documents here yet" body="Drop a passport, insurance policy or property deed above to get started." /></div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visible.map((d) => (
              <Link key={d.id} to={`/app/documents/${d.id}`} className="card p-5 hover:border-brand-300 hover:shadow-md transition flex flex-col">
                <div className="flex items-start gap-3">
                  <CategoryIcon category={d.category} />
                  <div className="min-w-0 flex-1"><p className="font-medium text-stone-900 truncate" title={d.name}>{d.name}</p><p className="text-xs text-stone-500 mt-0.5">{categoryMeta[d.category]?.label} · v{d.version} · {fmtSize(d.size)}</p></div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <DocStatus status={d.status} />
                  {personName(d.personId) && <span className="chip bg-stone-100 text-stone-600">{personName(d.personId)}</span>}
                  {d.folder && <span className="chip bg-stone-100 text-stone-600">{d.folder}</span>}
                </div>
                <div className="mt-auto pt-4 flex justify-between text-xs text-stone-500">
                  <span>Uploaded {fmtDate(d.uploadedAt)}</span>
                  {d.expiryDate && <span className={new Date(d.expiryDate) < new Date() ? "text-rose-600 font-medium" : ""}>Expires {fmtDate(d.expiryDate)}</span>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function highlight(snippet: string, q: string) {
  const esc = snippet.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const terms = q.trim().split(/\s+/).filter((t) => t.length > 1).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!terms.length) return esc;
  return esc.replace(new RegExp(`(${terms.join("|")})`, "gi"), '<mark class="bg-amber-100 text-stone-900 rounded px-0.5">$1</mark>');
}
