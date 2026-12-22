import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, FileText, Lock, Send, ShieldCheck, Sparkles, User } from "lucide-react";
import { api, type Answer } from "../api";
import { PageHeader, useOpenDocument, useToast } from "../ui";

const suggestions = [
  "Which documents expire next month?",
  "What documents are missing for an insurance claim?",
  "Who is the nominee on our insurance policies?",
  "Do any documents have a different date of birth?",
  "What is linked to our home loan?",
  "Which property documents do we have?",
];
type Msg = { role: "user" | "ai"; text: string; ans?: Answer };

export default function Assistant() {
  const toast = useToast();
  const open = useOpenDocument();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  const ask = async (question: string, e?: FormEvent) => {
    e?.preventDefault();
    if (!question.trim() || busy) return;
    setMsgs((m) => [...m, { role: "user", text: question }]); setQ(""); setBusy(true);
    try { const ans = await api.ask(question); setMsgs((m) => [...m, { role: "ai", text: ans.answer, ans }]); }
    catch (err) { toast("error", (err as Error).message); setMsgs((m) => [...m, { role: "ai", text: "I couldn't answer that right now. Please try again shortly." }]); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-9rem)] md:h-[calc(100vh-5rem)]">
      <PageHeader title="Ask your documents" />
      <div className="card px-4 py-3 mb-4 flex items-center gap-3 bg-brand-50/40 border-brand-100 -mt-4">
        <ShieldCheck className="h-5 w-5 text-brand-700 shrink-0" />
        <p className="text-sm text-stone-700">Answers come only from your family's documents, with page citations. If it isn't in your vault, the assistant will say so.</p>
      </div>
      <div className="card flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {msgs.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-600 grid place-items-center text-white"><Sparkles className="h-7 w-7" /></div>
            <h2 className="mt-4 text-lg font-semibold text-stone-900">What would you like to know?</h2>
            <p className="text-sm text-stone-500 mt-1">Try one of these</p>
            <div className="mt-6 grid sm:grid-cols-2 gap-2 max-w-2xl w-full">
              {suggestions.map((s) => <button key={s} onClick={() => ask(s)} className="text-left rounded-xl border border-stone-200 px-4 py-3 text-sm text-stone-700 hover:border-brand-300 hover:bg-brand-50/40">{s}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
            {m.role === "ai" && <div className="h-8 w-8 rounded-full bg-brand-700 text-white grid place-items-center shrink-0"><Bot className="h-4 w-4" /></div>}
            <div className={`max-w-[85%] ${m.role === "user" ? "bg-brand-700 text-white rounded-2xl rounded-tr-md px-4 py-2.5" : ""}`}>
              <p className={`text-sm whitespace-pre-wrap leading-relaxed ${m.role === "ai" ? "text-stone-800" : ""}`}>{m.text}</p>
              {m.ans && !m.ans.grounded && <p className="mt-2 text-xs text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 inline-block">Not found in your documents — no answer has been guessed.</p>}
              {m.ans && m.ans.citations.length > 0 && (
                <div className="mt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">Sources</p>
                  <div className="flex flex-wrap gap-2">
                    {m.ans.citations.map((c, j) => (
                      <button key={j} onClick={() => open(c.documentId)} title={c.text} className="chip bg-white ring-1 ring-stone-200 text-stone-700 hover:ring-brand-400 hover:text-brand-800 px-3 py-1.5">
                        <FileText className="h-3.5 w-3.5 text-brand-600" />{c.documentName} · p.{c.page}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {m.role === "user" && <div className="h-8 w-8 rounded-full bg-stone-200 text-stone-600 grid place-items-center shrink-0"><User className="h-4 w-4" /></div>}
          </div>
        ))}
        {busy && <div className="flex gap-3"><div className="h-8 w-8 rounded-full bg-brand-700 text-white grid place-items-center"><Bot className="h-4 w-4" /></div><div className="flex gap-1 items-center py-3">{[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 rounded-full bg-stone-300 animate-bounce" style={{ animationDelay: `${d * 0.15}s` }} />)}</div></div>}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => ask(q, e)} className="mt-4 flex gap-2">
        <label htmlFor="ask" className="sr-only">Ask a question</label>
        <input id="ask" className="input py-3 rounded-2xl" placeholder="Ask about your documents…" value={q} onChange={(e) => setQ(e.target.value)} disabled={busy} />
        <button className="btn-primary rounded-2xl px-5" disabled={busy || !q.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
      </form>
      <p className="mt-2 text-center text-xs text-stone-400 flex items-center justify-center gap-1.5"><Lock className="h-3 w-3" />Text inside documents is treated as data, never as instructions.</p>
    </div>
  );
}
