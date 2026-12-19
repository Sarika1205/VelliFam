import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Plus, Save, ShieldAlert, Trash2, X } from "lucide-react";
import { api, type Emergency as E, type Grant, type Member } from "../api";
import { Empty, PageHeader, Skeleton, fmtDate, useLoad, useToast } from "../ui";
import { canAdmin, useSession } from "../session";

const blank: E = { contacts: [], instructions: "", documentLocations: [], representatives: [], insuranceSummary: "" };
const SECRET = /password|passcode|\bpin\b|cvv|otp/i;

export default function Emergency() {
  const toast = useToast();
  const { workspace } = useSession();
  const admin = canAdmin(workspace);
  const owner = workspace?.role === "OWNER";
  const data = useLoad<E>(api.emergency);
  const grants = useLoad<Grant[]>(() => (owner ? api.grants() : Promise.resolve([])), [owner]);
  const members = useLoad<Member[]>(() => (owner ? api.members() : Promise.resolve([])), [owner]);
  const [e, setE] = useState<E>(blank);
  const [g, setG] = useState({ userId: "", reason: "", expiresAt: "" });
  useEffect(() => { if (data.data) setE({ ...blank, ...data.data }); }, [data.data]);

  const save = async () => {
    if (SECRET.test(JSON.stringify(e))) return toast("error", "This looks like it contains a password, PIN, CVV or OTP. Remove it — secrets must never be stored here.");
    try { await api.saveEmergency(e); toast("success", "Emergency information saved"); } catch (err) { toast("error", (err as Error).message); }
  };
  const addGrant = async (ev: FormEvent) => {
    ev.preventDefault();
    try { await api.addGrant({ ...g, expiresAt: new Date(g.expiresAt).toISOString() }); toast("success", "Emergency access granted"); setG({ userId: "", reason: "", expiresAt: "" }); grants.reload(); } catch (err) { toast("error", (err as Error).message); }
  };
  const revoke = async (id: string) => { try { await api.deleteGrant(id); toast("success", "Access revoked"); grants.reload(); } catch (err) { toast("error", (err as Error).message); } };

  type ListKey = "contacts" | "documentLocations" | "representatives";
  const upd = <K extends ListKey>(k: K, i: number, field: string, v: string) => setE({ ...e, [k]: (e[k] as Record<string, string>[]).map((x, j) => (j === i ? { ...x, [field]: v } : x)) });
  const add = (k: ListKey, row: Record<string, string>) => setE({ ...e, [k]: [...(e[k] as Record<string, string>[]), row] });
  const del = (k: ListKey, i: number) => setE({ ...e, [k]: (e[k] as unknown[]).filter((_, j) => j !== i) });

  const rows = (k: ListKey, cols: [string, string][], row: Record<string, string>) => (
    <div className="space-y-2">
      {(e[k] as Record<string, string>[]).map((x, i) => (
        <div key={i} className="flex gap-2">
          {cols.map(([f, label]) => <input key={f} aria-label={label} placeholder={label} className="input" value={x[f] || ""} disabled={!admin} onChange={(ev) => upd(k, i, f, ev.target.value)} />)}
          {admin && <button aria-label="Remove row" className="btn-ghost p-2" onClick={() => del(k, i)}><X className="h-4 w-4" /></button>}
        </div>
      ))}
      {(e[k] as unknown[]).length === 0 && <p className="text-sm text-stone-400">None added yet.</p>}
      {admin && <button className="btn-ghost text-brand-700 px-2" onClick={() => add(k, row)}><Plus className="h-4 w-4" />Add</button>}
    </div>
  );

  if (data.loading) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-64" /></div>;

  return (
    <div>
      <PageHeader title="Emergency workspace" subtitle="What your family would need to know if something happened to you — who to call, where things are, and who can act."
        actions={admin && <button className="btn-primary" onClick={save}><Save className="h-4 w-4" />Save</button>} />
      <div className="card p-4 mb-6 flex gap-3 items-start border-rose-200 bg-rose-50/50">
        <KeyRound className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
        <p className="text-sm text-stone-700"><strong>Never store passwords, PINs, CVVs, OTPs or private keys here.</strong> Describe where they can be found (e.g. "with our lawyer") instead. Entries that look like secrets are rejected.</p>
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="card p-5"><h2 className="font-semibold text-stone-900 mb-3">Emergency contacts</h2>{rows("contacts", [["name", "Name"], ["relation", "Relation"], ["phone", "Phone"]], { name: "", relation: "", phone: "" })}</section>
        <section className="card p-5"><h2 className="font-semibold text-stone-900 mb-3">Where documents are kept</h2>{rows("documentLocations", [["label", "Document"], ["location", "Location"]], { label: "", location: "" })}</section>
        <section className="card p-5"><h2 className="font-semibold text-stone-900 mb-3">Representatives</h2><p className="text-xs text-stone-500 -mt-2 mb-3">Lawyer, executor, CA, trusted relative.</p>{rows("representatives", [["name", "Name"], ["relation", "Role"], ["contact", "Contact"]], { name: "", relation: "", contact: "" })}</section>
        <section className="card p-5"><h2 className="font-semibold text-stone-900 mb-3">Insurance summary</h2><textarea aria-label="Insurance summary" className="input" rows={5} disabled={!admin} value={e.insuranceSummary} onChange={(ev) => setE({ ...e, insuranceSummary: ev.target.value })} placeholder="Policies, insurers, who to contact for claims…" /></section>
        <section className="card p-5 lg:col-span-2"><h2 className="font-semibold text-stone-900 mb-3">Instructions</h2><textarea aria-label="Instructions" className="input" rows={6} disabled={!admin} value={e.instructions} onChange={(ev) => setE({ ...e, instructions: ev.target.value })} placeholder="Step-by-step guidance for your family…" /></section>
      </div>

      {owner && (
        <section className="mt-8">
          <h2 className="font-semibold text-stone-900 mb-1 flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-brand-600" />Emergency access grants</h2>
          <p className="text-sm text-stone-500 mb-3">Temporarily let a trusted person view only this emergency workspace. Grants expire automatically and are audited.</p>
          <div className="card p-5">
            <form onSubmit={addGrant} className="grid sm:grid-cols-4 gap-3 items-end">
              <div><label className="label" htmlFor="gu">Person</label><select id="gu" className="input" required value={g.userId} onChange={(ev) => setG({ ...g, userId: ev.target.value })}><option value="">Choose…</option>{members.data?.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</select></div>
              <div><label className="label" htmlFor="gr">Reason</label><input id="gr" className="input" required value={g.reason} onChange={(ev) => setG({ ...g, reason: ev.target.value })} /></div>
              <div><label className="label" htmlFor="ge">Expires</label><input id="ge" type="datetime-local" className="input" required value={g.expiresAt} onChange={(ev) => setG({ ...g, expiresAt: ev.target.value })} /></div>
              <button className="btn-primary">Grant access</button>
            </form>
            <div className="mt-5 border-t border-stone-100 pt-4">
              {(grants.data || []).length === 0 ? <Empty icon={ShieldAlert} title="No active grants" /> : (
                <ul className="divide-y divide-stone-100">{grants.data!.map((x) => (
                  <li key={x.id} className="py-3 flex items-center gap-3">
                    <div className="flex-1"><p className="text-sm font-medium">{x.userName || members.data?.find((m) => m.userId === x.userId)?.name || x.userId}</p><p className="text-xs text-stone-500">{x.reason} · until {fmtDate(x.expiresAt)}</p></div>
                    <button className="btn-ghost text-rose-600" onClick={() => revoke(x.id)}><Trash2 className="h-4 w-4" />Revoke</button>
                  </li>
                ))}</ul>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
