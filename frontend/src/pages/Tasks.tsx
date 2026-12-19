import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { BellRing, CalendarPlus, CheckCircle2, Circle, Copy, ListTodo, Plus } from "lucide-react";
import { api, type Member, type Reminder, type Task } from "../api";
import { Empty, Modal, PageHeader, SkeletonList, fmtDate, levelStyle, priorityStyle, useLoad, useToast } from "../ui";

export default function Tasks() {
  const toast = useToast();
  const reminders = useLoad<Reminder[]>(api.reminders);
  const tasks = useLoad<Task[]>(api.tasks);
  const members = useLoad<Member[]>(api.members);
  const [show, setShow] = useState<"OPEN" | "DONE">("OPEN");
  const [cal, setCal] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [nt, setNt] = useState({ title: "", description: "", dueDate: "", priority: "MEDIUM" as Task["priority"], assigneeUserId: "" });

  const toggle = async (t: Task) => {
    const status = t.status === "OPEN" ? "DONE" : "OPEN";
    tasks.setData((tasks.data || []).map((x) => (x.id === t.id ? { ...x, status } : x)));
    try { await api.patchTask(t.id, { status }); if (status === "DONE") toast("success", "Task completed"); } catch (e) { toast("error", (e as Error).message); tasks.reload(); }
  };
  const assign = async (t: Task, uid: string) => { try { await api.patchTask(t.id, { assigneeUserId: uid || null }); tasks.reload(); } catch (e) { toast("error", (e as Error).message); } };
  const subscribe = async () => { try { setCal((await api.calendarLink()).url); } catch (e) { toast("error", (e as Error).message); } };
  const create = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.createTask({ ...nt, dueDate: nt.dueDate || null, assigneeUserId: nt.assigneeUserId || null, status: "OPEN" }); toast("success", "Task added"); setNewOpen(false); setNt({ title: "", description: "", dueDate: "", priority: "MEDIUM", assigneeUserId: "" }); tasks.reload(); }
    catch (err) { toast("error", (err as Error).message); }
  };
  const list = (tasks.data || []).filter((t) => t.status === show);

  return (
    <div>
      <PageHeader title="Tasks & reminders" subtitle="Expiries escalate automatically: info → warning at 90 days → urgent at 30 → overdue."
        actions={<><button className="btn-secondary" onClick={subscribe}><CalendarPlus className="h-4 w-4" />Subscribe to calendar</button><button className="btn-primary" onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" />New task</button></>} />

      <div className="grid lg:grid-cols-5 gap-6">
        <section className="lg:col-span-2">
          <h2 className="font-semibold text-stone-900 mb-3 flex items-center gap-2"><BellRing className="h-4 w-4 text-brand-600" />Reminders</h2>
          <div className="card">
            {reminders.loading ? <div className="p-4"><SkeletonList n={3} /></div> : (reminders.data || []).length === 0 ? <Empty icon={BellRing} title="No reminders" body="Upload documents with expiry dates and they'll show up here." /> : (
              <ul className="divide-y divide-stone-100">
                {[...reminders.data!].sort((a, b) => a.daysLeft - b.daysLeft).map((r, i) => (
                  <li key={i} className="px-5 py-3.5 flex items-center gap-3">
                    <span className={`chip ring-1 ${levelStyle[r.level]}`}>{r.level.toLowerCase()}</span>
                    <div className="flex-1 min-w-0"><Link to={`/app/documents/${r.documentId}`} className="text-sm font-medium text-stone-800 hover:text-brand-700 truncate block">{r.documentName}</Link><p className="text-xs text-stone-500">{r.kind === "EXPIRY" ? "Expires" : "Due"} {fmtDate(r.dueDate)}</p></div>
                    <span className={`text-sm font-semibold ${r.daysLeft < 0 ? "text-rose-600" : r.daysLeft <= 30 ? "text-orange-600" : "text-stone-600"}`}>{r.daysLeft < 0 ? `${-r.daysLeft}d ago` : `${r.daysLeft}d`}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        <section className="lg:col-span-3">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-stone-900 flex items-center gap-2"><ListTodo className="h-4 w-4 text-brand-600" />Tasks</h2>
            <div className="flex rounded-xl bg-stone-100 p-1">{(["OPEN", "DONE"] as const).map((s) => <button key={s} onClick={() => setShow(s)} className={`px-3 py-1 rounded-lg text-xs font-medium ${show === s ? "bg-white shadow-soft text-stone-900" : "text-stone-500"}`}>{s === "OPEN" ? "Open" : "Completed"}</button>)}</div>
          </div>
          <div className="card">
            {tasks.loading ? <div className="p-4"><SkeletonList n={4} /></div> : list.length === 0 ? <Empty icon={CheckCircle2} title={show === "OPEN" ? "No open tasks" : "Nothing completed yet"} body="Life events and reminders create tasks for you automatically." /> : (
              <ul className="divide-y divide-stone-100">
                {list.map((t) => (
                  <li key={t.id} className="px-5 py-4 flex items-start gap-3">
                    <button aria-label={t.status === "OPEN" ? `Complete ${t.title}` : `Reopen ${t.title}`} onClick={() => toggle(t)} className="mt-0.5 text-stone-400 hover:text-brand-600">
                      {t.status === "DONE" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${t.status === "DONE" ? "line-through text-stone-400" : "text-stone-900"}`}>{t.title}</p>
                      {t.description && <p className="text-xs text-stone-500 mt-0.5">{t.description}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className={`chip ring-1 ${priorityStyle[t.priority]}`}>{t.priority.toLowerCase()}</span>
                        {t.dueDate && <span className="text-xs text-stone-500">Due {fmtDate(t.dueDate)}</span>}
                        {t.documentId && <Link to={`/app/documents/${t.documentId}`} className="text-xs text-brand-700 hover:underline">Related document</Link>}
                      </div>
                    </div>
                    <select aria-label="Assignee" className="input w-36 py-1.5 text-xs" value={t.assigneeUserId || ""} onChange={(e) => assign(t, e.target.value)}>
                      <option value="">Unassigned</option>{members.data?.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <Modal open={!!cal} onClose={() => setCal(null)} title="Subscribe to your family calendar">
        <p className="text-sm text-stone-600">Add this private URL to Google Calendar, Apple Calendar or Outlook (“Subscribe from URL”). It includes expiries and task due dates. Anyone with the link can see these dates — keep it private.</p>
        <div className="mt-4 flex gap-2"><input readOnly aria-label="Calendar URL" className="input font-mono text-xs" value={cal || ""} onFocus={(e) => e.target.select()} />
          <button className="btn-primary" onClick={() => { navigator.clipboard.writeText(cal || ""); toast("success", "Calendar link copied"); }}><Copy className="h-4 w-4" />Copy</button></div>
      </Modal>
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New task">
        <form onSubmit={create} className="space-y-4">
          <div><label className="label" htmlFor="tt">Title</label><input id="tt" className="input" required value={nt.title} onChange={(e) => setNt({ ...nt, title: e.target.value })} /></div>
          <div><label className="label" htmlFor="td">Description</label><textarea id="td" className="input" rows={2} value={nt.description} onChange={(e) => setNt({ ...nt, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="tdd">Due date</label><input id="tdd" type="date" className="input" value={nt.dueDate} onChange={(e) => setNt({ ...nt, dueDate: e.target.value })} /></div>
            <div><label className="label" htmlFor="tp">Priority</label><select id="tp" className="input" value={nt.priority} onChange={(e) => setNt({ ...nt, priority: e.target.value as Task["priority"] })}><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option></select></div>
          </div>
          <div><label className="label" htmlFor="ta">Assignee</label><select id="ta" className="input" value={nt.assigneeUserId} onChange={(e) => setNt({ ...nt, assigneeUserId: e.target.value })}><option value="">Unassigned</option>{members.data?.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}</select></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setNewOpen(false)}>Cancel</button><button className="btn-primary">Add task</button></div>
        </form>
      </Modal>
    </div>
  );
}
