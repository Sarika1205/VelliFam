import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import ReactFlow, { Background, Controls, MiniMap, type Edge, type Node } from "reactflow";
import "reactflow/dist/style.css";
import { Link2, Network, Plus, Trash2, X, Zap } from "lucide-react";
import { api, type GNode, type NodeType, type Person } from "../api";
import { Empty, Modal, PageHeader, Skeleton, useLoad, useToast } from "../ui";

const typeStyle: Record<NodeType, { color: string; label: string }> = {
  PERSON: { color: "#4f46e5", label: "Person" },
  DOCUMENT: { color: "#78716c", label: "Document" },
  PROPERTY: { color: "#d97706", label: "Property" },
  BANK_ACCOUNT: { color: "#059669", label: "Bank account" },
  POLICY: { color: "#0284c7", label: "Policy" },
  LOAN: { color: "#e11d48", label: "Loan" },
  VEHICLE: { color: "#0891b2", label: "Vehicle" },
  EVENT: { color: "#9333ea", label: "Event" },
};
const ENTITY_TYPES: NodeType[] = ["PROPERTY", "POLICY", "LOAN", "VEHICLE", "BANK_ACCOUNT"];

function layout(nodes: GNode[]): Node[] {
  // Concentric layout: people centre, entities middle ring, documents outer ring.
  const rings: GNode[][] = [nodes.filter((n) => n.type === "PERSON"), nodes.filter((n) => n.type !== "PERSON" && n.type !== "DOCUMENT"), nodes.filter((n) => n.type === "DOCUMENT")];
  const out: Node[] = [];
  rings.forEach((ring, ri) => {
    const radius = ri === 0 ? (ring.length > 1 ? 120 : 0) : ri * 260 + Math.max(0, ring.length - 12) * 10;
    ring.forEach((n, i) => {
      const a = (2 * Math.PI * i) / Math.max(1, ring.length) - Math.PI / 2;
      const s = typeStyle[n.type] || typeStyle.DOCUMENT;
      out.push({
        id: n.id, position: { x: Math.cos(a) * radius, y: Math.sin(a) * radius }, data: { label: n.label, raw: n },
        style: { background: "#fff", border: `2px solid ${s.color}`, borderRadius: n.type === "PERSON" ? 999 : 14, padding: "8px 14px", fontSize: 12, fontWeight: 500, color: "#292524", width: "auto", maxWidth: 180, boxShadow: "0 2px 8px rgba(0,0,0,.06)" },
      });
    });
  });
  return out;
}

export default function Graph() {
  const toast = useToast();
  const g = useLoad(api.graph);
  const people = useLoad<Person[]>(api.people);
  const [sel, setSel] = useState<GNode | null>(null);
  const [impact, setImpact] = useState<{ id: string; label: string; type: string; reason: string }[] | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [ent, setEnt] = useState({ type: "PROPERTY" as NodeType, name: "", ownerPersonId: "", details: "" });
  const [rel, setRel] = useState({ targetId: "", label: "linked to" });
  const [hidden, setHidden] = useState<Set<NodeType>>(new Set());

  const nodes = useMemo(() => layout((g.data?.nodes || []).filter((n) => !hidden.has(n.type))), [g.data, hidden]);
  const ids = new Set(nodes.map((n) => n.id));
  const edges: Edge[] = (g.data?.edges || []).filter((e) => ids.has(e.source) && ids.has(e.target)).map((e) => ({
    id: e.id, source: e.source, target: e.target, label: e.label, labelStyle: { fontSize: 10, fill: "#78716c" },
    style: { stroke: sel && (e.source === sel.id || e.target === sel.id) ? "#1f615d" : "#d6d3d1", strokeWidth: sel && (e.source === sel.id || e.target === sel.id) ? 2 : 1 },
  }));

  const select = async (n: GNode) => {
    setSel(n); setImpact(null);
    try { setImpact((await api.impact(n.id)).affected); } catch { setImpact([]); }
  };
  const addEntity = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.addEntity({ type: ent.type, name: ent.name, ownerPersonId: ent.ownerPersonId || undefined, details: ent.details ? { notes: ent.details } : undefined });
      toast("success", `${typeStyle[ent.type].label} added`); setAddOpen(false); setEnt({ type: "PROPERTY", name: "", ownerPersonId: "", details: "" }); g.reload();
    } catch (err) { toast("error", (err as Error).message); }
  };
  const addRelation = async (e: FormEvent) => {
    e.preventDefault(); if (!sel) return;
    try { await api.addRelation({ sourceId: sel.id, targetId: rel.targetId, label: rel.label }); toast("success", "Relationship added"); setLinkOpen(false); g.reload(); select(sel); }
    catch (err) { toast("error", (err as Error).message); }
  };
  const removeEntity = async () => {
    if (!sel || !sel.id.startsWith("entity:")) return;
    try { await api.deleteEntity(sel.id.slice(7)); toast("success", "Removed"); setSel(null); g.reload(); } catch (err) { toast("error", (err as Error).message); }
  };
  const removeEdge = async (id: string) => { try { await api.deleteRelation(id); toast("success", "Link removed"); g.reload(); } catch (err) { toast("error", (err as Error).message); } };

  const selEdges = sel ? (g.data?.edges || []).filter((e) => e.source === sel.id || e.target === sel.id) : [];
  const nodeLabel = (id: string) => g.data?.nodes.find((n) => n.id === id)?.label || id;

  return (
    <div>
      <PageHeader title="Family knowledge graph" subtitle="How your people, properties, policies, loans and documents connect. Select anything to see what a change would affect."
        actions={<button className="btn-primary" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" />Add entity</button>} />
      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Legend and filters">
        {(Object.keys(typeStyle) as NodeType[]).map((t) => (
          <button key={t} onClick={() => setHidden((h) => { const n = new Set(h); n.has(t) ? n.delete(t) : n.add(t); return n; })}
            className={`chip ring-1 ring-stone-200 bg-white ${hidden.has(t) ? "opacity-40 line-through" : ""}`} aria-pressed={!hidden.has(t)}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: typeStyle[t].color }} />{typeStyle[t].label}
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-[1fr_340px] gap-6">
        <div className="card overflow-hidden h-[620px]">
          {g.loading ? <Skeleton className="h-full rounded-none" /> : nodes.length === 0 ? (
            <Empty icon={Network} title="Your graph is empty" body="Upload documents and add people — VelliFam links them automatically. Add properties, policies and loans to see the full picture." action={<button className="btn-primary" onClick={() => setAddOpen(true)}>Add a property or policy</button>} />
          ) : (
            <ReactFlow nodes={nodes} edges={edges} fitView minZoom={0.2} onNodeClick={(_, n) => select((n.data as { raw: GNode }).raw)} onPaneClick={() => setSel(null)} proOptions={{ hideAttribution: true }}>
              <Background color="#e7e5e4" gap={24} />
              <MiniMap pannable zoomable nodeColor={(n) => typeStyle[((n.data as { raw: GNode }).raw.type)]?.color || "#999"} />
              <Controls showInteractive={false} />
            </ReactFlow>
          )}
        </div>
        <aside className="card p-5 h-fit lg:sticky lg:top-6">
          {!sel ? <Empty icon={Zap} title="Select a node" body="Click any person, document or asset to inspect its connections and impact." /> : (
            <div>
              <div className="flex items-start justify-between gap-2">
                <div><span className="chip text-white" style={{ background: typeStyle[sel.type]?.color }}>{typeStyle[sel.type]?.label}</span><h3 className="mt-2 font-semibold text-stone-900">{sel.label}</h3></div>
                <button aria-label="Close panel" className="btn-ghost p-1.5" onClick={() => setSel(null)}><X className="h-4 w-4" /></button>
              </div>
              {Object.keys(sel.meta || {}).length > 0 && (
                <dl className="mt-4 text-sm space-y-1.5">{Object.entries(sel.meta).filter(([, v]) => v !== null && v !== "" && typeof v !== "object").map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-stone-500 capitalize">{k.replace(/([A-Z])/g, " $1")}</dt><dd className="text-stone-800 text-right truncate">{String(v)}</dd></div>)}</dl>
              )}
              {sel.id.startsWith("doc:") && <Link to={`/app/documents/${sel.id.slice(4)}`} className="btn-secondary w-full mt-4">Open document</Link>}
              <h4 className="mt-5 text-xs font-semibold uppercase tracking-wider text-stone-500">Connections ({selEdges.length})</h4>
              <ul className="mt-2 space-y-1">{selEdges.map((e) => <li key={e.id} className="flex items-center gap-2 text-sm"><span className="text-stone-500">{e.label}</span><span className="flex-1 truncate text-stone-800">{nodeLabel(e.source === sel.id ? e.target : e.source)}</span><button aria-label="Remove link" className="text-stone-300 hover:text-rose-600" onClick={() => removeEdge(e.id)}><X className="h-3.5 w-3.5" /></button></li>)}</ul>
              <h4 className="mt-5 text-xs font-semibold uppercase tracking-wider text-stone-500 flex items-center gap-1.5"><Zap className="h-3.5 w-3.5 text-amber-500" />If this changes…</h4>
              {impact === null ? <Skeleton className="h-16 mt-2" /> : impact.length === 0 ? <p className="text-sm text-stone-500 mt-2">No downstream items affected.</p> : (
                <ul className="mt-2 space-y-2">{impact.map((a) => <li key={a.id} className="rounded-xl bg-amber-50/60 border border-amber-100 p-2.5 text-sm"><p className="font-medium text-stone-800">{a.label}</p><p className="text-xs text-stone-600">{a.reason}</p></li>)}</ul>
              )}
              <div className="mt-5 flex gap-2">
                <button className="btn-secondary flex-1" onClick={() => setLinkOpen(true)}><Link2 className="h-4 w-4" />Link</button>
                {sel.id.startsWith("entity:") && <button className="btn-ghost text-rose-600" onClick={removeEntity} aria-label="Delete entity"><Trash2 className="h-4 w-4" /></button>}
              </div>
            </div>
          )}
        </aside>
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add an entity">
        <form onSubmit={addEntity} className="space-y-4">
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">{ENTITY_TYPES.map((t) => <button type="button" key={t} onClick={() => setEnt({ ...ent, type: t })} className={`rounded-xl border p-2.5 text-xs font-medium ${ent.type === t ? "border-brand-500 bg-brand-50 text-brand-800" : "border-stone-200 text-stone-600"}`}><span className="block h-2 w-2 rounded-full mx-auto mb-1.5" style={{ background: typeStyle[t].color }} />{typeStyle[t].label}</button>)}</div>
          <div><label className="label" htmlFor="en">Name</label><input id="en" className="input" required placeholder="e.g. Flat 302, Green Park" value={ent.name} onChange={(e) => setEnt({ ...ent, name: e.target.value })} /></div>
          <div><label className="label" htmlFor="eo">Owner</label><select id="eo" className="input" value={ent.ownerPersonId} onChange={(e) => setEnt({ ...ent, ownerPersonId: e.target.value })}><option value="">None</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div><label className="label" htmlFor="ed">Notes <span className="text-stone-400 font-normal">(no passwords or PINs)</span></label><textarea id="ed" className="input" rows={2} value={ent.details} onChange={(e) => setEnt({ ...ent, details: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button><button className="btn-primary">Add</button></div>
        </form>
      </Modal>
      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title={`Link “${sel?.label}” to…`}>
        <form onSubmit={addRelation} className="space-y-4">
          <div><label className="label" htmlFor="lt">Target</label><select id="lt" className="input" required value={rel.targetId} onChange={(e) => setRel({ ...rel, targetId: e.target.value })}><option value="">Choose…</option>{g.data?.nodes.filter((n) => n.id !== sel?.id).map((n) => <option key={n.id} value={n.id}>{typeStyle[n.type]?.label}: {n.label}</option>)}</select></div>
          <div><label className="label" htmlFor="ll">Relationship</label><input id="ll" className="input" list="rl" value={rel.label} onChange={(e) => setRel({ ...rel, label: e.target.value })} /><datalist id="rl">{["owns", "insures", "secured by", "nominee of", "evidence for", "registered to", "linked to"].map((r) => <option key={r} value={r} />)}</datalist></div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setLinkOpen(false)}>Cancel</button><button className="btn-primary">Create link</button></div>
        </form>
      </Modal>
    </div>
  );
}
