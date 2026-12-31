from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    target_role: Optional[str] = "Data Scientist"
    headline: Optional[str] = "Aspiring Tech Professional"


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    headline: Optional[str] = Field(None, max_length=200)
    target_role: Optional[str] = Field(None, max_length=120)
    education_summary: Optional[str] = Field(None, max_length=255)
    experience_level: Optional[str] = Field(None, max_length=50)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    headline: str
    target_role: str
    education_summary: str
    experience_level: str
    is_demo: bool
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Skills ---
class SkillCreate(BaseModel):
    skill_name: str = Field(..., min_length=1, max_length=120)
    category: Optional[str] = None
    skill_type: Optional[str] = "technical"
    proficiency: str = Field("Intermediate", pattern="^(Beginner|Intermediate|Advanced)$")
    confidence: Optional[float] = Field(0.95, ge=0.0, le=1.0)
    evidence: Optional[str] = ""
    is_mastered: Optional[bool] = False


class SkillUpdate(BaseModel):
    skill_name: Optional[str] = Field(None, min_length=1, max_length=120)
    category: Optional[str] = None
    skill_type: Optional[str] = None
    proficiency: Optional[str] = Field(None, pattern="^(Beginner|Intermediate|Advanced)$")
    evidence: Optional[str] = None
    is_mastered: Optional[bool] = None


class SkillOut(BaseModel):
    id: int
    skill_name: str
    normalized_name: str
    category: str
    skill_type: str
    proficiency: str
    confidence: float
    source: str
    evidence: str
    is_mastered: bool
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Resume ---
class ResumeAnalyzeRequest(BaseModel):
    text: Optional[str] = None
    resume_id: Optional[int] = None
    save_skills: bool = True


class ResumeProfileOut(BaseModel):
    id: int
    filename: str
    file_type: str
    file_size: int
    raw_text: str
    education: list[str]
    projects: list[str]
    experience: list[str]
    extracted_skills: list[dict[str, Any]]
    completeness_score: float
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


# --- Jobs ---
class JobAnalyzeRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    description_text: Optional[str] = None
    role_category: Optional[str] = None
    company: Optional[str] = ""
    preset_role: Optional[str] = None
    save_job: bool = True


class RequiredSkillUpdate(BaseModel):
    skill_name: str = Field(..., min_length=1, max_length=120)
    requirement_type: str = Field("required", pattern="^(required|optional|soft|tool)$")
    importance: str = Field("High", pattern="^(Critical|High|Medium|Low)$")


class RequiredSkillOut(BaseModel):
    id: int
    skill_name: str
    normalized_name: str
    category: str
    requirement_type: str
    importance: str
    weight: float

    class Config:
        from_attributes = True


class JobDescriptionOut(BaseModel):
    id: int
    title: str
    role_category: str
    company: str
    description_text: str
    experience_requirements: list[str]
    education_requirements: list[str]
    tools_and_technologies: list[str]
    is_preset: bool
    is_active: bool
    required_skills: list[RequiredSkillOut] = []
    created_at: datetime

    class Config:
        from_attributes = True


# --- Skill Gap Comparison ---
class SkillCompareRequest(BaseModel):
    job_id: Optional[int] = None
    preset_role: Optional[str] = None
    custom_job_title: Optional[str] = None
    custom_job_text: Optional[str] = None
    custom_student_skills: Optional[list[str]] = None


# --- Courses ---
class CourseOut(BaseModel):
    id: int
    title: str
    provider: str
    url: str
    description: str
    level: str
    duration_hours: float
    price_category: str
    rating: float
    primary_category: str
    skills_taught: list[str] = []
    relevance_score: Optional[float] = None
    missing_skills_covered: list[str] = []
    overlap_skills: list[str] = []
    learning_priority: Optional[str] = None
    reason: Optional[str] = None
    is_bookmarked: bool = False
    progress_status: str = "not_started"
    progress_percent: float = 0.0


# --- Roadmap ---
class RoadmapGenerateRequest(BaseModel):
    job_id: Optional[int] = None
    hours_per_week: float = Field(10.0, ge=2.0, le=50.0)
    target_weeks: Optional[int] = Field(None, ge=1, le=24)
    focus_priorities: Optional[list[str]] = None


# --- Progress ---
class ProgressUpdateRequest(BaseModel):
    course_id: int
    status: str = Field(..., pattern="^(not_started|in_progress|completed)$")
    progress_percent: Optional[float] = Field(None, ge=0.0, le=100.0)
    hours_spent: Optional[float] = Field(None, ge=0.0, le=500.0)
    add_skills_to_profile: bool = True
