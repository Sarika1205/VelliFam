import { useState } from "react";
import { History, Lock } from "lucide-react";
import { api, type AuditEntry } from "../api";
import { Empty, PageHeader, SkeletonList, useLoad } from "../ui";
import { canAdmin, useSession } from "../session";

export default function Audit() {
  const { workspace } = useSession();
  const admin = canAdmin(workspace);
  const log = useLoad<AuditEntry[]>(() => (admin ? api.audit() : Promise.resolve([])), [admin]);
  const [f, setF] = useState("");
  if (!admin) return <div className="card"><Empty icon={Lock} title="Owners and admins only" body="Ask the workspace owner if you need to review activity." /></div>;
  const rows = (log.data || []).filter((r) => !f || `${r.userName} ${r.action} ${r.targetType} ${r.detail}`.toLowerCase().includes(f.toLowerCase()));

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Every upload, view, edit, verification, permission change and deletion in this workspace." />
      <input aria-label="Filter audit log" className="input mb-4 max-w-sm" placeholder="Filter by person, action or detail…" value={f} onChange={(e) => setF(e.target.value)} />
      <div className="card overflow-x-auto">
        {log.loading ? <div className="p-4"><SkeletonList n={6} /></div> : rows.length === 0 ? <Empty icon={History} title="No activity recorded" /> : (
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase tracking-wider text-stone-500"><tr><th className="px-5 py-3 font-semibold">When</th><th className="px-3 py-3 font-semibold">Who</th><th className="px-3 py-3 font-semibold">Action</th><th className="px-3 py-3 font-semibold">Target</th><th className="px-3 py-3 font-semibold">Detail</th><th className="px-5 py-3 font-semibold">IP</th></tr></thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50/60">
                  <td className="px-5 py-3 whitespace-nowrap text-stone-500">{new Date(r.at).toLocaleString()}</td>
                  <td className="px-3 py-3 font-medium text-stone-800 whitespace-nowrap">{r.userName}</td>
                  <td className="px-3 py-3"><span className="chip bg-brand-50 text-brand-800 font-mono text-[11px]">{r.action}</span></td>
                  <td className="px-3 py-3 text-stone-600 whitespace-nowrap">{r.targetType}{r.targetId && <span className="text-stone-400"> · {String(r.targetId).slice(0, 8)}</span>}</td>
                  <td className="px-3 py-3 text-stone-600 max-w-xs truncate" title={r.detail}>{r.detail}</td>
                  <td className="px-5 py-3 text-stone-400 font-mono text-xs">{r.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
