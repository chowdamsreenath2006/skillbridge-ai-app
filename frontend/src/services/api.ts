import type {
  CourseItem,
  DashboardData,
  JobDescription,
  LearningRoadmap,
  RagCitation,
  RagMessage,
  RagStatus,
  ResumeProfile,
  SkillGapResult,
  StudentSkill,
  User,
} from "@/types";

const TOKEN_KEY = "skillbridge_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody.detail === "string") {
        message = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail[0]?.msg) {
        message = errBody.detail[0].msg;
      }
    } catch {
      // Keep default message
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as unknown as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Health
  health: () =>
    request<{
      status: string;
      semantic_engine: string;
      extractor_engine: string;
      rag_mode?: string;
      llm_provider?: string;
      ontology_skills_count: number;
    }>("/api/health"),

  // Auth
  register: (body: { full_name: string; email: string; password: string; target_role?: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  demoLogin: () =>
    request<{ access_token: string; user: User }>("/api/auth/demo", { method: "POST" }),
  me: () => request<User>("/api/auth/me"),
  updateProfile: (body: Partial<User>) =>
    request<User>("/api/auth/profile", { method: "PUT", body: JSON.stringify(body) }),
  logout: () => request<{ message: string }>("/api/auth/logout", { method: "POST" }),

  // Dashboard & Analytics
  getDashboard: () => request<DashboardData>("/api/dashboard"),
  getAnalytics: () => request<any>("/api/analytics"),

  // Resume
  uploadResume: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<ResumeProfile>("/api/resume/upload", { method: "POST", body: fd });
  },
  analyzeResume: (body: { text?: string; resume_id?: number; save_skills?: boolean }) =>
    request<any>("/api/resume/analyze", { method: "POST", body: JSON.stringify(body) }),
  getLatestResume: () => request<ResumeProfile | null>("/api/resume/latest"),

  // Jobs
  getPresetJobs: () => request<JobDescription[]>("/api/jobs/presets"),
  getJobs: () => request<JobDescription[]>("/api/jobs"),
  uploadJobFile: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<{ filename: string; text: string }>("/api/jobs/upload", { method: "POST", body: fd });
  },
  analyzeJob: (body: {
    title: string;
    description_text?: string;
    role_category?: string;
    company?: string;
    preset_role?: string;
  }) => request<JobDescription>("/api/jobs/analyze", { method: "POST", body: JSON.stringify(body) }),
  addJobSkill: (jobId: number, body: { skill_name: string; requirement_type: string; importance: string }) =>
    request<JobDescription>(`/api/jobs/${jobId}/skills`, { method: "POST", body: JSON.stringify(body) }),
  removeJobSkill: (jobId: number, reqSkillId: number) =>
    request<JobDescription>(`/api/jobs/${jobId}/skills/${reqSkillId}`, { method: "DELETE" }),
  deleteJob: (jobId: number) => request<void>(`/api/jobs/${jobId}`, { method: "DELETE" }),

  // Skills & Comparison
  getSkills: () => request<StudentSkill[]>("/api/skills"),
  getOntology: () => request<{ categories: any[]; skills: any[] }>("/api/skills/ontology"),
  addSkill: (body: {
    skill_name: string;
    category?: string;
    proficiency: "Beginner" | "Intermediate" | "Advanced";
    evidence?: string;
    is_mastered?: boolean;
  }) => request<StudentSkill>("/api/skills/add", { method: "POST", body: JSON.stringify(body) }),
  updateSkill: (id: number, body: Partial<StudentSkill>) =>
    request<StudentSkill>(`/api/skills/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteSkill: (id: number) => request<void>(`/api/skills/${id}`, { method: "DELETE" }),
  compareSkills: (body: { job_id?: number; preset_role?: string; custom_job_title?: string; custom_job_text?: string }) =>
    request<SkillGapResult>("/api/skills/compare", { method: "POST", body: JSON.stringify(body) }),

  // Courses & Progress
  getRecommendedCourses: (params?: { job_id?: number; level?: string; price?: string; provider?: string }) => {
    const qs = new URLSearchParams();
    if (params?.job_id) qs.set("job_id", String(params.job_id));
    if (params?.level && params.level !== "All") qs.set("level", params.level);
    if (params?.price && params.price !== "All") qs.set("price", params.price);
    if (params?.provider && params.provider !== "All") qs.set("provider", params.provider);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{
      job_id: number;
      target_role: string;
      missing_skills_count: number;
      matched_skills_skipped: string[];
      hours_saved: number;
      recommendations: CourseItem[];
    }>(`/api/courses/recommend${suffix}`);
  },
  getCatalog: () => request<CourseItem[]>("/api/courses/catalog"),
  toggleBookmark: (courseId: number) =>
    request<{ course_id: number; is_bookmarked: boolean }>(`/api/courses/${courseId}/bookmark`, { method: "POST" }),
  updateProgress: (body: {
    course_id: number;
    status: "not_started" | "in_progress" | "completed";
    progress_percent?: number;
    add_skills_to_profile?: boolean;
  }) =>
    request<{
      course_id: number;
      course_title: string;
      status: string;
      progress_percent: number;
      hours_spent: number;
      skills_added_to_profile: string[];
    }>("/api/progress/update", { method: "POST", body: JSON.stringify(body) }),

  // Roadmap
  getActiveRoadmap: () => request<LearningRoadmap | null>("/api/roadmap/active"),
  generateRoadmap: (body: { job_id?: number; hours_per_week?: number; target_weeks?: number }) =>
    request<LearningRoadmap>("/api/roadmap/generate", { method: "POST", body: JSON.stringify(body) }),

  // RAG AI Copilot & Knowledge Base
  getRagStatus: () => request<RagStatus>("/api/rag/status"),
  reindexRag: () => request<any>("/api/rag/reindex", { method: "POST" }),
  searchRag: (body: { query: string; top_k?: number; doc_types?: string[] }) =>
    request<{
      query: string;
      retrieval_mode: string;
      total_chunks_searched: number;
      results: RagCitation[];
    }>("/api/rag/search", { method: "POST", body: JSON.stringify(body) }),
  chatRag: (body: { question: string; top_k?: number; doc_types?: string[] }) =>
    request<{
      user_message: RagMessage;
      assistant_message: RagMessage;
      total_chunks_searched: number;
      suggested_prompts: string[];
    }>("/api/rag/chat", { method: "POST", body: JSON.stringify(body) }),
  getRagHistory: () => request<RagMessage[]>("/api/rag/history"),
  clearRagHistory: () => request<void>("/api/rag/history", { method: "DELETE" }),
  sendRagFeedback: (messageId: number, helpful: boolean) =>
    request<{ id: number; helpful: boolean }>(`/api/rag/messages/${messageId}/feedback`, {
      method: "POST",
      body: JSON.stringify({ helpful }),
    }),
};
