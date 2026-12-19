import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useSession } from "../session";

// Local demo only: signs in as one of the seeded synthetic demo accounts (see scripts/seed_demo.py).
const DEMO: Record<string, { email: string; password: string }> = {
  owner: { email: "demo@vellifam.app", password: "Demo@12345" },
  member: { email: "arjun.demo@vellifam.app", password: "Demo@12345" },
};

export default function DemoLogin() {
  const { as = "owner" } = useParams();
  const { login } = useSession();
  const nav = useNavigate();
  const [err, setErr] = useState("");
  useEffect(() => {
    const c = DEMO[as];
    if (!c) { setErr("Unknown demo account"); return; }
    api.login(c).then(r => login(r.token, r.user)).then(() => nav("/app", { replace: true }))
      .catch(e => setErr(String(e?.message ?? e)));
  }, [as]);
  return (
    <div className="min-h-screen grid place-items-center bg-stone-50 text-stone-600">
      {err ? <p className="text-red-600">Demo sign-in failed: {err}</p> : <p>Signing in to the {as} demo account…</p>}
    </div>
  );
}
