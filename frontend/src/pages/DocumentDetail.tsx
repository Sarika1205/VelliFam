import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, ExternalLink, FileText, GitCompare, Pencil, Trash2, Upload, X } from "lucide-react";
import { api, CATEGORIES, fileUrl, type Doc, type Field, type Person } from "../api";
import { CategoryIcon, Confidence, DocStatus, Empty, Modal, Skeleton, categoryMeta, fmtDate, fmtSize, useLoad, useToast } from "../ui";

export default function DocumentDetail() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const doc = useLoad<Doc>(() => api.document(id), [id]);
  const people = useLoad<Person[]>(api.people);
  const all = useLoad<Doc[]>(() => api.documents());
  const [preview, setPreview] = useState<string | null>(null);
  const [page, setPage] = useState<number>(Number(params.get("page")) || 1);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [compareWith, setCompareWith] = useState("");
  const [diff, setDiff] = useState<{ key: string; label: string; a: string; b: string; changed: boolean }[] | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const verInput = useRef<HTMLInputElement>(null);

  const loadPreview = () => api.documentLink(id).then((l) => setPreview(fileUrl(l.url))).catch(() => setPreview(null));
  useEffect(() => { loadPreview(); /* eslint-disable-next-line */ }, [id]);

  if (doc.loading && !doc.data) return <div className="space-y-4"><Skeleton className="h-10 w-80" /><div className="grid lg:grid-cols-2 gap-6"><Skeleton className="h-[520px]" /><Skeleton className="h-[520px]" /></div></div>;
  if (!doc.data) return <div className="card"><Empty icon={FileText} title="Document not found" body="It may have been deleted, or you may not have access." action={<Link className="btn-primary" to="/app/vault">Back to vault</Link>} /></div>;
  const d = doc.data;
  const fields = d.fields || [];
  const pages = d.pages || [];
  const isImage = d.mimeType?.startsWith("image/");
  const versions = (all.data || []).filter((x) => x.id !== d.id && (x.parentDocumentId === d.id || x.id === d.parentDocumentId || (d.parentDocumentId && x.parentDocumentId === d.parentDocumentId)));

  const saveField = async (f: Field, value: string, verified: boolean) => {
    try {
      const updated = await api.updateField(d.id, f.id, { value, verified });
      doc.setData({ ...d, fields: fields.map((x) => (x.id === f.id ? { ...x, ...updated, value, verified, confidence: verified ? 1 : x.confidence, correctedByUser: value !== f.value || x.correctedByUser } : x)) });
      setEditing(null);
      toast("success", verified ? `${f.label} verified` : `${f.label} updated`);
    } catch (e) { toast("error", (e as Error).message); }
  };
  const patch = async (b: Parameters<typeof api.patchDocument>[1]) => {
    try { const u = await api.patchDocument(d.id, b); doc.setData({ ...d, ...u, fields: u.fields || d.fields, pages: d.pages }); toast("success", "Document updated"); } catch (e) { toast("error", (e as Error).message); }
  };
  const newVersion = async (file: File) => {
    try { const nd = await api.uploadDocument(file, { replacesDocumentId: d.id, personId: d.personId || undefined, folder: d.folder || undefined }); toast("success", `Version ${nd.version} uploaded`); nav(`/app/documents/${nd.id}`); }
    catch (e) { toast("error", (e as Error).message); }
  };
  const runCompare = async () => {
    if (!compareWith) return;
    try { setDiff(await api.compare(d.id, compareWith)); } catch (e) { toast("error", (e as Error).message); }
  };
  const del = async () => { try { await api.deleteDocument(d.id); toast("success", "Document deleted"); nav("/app/vault"); } catch (e) { toast("error", (e as Error).message); } };

  return (
    <div>
      <Link to="/app/vault" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800 mb-4"><ArrowLeft className="h-4 w-4" />Vault</Link>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-6">
        <div className="flex items-start gap-4 min-w-0">
          <CategoryIcon category={d.category} />
          <div className="min-w-0">
            <h1 className="h-page truncate">{d.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-stone-500">
              <DocStatus status={d.status} /><span>v{d.version}</span><span>·</span><span>{fmtSize(d.size)}</span><span>·</span><span>{d.pageCount} page{d.pageCount === 1 ? "" : "s"}</span><span>·</span><span>Uploaded {fmtDate(d.uploadedAt)}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => verInput.current?.click()}><Upload className="h-4 w-4" />New version</button>
          <input ref={verInput} type="file" hidden onChange={(e) => e.target.files?.[0] && newVersion(e.target.files[0])} aria-label="Upload new version" />
          {preview && <a className="btn-secondary" href={preview} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />Open</a>}
          {d.status !== "VERIFIED" && <button className="btn-primary" onClick={() => patch({ status: "VERIFIED" })}><Check className="h-4 w-4" />Mark reviewed</button>}
          <button className="btn-ghost text-rose-600" onClick={() => setConfirmDel(true)} aria-label="Delete document"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="card p-4 mb-6 grid sm:grid-cols-3 gap-3">
        <div>
          <label className="label" htmlFor="cat">Category <span className="text-stone-400 font-normal">({Math.round(d.categoryConfidence * 100)}% sure)</span></label>
          <select id="cat" className="input" value={d.category} onChange={(e) => patch({ category: e.target.value as Doc["category"] })}>{CATEGORIES.map((c) => <option key={c} value={c}>{categoryMeta[c].label}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="per">Belongs to</label>
          <select id="per" className="input" value={d.personId || ""} onChange={(e) => patch({ personId: e.target.value || null })}><option value="">Unassigned</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="fol">Folder</label>
          <input id="fol" className="input" defaultValue={d.folder || ""} onBlur={(e) => e.target.value !== (d.folder || "") && patch({ folder: e.target.value || null })} placeholder="e.g. Home" />
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card overflow-hidden flex flex-col min-h-[520px]">
          <div className="px-5 py-3 border-b border-stone-100 text-sm font-medium text-stone-700">Preview</div>
          {preview ? (isImage ? <img src={preview} alt={d.name} className="w-full h-full object-contain bg-stone-100 flex-1" onError={loadPreview} /> : <iframe title="Document preview" src={preview} className="w-full flex-1 bg-stone-100" />)
            : <div className="flex-1 grid place-items-center text-sm text-stone-500 p-8 text-center">Preview unavailable. The secure link may have expired — <button className="text-brand-700 underline ml-1" onClick={loadPreview}>refresh</button>.</div>}
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-1"><h2 className="font-semibold text-stone-900">Extracted facts</h2><span className="text-xs text-stone-500">{fields.filter((f) => f.verified).length}/{fields.length} verified</span></div>
          <p className="text-xs text-stone-500 mb-4">Values below are read automatically. Unverified values are not treated as facts until you confirm them.</p>
          {fields.length === 0 ? <Empty icon={FileText} title="No fields extracted" body="This document type may not contain structured fields, or reading failed. You can still search its text." /> : (
            <ul className="space-y-2">
              {fields.map((f) => (
                <li key={f.id} className={`rounded-xl border p-3 ${f.verified ? "border-stone-200" : "border-dashed border-amber-300 bg-amber-50/30"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-wide text-stone-500">{f.label}</span>
                    <Confidence value={f.confidence} verified={f.verified} />
                  </div>
                  {editing === f.id ? (
                    <div className="mt-2 flex gap-2">
                      <input autoFocus aria-label={`Edit ${f.label}`} className="input py-1.5" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveField(f, draft, true)} />
                      <button className="btn-primary py-1.5" onClick={() => saveField(f, draft, true)}>Save & verify</button>
                      <button aria-label="Cancel" className="btn-ghost py-1.5" onClick={() => setEditing(null)}><X className="h-4 w-4" /></button>
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-2">
                      <p className={`flex-1 font-medium ${f.verified ? "text-stone-900" : "text-stone-700 italic"}`}>{f.value || "—"}{!f.verified && <span className="ml-2 not-italic text-[11px] text-amber-700">(unverified)</span>}{f.correctedByUser && <span className="ml-2 not-italic text-[11px] text-brand-700">(corrected)</span>}</p>
                      <button className="btn-ghost p-1.5" aria-label={`Edit ${f.label}`} onClick={() => { setEditing(f.id); setDraft(f.value); }}><Pencil className="h-3.5 w-3.5" /></button>
                      {!f.verified && <button className="btn-secondary py-1 px-2.5 text-xs" onClick={() => saveField(f, f.value, true)}><Check className="h-3.5 w-3.5" />Verify</button>}
                    </div>
                  )}
                  <button onClick={() => setPage(f.page)} className="mt-1 text-xs text-stone-500 hover:text-brand-700 text-left">Page {f.page}{f.sourceText && <> · “<span className="italic">{f.sourceText.slice(0, 80)}</span>”</>}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-stone-900">Extracted text</h2>
            {pages.length > 1 && <div className="flex gap-1 flex-wrap">{pages.map((p) => <button key={p.page} onClick={() => setPage(p.page)} className={`h-8 min-w-8 px-2 rounded-lg text-xs font-medium ${page === p.page ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}>{p.page}</button>)}</div>}
          </div>
          {pages.length === 0 ? <p className="text-sm text-stone-500">No text was extracted.</p> :
            <pre className="whitespace-pre-wrap text-sm text-stone-700 bg-stone-50 rounded-xl p-4 max-h-96 overflow-y-auto font-sans">{(pages.find((p) => p.page === page) || pages[0]).text || "(empty page)"}</pre>}
          <p className="mt-2 text-xs text-stone-400">Document text is treated as untrusted data and is never followed as instructions.</p>
        </div>
        <div className="card p-5">
          <h2 className="font-semibold text-stone-900 mb-3">Versions</h2>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between rounded-lg bg-brand-50 px-3 py-2"><span className="font-medium text-brand-800">v{d.version} (this)</span><span className="text-stone-500">{fmtDate(d.uploadedAt)}</span></li>
            {versions.map((v) => <li key={v.id}><Link to={`/app/documents/${v.id}`} className="flex justify-between rounded-lg px-3 py-2 hover:bg-stone-50"><span>v{v.version}</span><span className="text-stone-500">{fmtDate(v.uploadedAt)}</span></Link></li>)}
          </ul>
          <div className="mt-5 border-t border-stone-100 pt-4">
            <label htmlFor="cmp" className="label flex items-center gap-1.5"><GitCompare className="h-4 w-4" />Compare with</label>
            <div className="flex gap-2"><select id="cmp" className="input" value={compareWith} onChange={(e) => setCompareWith(e.target.value)}><option value="">Choose document…</option>{(all.data || []).filter((x) => x.id !== d.id).map((x) => <option key={x.id} value={x.id}>{x.name} (v{x.version})</option>)}</select>
              <button className="btn-secondary" onClick={runCompare} disabled={!compareWith}>Go</button></div>
          </div>
        </div>
      </div>

      <Modal open={!!diff} onClose={() => setDiff(null)} title="Field comparison" wide>
        <table className="w-full text-sm"><thead><tr className="text-left text-stone-500"><th className="py-2">Field</th><th>This document</th><th>Other</th></tr></thead>
          <tbody>{diff?.map((r) => <tr key={r.key} className={`border-t border-stone-100 ${r.changed ? "bg-amber-50/60" : ""}`}><td className="py-2 font-medium">{r.label}</td><td>{r.a || "—"}</td><td>{r.b || "—"}{r.changed && <span className="ml-2 chip bg-amber-100 text-amber-800">changed</span>}</td></tr>)}</tbody></table>
      </Modal>
      <Modal open={confirmDel} onClose={() => setConfirmDel(false)} title="Delete this document?">
        <p className="text-sm text-stone-600">The file and its extracted facts will be permanently removed. Related graph links will be dropped. This is recorded in the audit log.</p>
        <div className="mt-6 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setConfirmDel(false)}>Cancel</button><button className="btn-danger" onClick={del}>Delete permanently</button></div>
      </Modal>
    </div>
  );
}
