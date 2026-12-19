import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  AlertOctagon, Bell, Bot, CalendarHeart, ClipboardCheck, FileStack, History, LayoutDashboard, LogOut, Menu, Network, Settings, ShieldAlert, Users, X,
} from "lucide-react";
import { canAdmin, useSession } from "./session";

const nav = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/app/vault", label: "Vault", icon: FileStack },
  { to: "/app/assistant", label: "Assistant", icon: Bot },
  { to: "/app/graph", label: "Knowledge graph", icon: Network },
  { to: "/app/consistency", label: "Consistency", icon: AlertOctagon },
  { to: "/app/checklists", label: "Checklists", icon: ClipboardCheck },
  { to: "/app/life-events", label: "Life events", icon: CalendarHeart },
  { to: "/app/tasks", label: "Tasks & reminders", icon: Bell },
  { to: "/app/family", label: "Family", icon: Users },
  { to: "/app/emergency", label: "Emergency", icon: ShieldAlert },
  { to: "/app/audit", label: "Audit log", icon: History, admin: true },
  { to: "/app/settings", label: "Settings", icon: Settings },
];
const mobile = ["/app", "/app/vault", "/app/assistant", "/app/tasks"];

export function Logo({ light }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-brand-600 to-brand-900 grid place-items-center text-white font-bold shadow-soft">V</div>
      <span className={`font-semibold tracking-tight text-lg ${light ? "text-white" : "text-stone-900"}`}>VelliFam</span>
    </div>
  );
}

export default function Layout() {
  const { user, workspaces, workspace, switchWorkspace, logout } = useSession();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const items = nav.filter((n) => !n.admin || canAdmin(workspace));

  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-6 pb-4"><Logo /></div>
      <div className="px-4 pb-4">
        <label htmlFor="ws" className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 px-1">Workspace</label>
        <select id="ws" className="input mt-1 py-2" value={workspace?.id || ""} onChange={(e) => { switchWorkspace(e.target.value); navigate("/app"); }}>
          {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.role.toLowerCase()}</option>)}
        </select>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 space-y-0.5" aria-label="Main">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? "bg-brand-50 text-brand-800" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"}`}>
            <Icon className="h-[18px] w-[18px]" />{label}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-stone-200/80 flex items-center gap-3">
        <div className="h-9 w-9 rounded-full bg-stone-200 grid place-items-center text-sm font-semibold text-stone-700">{user?.name?.[0]?.toUpperCase()}</div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-stone-800 truncate">{user?.name}</p>
          <p className="text-xs text-stone-500 truncate">{user?.email}</p>
        </div>
        <button aria-label="Sign out" title="Sign out" onClick={() => { logout(); navigate("/"); }} className="btn-ghost p-2"><LogOut className="h-4 w-4" /></button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="hidden md:block fixed inset-y-0 left-0 w-64 bg-white/70 backdrop-blur border-r border-stone-200/80">{sidebar}</aside>
      {open && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-stone-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-6 btn-ghost p-2"><X className="h-5 w-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <header className="md:hidden sticky top-0 z-30 bg-stone-50/90 backdrop-blur border-b border-stone-200/80 px-4 h-14 flex items-center justify-between">
        <Logo />
        <button aria-label="Open menu" onClick={() => setOpen(true)} className="btn-ghost p-2"><Menu className="h-5 w-5" /></button>
      </header>
      <main className="md:pl-64 pb-24 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8">
          <Outlet key={workspace?.id} />
        </div>
      </main>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 grid grid-cols-5" aria-label="Mobile">
        {nav.filter((n) => mobile.includes(n.to)).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${isActive ? "text-brand-700" : "text-stone-500"}`}>
            <Icon className="h-5 w-5" />{label.split(" ")[0]}
          </NavLink>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-stone-500"><Menu className="h-5 w-5" />More</button>
      </nav>
    </div>
  );
}
