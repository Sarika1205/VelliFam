export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "http://localhost:8080";

export type Role = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER" | "EMERGENCY";
export type Category = "IDENTITY" | "EDUCATION" | "PROPERTY" | "INSURANCE" | "BANK" | "TAX" | "MEDICAL" | "EMPLOYMENT" | "VEHICLE" | "LEGAL" | "OTHER";
export const CATEGORIES: Category[] = ["IDENTITY", "EDUCATION", "PROPERTY", "INSURANCE", "BANK", "TAX", "MEDICAL", "EMPLOYMENT", "VEHICLE", "LEGAL", "OTHER"];

export interface User { id: string; name: string; email: string }
export interface Workspace { id: string; name: string; type: "INDIVIDUAL" | "FAMILY"; role: Role }
export interface Member { userId: string; name: string; email: string; role: Role; consentGiven: boolean }
export interface Person { id: string; name: string; relation: string; dateOfBirth: string | null }
export interface Field { id: string; key: string; label: string; value: string; confidence: number; page: number; sourceText: string; verified: boolean; correctedByUser: boolean }
export interface Doc {
  id: string; name: string; mimeType: string; size: number; category: Category; categoryConfidence: number;
  status: "PROCESSING" | "NEEDS_REVIEW" | "VERIFIED" | "FAILED"; personId: string | null; folder: string | null; version: number;
  parentDocumentId: string | null; uploadedAt: string; pageCount: number; expiryDate: string | null; issueDate: string | null;
  fields?: Field[]; pages?: { page: number; text: string }[];
}
export interface SearchHit { documentId: string; documentName: string; page: number; snippet: string; category: Category }
export type NodeType = "PERSON" | "DOCUMENT" | "PROPERTY" | "BANK_ACCOUNT" | "POLICY" | "LOAN" | "VEHICLE" | "EVENT";
export interface GNode { id: string; type: NodeType; label: string; meta: Record<string, unknown> }
export interface GEdge { id: string; source: string; target: string; label: string }
export interface Entity { id: string; type: NodeType; name: string; ownerPersonId?: string | null; details?: unknown }
export interface Side { documentId: string; documentName: string; page: number; field: string; value: string }
export interface Contradiction {
  id: string; type: string; severity: "HIGH" | "MEDIUM" | "LOW"; explanation: string; personId: string | null;
  a: Side; b: Side | null; status: "OPEN" | "RESOLVED" | "DISMISSED"; resolutionNote: string | null;
}
export interface ChecklistTemplate { key: string; name: string; description: string; items: { label: string; categories: string[]; fieldHints: string[] }[] }
export type CheckStatus = "CONFIRMED" | "POSSIBLE" | "MISSING" | "EXPIRED" | "NEEDS_VERIFICATION" | "NOT_APPLICABLE";
export interface ChecklistResult { key: string; name: string; items: { label: string; status: CheckStatus; documentId: string | null; documentName: string | null; reason: string }[]; disclaimer: string }
export interface Task {
  id: string; title: string; description: string; dueDate: string | null; status: "OPEN" | "DONE"; assigneeUserId: string | null;
  assigneeName: string | null; documentId: string | null; lifeEventId: string | null; priority: "HIGH" | "MEDIUM" | "LOW"; completedAt: string | null;
}
export interface Reminder { documentId: string; documentName: string; kind: "EXPIRY" | "TASK"; dueDate: string; daysLeft: number; level: "INFO" | "WARNING" | "URGENT" | "OVERDUE" }
export interface LifeEventType { key: string; name: string; icon: string }
export interface LifeEvent {
  id: string; type: string; personId: string | null; date: string; relevantDocuments: { documentId: string; name: string; why: string }[];
  missing: { label: string; reason: string }[]; tasks: Task[]; nextSteps: string[]; disclaimer: string;
}
export interface Dashboard {
  readiness: { score: number; label: string; breakdown: { name: string; score: number; weight: number; detail: string }[]; note: string };
  counts: { documents: number; people: number; needsReview: number; openTasks: number; contradictions: number; expiringSoon: number };
  expiring: Reminder[]; tasks: Task[]; recentDocuments: Doc[]; missing: { checklist: string; label: string }[];
}
export interface Citation { documentId: string; documentName: string; page: number; text: string; date?: string | null }
export interface Answer { answer: string; grounded: boolean; citations: Citation[] }
export interface Emergency {
  contacts: { name: string; phone: string; relation: string }[]; instructions: string; documentLocations: { label: string; location: string }[];
  representatives: { name: string; relation: string; contact: string }[]; insuranceSummary: string;
}
export interface Grant { id: string; userId: string; userName?: string; reason: string; expiresAt: string; active?: boolean }
export interface AuditEntry { id: string; at: string; userName: string; action: string; targetType: string; targetId: string; detail: string; ip: string }

const TOKEN = "vf_token";
const WS = "vf_workspace";
export const auth = {
  token: () => localStorage.getItem(TOKEN),
  set: (t: string) => localStorage.setItem(TOKEN, t),
  clear: () => { localStorage.removeItem(TOKEN); localStorage.removeItem(WS); },
};
export const wsStore = { get: () => localStorage.getItem(WS), set: (id: string) => localStorage.setItem(WS, id) };

export class ApiError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

async function request<T>(method: string, path: string, body?: unknown, isForm = false): Promise<T> {
  const headers: Record<string, string> = {};
  const t = auth.token();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method, headers, body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Can't reach the VelliFam server. Check your connection and try again.");
  }
  if (res.status === 401) { auth.clear(); onUnauthorized(); throw new ApiError(401, "Your session has expired. Please sign in again."); }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { const j = await res.json(); msg = j.message || j.error || j.detail || msg; } catch { /* ignore */ }
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const w = (path: string) => { const id = wsStore.get(); return `/api/workspaces/${id}${path}`; };
const qs = (o: Record<string, string | undefined>) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => v && p.set(k, v)); const s = p.toString(); return s ? `?${s}` : ""; };

/** XHR upload so we can report progress. */
function upload(path: string, form: FormData, onProgress?: (pct: number) => void): Promise<Doc> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", API_URL + path);
    const t = auth.token(); if (t) xhr.setRequestHeader("Authorization", `Bearer ${t}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      if (xhr.status === 401) { auth.clear(); onUnauthorized(); return reject(new ApiError(401, "Session expired")); }
      if (xhr.status >= 200 && xhr.status < 300) { try { resolve(JSON.parse(xhr.responseText)); } catch { reject(new ApiError(xhr.status, "Bad response")); } }
      else { let m = `Upload failed (${xhr.status})`; try { const j = JSON.parse(xhr.responseText); m = j.message || j.error || m; } catch { /* */ } reject(new ApiError(xhr.status, m)); }
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error during upload"));
    xhr.send(form);
  });
}

export const api = {
  register: (b: { name: string; email: string; password: string }) => request<{ token: string; user: User }>("POST", "/api/auth/register", b),
  login: (b: { email: string; password: string }) => request<{ token: string; user: User }>("POST", "/api/auth/login", b),
  me: () => request<User>("GET", "/api/auth/me"),

  workspaces: () => request<Workspace[]>("GET", "/api/workspaces"),
  createWorkspace: (b: { name: string; type: "INDIVIDUAL" | "FAMILY" }) => request<Workspace>("POST", "/api/workspaces", b),
  deleteWorkspace: (id: string) => request<void>("DELETE", `/api/workspaces/${id}`),
  exportWorkspace: (id: string) => request<unknown>("GET", `/api/workspaces/${id}/export`),
  members: () => request<Member[]>("GET", w("/members")),
  addMember: (b: { email: string; role: Role }) => request<Member>("POST", `/api/workspaces/${wsStore.get()}/members`, b),
  updateMember: (userId: string, role: Role) => request<Member>("PATCH", `/api/workspaces/${wsStore.get()}/members/${userId}`, { role }),

  people: () => request<Person[]>("GET", w("/people")),
  addPerson: (b: Partial<Person>) => request<Person>("POST", w("/people"), b),
  updatePerson: (id: string, b: Partial<Person>) => request<Person>("PUT", w(`/people/${id}`), b),
  deletePerson: (id: string) => request<void>("DELETE", w(`/people/${id}`)),

  documents: (f: { q?: string; category?: string; personId?: string } = {}) => request<Doc[]>("GET", w(`/documents${qs(f)}`)),
  document: (id: string) => request<Doc>("GET", w(`/documents/${id}`)),
  uploadDocument: (file: File, opts: { personId?: string; folder?: string; replacesDocumentId?: string }, onProgress?: (p: number) => void) => {
    const fd = new FormData(); fd.append("file", file);
    if (opts.personId) fd.append("personId", opts.personId);
    if (opts.folder) fd.append("folder", opts.folder);
    if (opts.replacesDocumentId) fd.append("replacesDocumentId", opts.replacesDocumentId);
    return upload(w("/documents"), fd, onProgress);
  },
  patchDocument: (id: string, b: Partial<Pick<Doc, "category" | "personId" | "folder" | "status">>) => request<Doc>("PATCH", w(`/documents/${id}`), b),
  updateField: (id: string, fieldId: string, b: { value: string; verified: boolean }) => request<Field>("PUT", w(`/documents/${id}/fields/${fieldId}`), b),
  documentLink: (id: string) => request<{ url: string; expiresAt: string }>("POST", w(`/documents/${id}/link`)),
  deleteDocument: (id: string) => request<void>("DELETE", w(`/documents/${id}`)),
  compare: (id: string, other: string) => request<{ key: string; label: string; a: string; b: string; changed: boolean }[]>("GET", w(`/documents/${id}/compare/${other}`)),
  search: (q: string) => request<SearchHit[]>("GET", w(`/search${qs({ q })}`)),

  graph: () => request<{ nodes: GNode[]; edges: GEdge[] }>("GET", w("/graph")),
  entities: () => request<Entity[]>("GET", w("/entities")),
  addEntity: (b: { type: NodeType; name: string; ownerPersonId?: string; details?: unknown }) => request<Entity>("POST", w("/entities"), b),
  deleteEntity: (id: string) => request<void>("DELETE", w(`/entities/${id}`)),
  addRelation: (b: { sourceId: string; targetId: string; label: string }) => request<GEdge>("POST", w("/relations"), b),
  deleteRelation: (id: string) => request<void>("DELETE", w(`/relations/${id}`)),
  impact: (nodeId: string) => request<{ affected: { id: string; label: string; type: string; reason: string }[] }>("GET", w(`/graph/impact/${encodeURIComponent(nodeId)}`)),

  contradictions: () => request<Contradiction[]>("GET", w("/contradictions")),
  resolveContradiction: (id: string, b: { status: "RESOLVED" | "DISMISSED"; note: string }) => request<Contradiction>("POST", w(`/contradictions/${id}/resolve`), b),

  checklists: () => request<ChecklistTemplate[]>("GET", w("/checklists")),
  evaluateChecklist: (key: string, personId?: string) => request<ChecklistResult>("GET", w(`/checklists/${key}/evaluate${qs({ personId })}`)),

  lifeEventTypes: () => request<LifeEventType[]>("GET", w("/life-event-types")),
  lifeEvents: () => request<LifeEvent[]>("GET", w("/life-events")),
  createLifeEvent: (b: { type: string; personId?: string; date: string; notes?: string }) => request<LifeEvent>("POST", w("/life-events"), b),

  tasks: () => request<Task[]>("GET", w("/tasks")),
  createTask: (b: Partial<Task>) => request<Task>("POST", w("/tasks"), b),
  patchTask: (id: string, b: Partial<Pick<Task, "status" | "assigneeUserId" | "dueDate">>) => request<Task>("PATCH", w(`/tasks/${id}`), b),
  reminders: () => request<Reminder[]>("GET", w("/reminders")),
  calendarLink: () => request<{ url: string }>("POST", w("/calendar/link")),

  dashboard: () => request<Dashboard>("GET", w("/dashboard")),
  ask: (question: string) => request<Answer>("POST", w("/assistant/ask"), { question }),

  emergency: () => request<Emergency>("GET", w("/emergency")),
  saveEmergency: (b: Emergency) => request<Emergency>("PUT", w("/emergency"), b),
  grants: () => request<Grant[]>("GET", w("/emergency/grants")),
  addGrant: (b: { userId: string; reason: string; expiresAt: string }) => request<Grant>("POST", w("/emergency/grants"), b),
  deleteGrant: (id: string) => request<void>("DELETE", w(`/emergency/grants/${id}`)),

  audit: () => request<AuditEntry[]>("GET", w("/audit")),
};

/** Absolute URL for a signed file link returned by the backend. */
export const fileUrl = (url: string) => (url.startsWith("http") ? url : API_URL + url);
