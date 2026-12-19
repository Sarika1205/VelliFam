import { useState, type FormEvent } from "react";
import { Mail, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { api, type Member, type Person, type Role } from "../api";
import { Empty, Modal, PageHeader, SkeletonList, fmtDate, useLoad, useToast } from "../ui";
import { canAdmin, useSession } from "../session";

const ROLES: Role[] = ["OWNER", "ADMIN", "MEMBER", "VIEWER"];
const roleHelp: Record<string, string> = { OWNER: "Full control, deletion, emergency grants", ADMIN: "Manage members and all documents", MEMBER: "Upload and edit documents", VIEWER: "Read-only access" };

export default function Family() {
  const toast = useToast();
  const { workspace } = useSession();
  const admin = canAdmin(workspace);
  const people = useLoad<Person[]>(api.people);
  const members = useLoad<Member[]>(api.members);
  const [addOpen, setAddOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [p, setP] = useState({ name: "", relation: "", dateOfBirth: "" });
  const [inv, setInv] = useState({ email: "", role: "MEMBER" as Role });

  const addPerson = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.addPerson({ name: p.name, relation: p.relation, dateOfBirth: p.dateOfBirth || null }); toast("success", `${p.name} added`); setAddOpen(false); setP({ name: "", relation: "", dateOfBirth: "" }); people.reload(); }
    catch (err) { toast("error", (err as Error).message); }
  };
  const invite = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.addMember(inv); toast("success", `${inv.email} now has access`); setInviteOpen(false); setInv({ email: "", role: "MEMBER" }); members.reload(); }
    catch (err) { toast("error", (err as Error).message); }
  };
  const removePerson = async (x: Person) => {
    if (!confirm(`Remove ${x.name}? Their documents stay in the vault but become unassigned.`)) return;
    try { await api.deletePerson(x.id); toast("success", "Person removed"); people.reload(); } catch (err) { toast("error", (err as Error).message); }
  };
  const changeRole = async (m: Member, role: Role) => {
    try { await api.updateMember(m.userId, role); toast("success", `${m.name} is now ${role.toLowerCase()}`); members.reload(); } catch (err) { toast("error", (err as Error).message); }
  };

  return (
    <div>
      <PageHeader title="Family" subtitle="People your documents are about, and the members who can access this workspace."
        actions={<><button className="btn-secondary" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" />Add person</button>{admin && <button className="btn-primary" onClick={() => setInviteOpen(true)}><UserPlus className="h-4 w-4" />Invite member</button>}</>} />

      <h2 className="font-semibold text-stone-900 mb-3">People</h2>
      {people.loading ? <SkeletonList n={3} /> : (people.data || []).length === 0 ? (
        <div className="card"><Empty icon={Users} title="No people yet" body="Add family members so documents can be linked to the right person." action={<button className="btn-primary" onClick={() => setAddOpen(true)}>Add a person</button>} /></div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {people.data!.map((x) => (
            <div key={x.id} className="card p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-gradient-to-br from-brand-100 to-indigo-100 grid place-items-center text-lg font-semibold text-brand-800">{x.name[0]?.toUpperCase()}</div>
              <div className="flex-1 min-w-0"><p className="font-medium text-stone-900 truncate">{x.name}</p><p className="text-sm text-stone-500">{x.relation || "Family"}{x.dateOfBirth && ` · born ${fmtDate(x.dateOfBirth)}`}</p></div>
              {x.relation !== "Self" && <button aria-label={`Remove ${x.name}`} className="btn-ghost p-2 text-stone-400 hover:text-rose-600" onClick={() => removePerson(x)}><Trash2 className="h-4 w-4" /></button>}
            </div>
          ))}
        </div>
      )}

      <h2 className="font-semibold text-stone-900 mt-10 mb-3">Members & roles</h2>
      <div className="card overflow-hidden">
        {members.loading ? <div className="p-4"><SkeletonList n={2} /></div> : (
          <ul className="divide-y divide-stone-100">
            {(members.data || []).map((m) => (
              <li key={m.userId} className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
                <div className="h-10 w-10 rounded-full bg-stone-100 grid place-items-center font-semibold text-stone-600">{m.name[0]?.toUpperCase()}</div>
                <div className="flex-1 min-w-0"><p className="font-medium text-stone-900">{m.name}</p><p className="text-sm text-stone-500 flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{m.email}</p></div>
                {!m.consentGiven && <span className="chip bg-amber-50 text-amber-700">Consent pending</span>}
                {admin && m.role !== "OWNER" ? (
                  <select aria-label={`Role for ${m.name}`} className="input w-auto py-2" value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)}>{ROLES.filter((r) => r !== "OWNER" || workspace?.role === "OWNER").map((r) => <option key={r} value={r}>{r.toLowerCase()}</option>)}</select>
                ) : <span className="chip bg-brand-50 text-brand-800 ring-1 ring-brand-200">{m.role.toLowerCase()}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-4 grid sm:grid-cols-4 gap-3">{ROLES.map((r) => <div key={r} className="rounded-xl bg-white/60 border border-stone-200 p-3"><p className="text-xs font-semibold text-stone-700">{r.toLowerCase()}</p><p className="text-xs text-stone-500 mt-0.5">{roleHelp[r]}</p></div>)}</div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add a family member">
        <form onSubmit={addPerson} className="space-y-4">
          <div><label className="label" htmlFor="pn">Name</label><input id="pn" className="input" required value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></div>
          <div><label className="label" htmlFor="pr">Relation</label><input id="pr" className="input" list="rels" placeholder="Spouse, Son, Mother…" value={p.relation} onChange={(e) => setP({ ...p, relation: e.target.value })} />
            <datalist id="rels">{["Spouse", "Son", "Daughter", "Father", "Mother", "Brother", "Sister", "Grandparent"].map((r) => <option key={r} value={r} />)}</datalist></div>
          <div><label className="label" htmlFor="pd">Date of birth <span className="text-stone-400 font-normal">(optional)</span></label><input id="pd" type="date" className="input" value={p.dateOfBirth} onChange={(e) => setP({ ...p, dateOfBirth: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button><button className="btn-primary">Add person</button></div>
        </form>
      </Modal>
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a member">
        <form onSubmit={invite} className="space-y-4">
          <p className="text-sm text-stone-500">The person must already have a VelliFam account. They'll see this workspace in their switcher.</p>
          <div><label className="label" htmlFor="ie">Email</label><input id="ie" type="email" className="input" required value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} /></div>
          <div><label className="label" htmlFor="ir">Role</label><select id="ir" className="input" value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value as Role })}>{ROLES.filter((r) => r !== "OWNER").map((r) => <option key={r} value={r}>{r.toLowerCase()} — {roleHelp[r]}</option>)}</select></div>
          <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-secondary" onClick={() => setInviteOpen(false)}>Cancel</button><button className="btn-primary">Send invite</button></div>
        </form>
      </Modal>
    </div>
  );
}
