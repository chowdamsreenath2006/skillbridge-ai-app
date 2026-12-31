export interface User {
  id: number;
  full_name: string;
  email: string;
  headline: string;
  target_role: string;
  education_summary: string;
  experience_level: string;
  is_demo: boolean;
  created_at?: string;
}

export interface StudentSkill {
  id: number;
  skill_name: string;
  normalized_name: string;
  category: string;
  skill_type: string;
  proficiency: "Beginner" | "Intermediate" | "Advanced";
  confidence: number;
  source: string;
  evidence: string;
  is_mastered: boolean;
  updated_at?: string;
}

export interface ExtractedSkill {
  skill_name: string;
  normalized_name: string;
  category: string;
  skill_type: string;
  confidence: number;
  mentions: number;
  matched_terms: string[];
  evidence?: string;
}

export interface ResumeProfile {
  id: number;
  filename: string;
  file_type: string;
  file_size: number;
  raw_text: string;
  education: string[];
  projects: string[];
  experience: string[];
  extracted_skills: ExtractedSkill[];
  completeness_score: number;
  is_active: boolean;
  created_at: string;
}

export interface RequiredSkill {
  id: number;
  skill_name: string;
  normalized_name: string;
  category: string;
  requirement_type: "required" | "optional" | "soft" | "tool";
  importance: "Critical" | "High" | "Medium" | "Low";
  weight: number;
}

export interface JobDescription {
  id: number;
  title: string;
  role_category: string;
  company: string;
  description_text: string;
  experience_requirements: string[];
  education_requirements: string[];
  tools_and_technologies: string[];
  is_preset: boolean;
  is_active: boolean;
  required_skills: RequiredSkill[];
  created_at: string;
}

export interface GapSkillItem {
  skill_name: string;
  category: string;
  importance: string;
  priority?: "Critical" | "High" | "Medium" | "Low";
  requirement_type: string;
  similarity: number;
  status: "matched" | "related" | "missing";
  matched_from?: string;
  related_to?: string;
  proficiency?: string;
  explanation?: string;
}

export interface SkillGapResult {
  job_id?: number;
  job_title: string;
  is_preset?: boolean;
  engine_mode: string;
  total_required_skills: number;
  matched_count: number;
  related_count: number;
  missing_count: number;
  matching_percentage: number;
  readiness_score: number;
  required_coverage: number;
  hours_saved: number;
  matched_skills: GapSkillItem[];
  related_skills: GapSkillItem[];
  missing_skills: GapSkillItem[];
  category_breakdown: { category: string; matched: number; related: number; missing: number }[];
  priority_breakdown: { priority: string; count: number }[];
}

export interface CourseItem {
  id: number;
  title: string;
  provider: string;
  url: string;
  description: string;
  level: string;
  duration_hours: number;
  price_category: string;
  rating: number;
  primary_category: string;
  skills_taught: string[];
  relevance_score?: number;
  missing_skills_covered?: string[];
  related_skills_covered?: string[];
  overlap_skills?: string[];
  learning_priority?: string;
  reason?: string;
  is_bookmarked: boolean;
  progress_status: "not_started" | "in_progress" | "completed";
  progress_percent: number;
}

export interface RoadmapCourseRef {
  course_id: number;
  title: string;
  provider: string;
  url: string;
  duration_hours: number;
  level: string;
  price_category: string;
  skills: string[];
  completed: boolean;
  status?: "not_started" | "in_progress" | "completed";
}

export interface RoadmapWeek {
  week: number;
  title: string;
  focus_skills: string[];
  milestone: string;
  estimated_hours: number;
  goals: string[];
  courses: RoadmapCourseRef[];
  completed: boolean;
}

export interface LearningRoadmap {
  id: number;
  job_id: number | null;
  title: string;
  target_role: string;
  total_weeks: number;
  total_hours: number;
  hours_per_week: number;
  baseline_readiness: number;
  projected_readiness: number;
  completion_percentage: number;
  completed_courses: number;
  total_courses: number;
  weeks: RoadmapWeek[];
  updated_at?: string;
}

export interface DashboardData {
  user: User;
  stats: {
    total_skills: number;
    target_job_role: string;
    target_job_id: number | null;
    matched_skills: number;
    related_skills: number;
    missing_skills: number;
    readiness_score: number;
    matching_percentage: number;
    required_coverage: number;
    courses_recommended: number;
    hours_saved: number;
    learning_progress: number;
    completed_courses: number;
    in_progress_courses: number;
    bookmarked_courses: number;
    resume_completeness: number;
    engine_mode: string;
  };
  charts: {
    coverage_donut: { name: string; value: number; color: string }[];
    existing_vs_missing: { category: string; matched: number; related: number; missing: number }[];
    skill_priority: { priority: string; count: number }[];
    learning_progress_series: { label: string; actual: number | null; target: number }[];
    before_after: {
      before: number;
      current: number;
      after_projected: number;
      improvement_delta: number;
    };
    skill_categories: { category: string; count: number }[];
  };
  top_missing_skills: GapSkillItem[];
  top_courses: CourseItem[];
  has_resume: boolean;
}

export interface RagCitation {
  chunk_id: string;
  doc_type: string;
  title: string;
  snippet: string;
  score: number;
  metadata?: Record<string, any>;
}

export interface RagMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  citations: RagCitation[];
  retrieval_mode?: string;
  generator_mode?: string;
  latency_ms?: number;
  helpful?: boolean | null;
  created_at: string;
}

export interface RagStatus {
  status: string;
  total_chunks: number;
  global_chunks: number;
  private_user_chunks: number;
  breakdown: Record<string, number>;
  retrieval_mode: string;
  generator_mode: string;
  built_at: string;
  tenant_isolated: boolean;
  target_role: string;
  suggested_prompts: string[];
}
