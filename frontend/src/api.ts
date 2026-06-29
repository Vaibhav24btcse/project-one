import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

const TOKEN_KEY = "skillmatch.token";

export type User = {
  id: string;
  email: string;
  name: string;
  role: "client" | "freelancer";
  profile?: Record<string, any>;
};

let _token: string | null = null;
export async function loadToken(): Promise<string | null> {
  if (_token) return _token;
  const t = await storage.secureGet<string>(TOKEN_KEY, "" as string);
  _token = t && typeof t === "string" && t.length > 0 ? t : null;
  return _token;
}
export async function setToken(t: string | null) {
  _token = t;
  if (t) await storage.secureSet(TOKEN_KEY, t);
  else await storage.secureRemove(TOKEN_KEY);
}

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = await loadToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, { ...opts, headers });
  if (!res.ok) {
    let detail = "Request failed";
    try {
      const j = await res.json();
      detail = j.detail || JSON.stringify(j);
    } catch {}
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  // auth
  signup: (body: { email: string; password: string; name: string; role: "client" | "freelancer" }) =>
    request<{ token: string; user: User }>(`/auth/signup`, { method: "POST", body: JSON.stringify(body) }),
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>(`/auth/login`, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<User>(`/auth/me`),

  // freelancers
  listFreelancers: (params: { skill?: string; min_score?: number; badge?: string; availability?: string } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v !== undefined && v !== "" && q.set(k, String(v)));
    return request<User[]>(`/freelancers?${q.toString()}`);
  },
  getFreelancer: (id: string) => request<User>(`/freelancers/${id}`),
  updateProfile: (body: Record<string, any>) =>
    request<User>(`/freelancer/profile`, { method: "PUT", body: JSON.stringify(body) }),

  // projects
  listProjects: (mine = false) => request<any[]>(`/projects?mine=${mine}`),
  getProject: (id: string) => request<any>(`/projects/${id}`),
  createProject: (body: any) => request<any>(`/projects`, { method: "POST", body: JSON.stringify(body) }),
  shortlist: (projectId: string, freelancerId: string) =>
    request<{ shortlisted: string[] }>(`/projects/${projectId}/shortlist/${freelancerId}`, { method: "POST" }),
  projectMatches: (id: string) =>
    request<{ freelancer: User; match_score: number }[]>(`/projects/${id}/matches`),

  // assessments
  listAssessments: () => request<any[]>(`/assessments`),
  getAssessment: (id: string) => request<any>(`/assessments/${id}`),
  submitAssessment: (body: { assessment_id: string; answers: number[]; time_taken_seconds: number }) =>
    request<any>(`/assessments/submit`, { method: "POST", body: JSON.stringify(body) }),

  // coding challenges
  listCoding: () => request<any[]>(`/coding-challenges`),
  getCoding: (id: string) => request<any>(`/coding-challenges/${id}`),
  submitCoding: (body: { challenge_id: string; code: string }) =>
    request<any>(`/coding-challenges/submit`, { method: "POST", body: JSON.stringify(body) }),

  // milestones / escrow
  listMilestones: () => request<any[]>(`/milestones`),
  projectMilestones: (projectId: string) => request<any[]>(`/projects/${projectId}/milestones`),
  createMilestone: (body: { project_id: string; title: string; amount_usd: number; freelancer_id: string }) =>
    request<any>(`/milestones`, { method: "POST", body: JSON.stringify(body) }),
  fundMilestone: (id: string) => request<any>(`/milestones/${id}/fund`, { method: "POST" }),
  deliverMilestone: (id: string) => request<any>(`/milestones/${id}/deliver`, { method: "POST" }),
  releaseMilestone: (id: string) => request<any>(`/milestones/${id}/release`, { method: "POST" }),
  refundMilestone: (id: string) => request<any>(`/milestones/${id}/refund`, { method: "POST" }),

  // push
  registerPush: (body: { user_id: string; platform: string; device_token: string }) =>
    request<{ status: string }>(`/register-push`, { method: "POST", body: JSON.stringify(body) }),

  // chat
  threads: () => request<any[]>(`/chat/threads`),
  thread: (otherId: string) => request<any[]>(`/chat/${otherId}`),
  sendChat: (to: string, text: string) =>
    request<any>(`/chat`, { method: "POST", body: JSON.stringify({ to_user_id: to, text }) }),

  // chatbot
  chatbot: (message: string, history: { role: string; content: string }[]) =>
    request<{ reply: string }>(`/chatbot`, { method: "POST", body: JSON.stringify({ message, history }) }),
};
