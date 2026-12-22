import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, auth, setUnauthorizedHandler, wsStore, type User, type Workspace } from "./api";

interface Session {
  user: User | null; ready: boolean; workspaces: Workspace[]; workspace: Workspace | null;
  login: (token: string, user: User) => Promise<void>; logout: () => void; switchWorkspace: (id: string) => void; refreshWorkspaces: () => Promise<void>;
}
const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [wsId, setWsId] = useState<string | null>(wsStore.get());

  const logout = useCallback(() => { auth.clear(); setUser(null); setWorkspaces([]); setWsId(null); }, []);
  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  const refreshWorkspaces = useCallback(async () => {
    const list = await api.workspaces();
    setWorkspaces(list);
    const cur = wsStore.get();
    const pick = list.find((x) => x.id === cur) || list[0];
    if (pick) { wsStore.set(pick.id); setWsId(pick.id); }
  }, []);

  useEffect(() => {
    if (!auth.token()) { setReady(true); return; }
    api.me().then(async (u) => { setUser(u); await refreshWorkspaces(); }).catch(() => logout()).finally(() => setReady(true));
  }, [refreshWorkspaces, logout]);

  const login = async (token: string, u: User) => { auth.set(token); setUser(u); await refreshWorkspaces(); };
  const switchWorkspace = (id: string) => { wsStore.set(id); setWsId(id); };
  const workspace = workspaces.find((x) => x.id === wsId) || null;

  return <Ctx.Provider value={{ user, ready, workspaces, workspace, login, logout, switchWorkspace, refreshWorkspaces }}>{children}</Ctx.Provider>;
}

export const canAdmin = (w: Workspace | null) => w?.role === "OWNER" || w?.role === "ADMIN";
