import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle, Briefcase, Car, CheckCircle2, FileText, GraduationCap, HeartPulse, Home, IdCard, Info, Landmark, Receipt, Scale, Shield, X, XCircle,
  type LucideIcon,
} from "lucide-react";
import type { Category, Doc } from "./api";
import { api, fileUrl } from "./api";

/* ---------- Toasts ---------- */
type Toast = { id: number; kind: "success" | "error" | "info"; msg: string };
const ToastCtx = createContext<(kind: Toast["kind"], msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed z-[100] bottom-20 md:bottom-6 right-4 left-4 md:left-auto flex flex-col gap-2 items-end" aria-live="polite">
        {toasts.map((t) => {
          const Icon = t.kind === "success" ? CheckCircle2 : t.kind === "error" ? XCircle : Info;
          const c = t.kind === "success" ? "text-emerald-600" : t.kind === "error" ? "text-rose-600" : "text-brand-600";
          return (
            <div key={t.id} role="status" className="card flex items-start gap-3 px-4 py-3 max-w-sm w-full md:w-96 animate-[fadeIn_.2s_ease-out]">
              <Icon className={`h-5 w-5 mt-0.5 shrink-0 ${c}`} />
              <p className="text-sm text-stone-700 flex-1">{t.msg}</p>
              <button aria-label="Dismiss" className="text-stone-400 hover:text-stone-600" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Data hook ---------- */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const toast = useToast();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setLoading(true);
    fn().then((d) => { setData(d); setError(null); })
      .catch((e: Error & { status?: number }) => { setError(e.message); if (e.status !== 401) toast("error", e.message); })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, loading, error, reload, setData };
}

/* ---------- Primitives ---------- */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
      <div>
        <h1 className="h-page">{title}</h1>
        {subtitle && <p className="mt-1.5 text-stone-500 max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) { return <div className={`skeleton ${className}`} />; }
export function SkeletonList({ n = 4 }: { n?: number }) {
  return <div className="space-y-3">{Array.from({ length: n }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>;
}

export function Empty({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-6">
      <div className="h-12 w-12 rounded-2xl bg-brand-50 text-brand-700 grid place-items-center mb-4"><Icon className="h-6 w-6" /></div>
      <h3 className="font-semibold text-stone-800">{title}</h3>
      {body && <p className="mt-1 text-sm text-stone-500 max-w-sm">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Confidence({ value, verified }: { value: number; verified?: boolean }) {
  if (verified) return <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><CheckCircle2 className="h-3.5 w-3.5" />Verified</span>;
  const pct = Math.round(value * 100);
  if (value >= 0.85) return <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" title={`Extraction confidence ${pct}%`}>High · {pct}%</span>;
  if (value >= 0.6) return <span className="chip bg-amber-50 text-amber-700 ring-1 ring-amber-200" title={`Extraction confidence ${pct}%`}>Check · {pct}%</span>;
  return <span className="chip bg-rose-50 text-rose-700 ring-1 ring-rose-200" title={`Extraction confidence ${pct}%`}><AlertTriangle className="h-3.5 w-3.5" />Low — verify · {pct}%</span>;
}

const statusStyle: Record<string, string> = {
  PROCESSING: "bg-sky-50 text-sky-700 ring-sky-200", NEEDS_REVIEW: "bg-amber-50 text-amber-700 ring-amber-200",
  VERIFIED: "bg-emerald-50 text-emerald-700 ring-emerald-200", FAILED: "bg-rose-50 text-rose-700 ring-rose-200",
};
export function DocStatus({ status }: { status: Doc["status"] }) {
  return <span className={`chip ring-1 ${statusStyle[status] || "bg-stone-100 text-stone-600 ring-stone-200"}`}>{status.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</span>;
}

export const categoryMeta: Record<Category, { icon: LucideIcon; color: string; label: string }> = {
  IDENTITY: { icon: IdCard, color: "bg-indigo-50 text-indigo-700", label: "Identity" },
  EDUCATION: { icon: GraduationCap, color: "bg-violet-50 text-violet-700", label: "Education" },
  PROPERTY: { icon: Home, color: "bg-amber-50 text-amber-700", label: "Property" },
  INSURANCE: { icon: Shield, color: "bg-sky-50 text-sky-700", label: "Insurance" },
  BANK: { icon: Landmark, color: "bg-emerald-50 text-emerald-700", label: "Bank" },
  TAX: { icon: Receipt, color: "bg-orange-50 text-orange-700", label: "Tax" },
  MEDICAL: { icon: HeartPulse, color: "bg-rose-50 text-rose-700", label: "Medical" },
  EMPLOYMENT: { icon: Briefcase, color: "bg-teal-50 text-teal-700", label: "Employment" },
  VEHICLE: { icon: Car, color: "bg-cyan-50 text-cyan-700", label: "Vehicle" },
  LEGAL: { icon: Scale, color: "bg-fuchsia-50 text-fuchsia-700", label: "Legal" },
  OTHER: { icon: FileText, color: "bg-stone-100 text-stone-600", label: "Other" },
};
export function CategoryIcon({ category, size = "md" }: { category: Category; size?: "sm" | "md" }) {
  const m = categoryMeta[category] || categoryMeta.OTHER;
  const I = m.icon;
  return <div className={`${m.color} rounded-xl grid place-items-center shrink-0 ${size === "sm" ? "h-8 w-8" : "h-10 w-10"}`}><I className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} /></div>;
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative card w-full ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"} rounded-b-none sm:rounded-2xl max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 className="text-lg font-semibold text-stone-900">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="btn-ghost p-2"><X className="h-4 w-4" /></button>
        </div>
        <div className="px-6 pb-6">{children}</div>
      </div>
    </div>
  );
}

/** Opens a document file in a new tab via a short-lived signed link. */
export function useOpenDocument() {
  const toast = useToast();
  return async (id: string) => {
    const win = window.open("about:blank", "_blank");
    try {
      const { url } = await api.documentLink(id);
      if (win) win.location.href = fileUrl(url); else window.location.href = fileUrl(url);
    } catch (e) { win?.close(); toast("error", (e as Error).message); }
  };
}

export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtSize = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
export const levelStyle: Record<string, string> = {
  INFO: "bg-stone-100 text-stone-600 ring-stone-200", WARNING: "bg-amber-50 text-amber-700 ring-amber-200",
  URGENT: "bg-orange-50 text-orange-700 ring-orange-200", OVERDUE: "bg-rose-50 text-rose-700 ring-rose-200",
};
export const priorityStyle: Record<string, string> = {
  HIGH: "bg-rose-50 text-rose-700 ring-rose-200", MEDIUM: "bg-amber-50 text-amber-700 ring-amber-200", LOW: "bg-stone-100 text-stone-600 ring-stone-200",
};
