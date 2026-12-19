import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Check, Download, Plus } from "lucide-react";
import { api } from "../api";
import { Modal, PageHeader, useToast } from "../ui";
import { useSession } from "../session";

export default function SettingsPage() {
  const toast = useToast();
  const nav = useNavigate();
  const { workspaces, workspace, switchWorkspace, refreshWorkspaces } = useSession();
  const [name, setName] = useState("");
  const [type, setType] = useState<"FAMILY" | "INDIVIDUAL">("FAMILY");
  const [delOpen, setDelOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    try { const w = await api.createWorkspace({ name, type }); await refreshWorkspaces(); switchWorkspace(w.id); setName(""); toast("success", `Switched to ${w.name}`); nav("/app"); }
    catch (err) { toast("error", (err as Error).message); }
  };
  const exportData = async () => {
    if (!workspace) return;
    try {
      const data = await api.exportWorkspace(workspace.id);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `vellifam-export.json`; a.click(); URL.revokeObjectURL(url);
      toast("success", "Export downloaded");
    } catch (err) { toast("error", (err as Error).message); }
  };
  const del = async () => {
    if (!workspace) return;
    setBusy(true);
    try { await api.deleteWorkspace(workspace.id); toast("success", "Workspace permanently deleted"); setDelOpen(false); setConfirmText(""); localStorage.removeItem("vf_workspace"); await refreshWorkspaces(); nav("/app"); }
    catch (err) { toast("error", (err as Error).message); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Workspaces, your data, and privacy." />
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="card p-6">
          <h2 className="font-semibold text-stone-900">Your workspaces</h2>
          <ul className="mt-4 space-y-2">
            {workspaces.map((w) => (
              <li key={w.id}><button onClick={() => { switchWorkspace(w.id); toast("info", `Switched to ${w.name}`); }} className={`w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left ${w.id === workspace?.id ? "border-brand-500 bg-brand-50/50" : "border-stone-200 hover:bg-stone-50"}`}>
                <div className="flex-1"><p className="font-medium text-stone-900">{w.name}</p><p className="text-xs text-stone-500">{w.type.toLowerCase()} · {w.role.toLowerCase()}</p></div>
                {w.id === workspace?.id && <Check className="h-4 w-4 text-brand-700" />}
              </button></li>
            ))}
          </ul>
          <form onSubmit={create} className="mt-6 border-t border-stone-100 pt-5 space-y-3">
            <h3 className="text-sm font-medium text-stone-800">Create a workspace</h3>
            <input aria-label="Workspace name" className="input" required placeholder="e.g. Parents' documents" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="flex gap-2">{(["FAMILY", "INDIVIDUAL"] as const).map((t) => <button type="button" key={t} onClick={() => setType(t)} className={`flex-1 rounded-xl border py-2 text-sm ${type === t ? "border-brand-500 bg-brand-50 text-brand-800 font-medium" : "border-stone-200 text-stone-600"}`}>{t === "FAMILY" ? "Family" : "Individual"}</button>)}</div>
            <button className="btn-primary w-full"><Plus className="h-4 w-4" />Create workspace</button>
          </form>
        </section>
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="font-semibold text-stone-900">Export your data</h2>
            <p className="text-sm text-stone-500 mt-1">Download all metadata for <strong>{workspace?.name}</strong> as JSON. Original files are not included.</p>
            <button className="btn-secondary mt-4" onClick={exportData}><Download className="h-4 w-4" />Export JSON</button>
          </section>
          {workspace?.role === "OWNER" && (
            <section className="card p-6 border-rose-200">
              <h2 className="font-semibold text-rose-700 flex items-center gap-2"><AlertTriangle className="h-4 w-4" />Danger zone</h2>
              <p className="text-sm text-stone-600 mt-1">Permanently delete <strong>{workspace.name}</strong> and everything in it. This cannot be undone.</p>
              <button className="btn-danger mt-4" onClick={() => setDelOpen(true)}>Delete workspace</button>
            </section>
          )}
        </div>
      </div>
      <Modal open={delOpen} onClose={() => setDelOpen(false)} title="Delete workspace permanently">
        <p className="text-sm text-stone-600">Type <strong className="font-mono">{workspace?.name}</strong> to confirm.</p>
        <input aria-label="Type workspace name to confirm" className="input mt-3" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
        <div className="mt-5 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setDelOpen(false)}>Cancel</button><button className="btn-danger" disabled={confirmText !== workspace?.name || busy} onClick={del}>{busy ? "Deleting…" : "Delete forever"}</button></div>
      </Modal>
    </div>
  );
}
