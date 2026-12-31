from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
    JSON,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    headline = Column(String(200), default="Aspiring Tech Professional")
    target_role = Column(String(120), default="Data Scientist")
    education_summary = Column(String(255), default="")
    experience_level = Column(String(50), default="Student / Fresher")
    is_demo = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    resumes = relationship("ResumeProfile", back_populates="user", cascade="all, delete-orphan")
    skills = relationship("StudentSkill", back_populates="user", cascade="all, delete-orphan")
    jobs = relationship("JobDescription", back_populates="user", cascade="all, delete-orphan")
    recommendations = relationship("Recommendation", back_populates="user", cascade="all, delete-orphan")
    roadmaps = relationship("LearningRoadmap", back_populates="user", cascade="all, delete-orphan")
    progress_items = relationship("LearningProgress", back_populates="user", cascade="all, delete-orphan")
    comparisons = relationship("SkillGapComparison", back_populates="user", cascade="all, delete-orphan")
    bookmarks = relationship("CourseBookmark", back_populates="user", cascade="all, delete-orphan")
    rag_messages = relationship("RagConversationMessage", back_populates="user", cascade="all, delete-orphan")


class SkillCategory(Base):
    __tablename__ = "skill_categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False, index=True)
    slug = Column(String(100), unique=True, nullable=False)
    description = Column(Text, default="")
    color = Column(String(30), default="#38bdf8")

    student_skills = relationship("StudentSkill", back_populates="category_rel")
    required_skills = relationship("RequiredSkill", back_populates="category_rel")


class ResumeProfile(Base):
    __tablename__ = "resume_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=True)  # Private server-side filename only
    file_type = Column(String(20), default="pdf")
    file_size = Column(Integer, default=0)
    raw_text = Column(Text, default="")
    education = Column(JSON, default=list)
    projects = Column(JSON, default=list)
    experience = Column(JSON, default=list)
    extracted_skills = Column(JSON, default=list)
    completeness_score = Column(Float, default=0.0)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)

    user = relationship("User", back_populates="resumes")


class StudentSkill(Base):
    __tablename__ = "student_skills"
    __table_args__ = (
        UniqueConstraint("user_id", "normalized_name", name="uq_user_skill"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(Integer, ForeignKey("skill_categories.id", ondelete="SET NULL"), nullable=True)
    skill_name = Column(String(120), nullable=False)
    normalized_name = Column(String(120), nullable=False, index=True)
    category = Column(String(80), default="Technical")
    skill_type = Column(String(40), default="technical")  # technical | soft | tool | cloud | database | framework | language | ai_ml
    proficiency = Column(String(30), default="Intermediate")  # Beginner | Intermediate | Advanced
    confidence = Column(Float, default=0.85)
    source = Column(String(40), default="resume")  # resume | manual | course_completed
    evidence = Column(Text, default="")
    is_mastered = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="skills")
    category_rel = relationship("SkillCategory", back_populates="student_skills")


class JobDescription(Base):
    __tablename__ = "job_descriptions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    title = Column(String(180), nullable=False)
    role_category = Column(String(120), default="General")
    company = Column(String(120), default="")
    description_text = Column(Text, nullable=False)
    experience_requirements = Column(JSON, default=list)
    education_requirements = Column(JSON, default=list)
    tools_and_technologies = Column(JSON, default=list)
    is_preset = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)

    user = relationship("User", back_populates="jobs")
    required_skills = relationship("RequiredSkill", back_populates="job", cascade="all, delete-orphan")
    comparisons = relationship("SkillGapComparison", back_populates="job", cascade="all, delete-orphan")


class RequiredSkill(Base):
    __tablename__ = "required_skills"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("job_descriptions.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(Integer, ForeignKey("skill_categories.id", ondelete="SET NULL"), nullable=True)
    skill_name = Column(String(120), nullable=False)
    normalized_name = Column(String(120), nullable=False, index=True)
    category = Column(String(80), default="Technical")
    requirement_type = Column(String(40), default="required")  # required | optional | soft | tool
    importance = Column(String(20), default="High")  # Critical | High | Medium | Low
    weight = Column(Float, default=1.0)

    job = relationship("JobDescription", back_populates="required_skills")
    category_rel = relationship("SkillCategory", back_populates="required_skills")


class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False, unique=True)
    provider = Column(String(100), nullable=False, index=True)
    url = Column(String(500), nullable=False)
    description = Column(Text, default="")
    level = Column(String(40), default="Beginner")  # Beginner | Intermediate | Advanced
    duration_hours = Column(Float, default=10.0)
    price_category = Column(String(40), default="Free")  # Free | Free Audit | Paid | Subscription
    rating = Column(Float, default=4.7)
    primary_category = Column(String(80), default="Data Science")
    created_at = Column(DateTime, default=utcnow)

    skills = relationship("CourseSkill", back_populates="course", cascade="all, delete-orphan")
    recommendations = relationship("Recommendation", back_populates="course", cascade="all, delete-orphan")
    progress_items = relationship("LearningProgress", back_populates="course", cascade="all, delete-orphan")
    bookmarks = relationship("CourseBookmark", back_populates="course", cascade="all, delete-orphan")


class CourseSkill(Base):
    __tablename__ = "course_skills"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_name = Column(String(120), nullable=False)
    normalized_name = Column(String(120), nullable=False, index=True)
    coverage_depth = Column(Float, default=1.0)  # 0.1 - 1.0

    course = relationship("Course", back_populates="skills")


class SkillGapComparison(Base):
    __tablename__ = "skill_gap_comparisons"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("job_descriptions.id", ondelete="CASCADE"), nullable=False, index=True)
    matching_percentage = Column(Float, default=0.0)
    readiness_score = Column(Float, default=0.0)
    required_coverage = Column(Float, default=0.0)
    matched_count = Column(Integer, default=0)
    related_count = Column(Integer, default=0)
    missing_count = Column(Integer, default=0)
    hours_saved = Column(Float, default=0.0)
    engine_mode = Column(String(50), default="tfidf_ontology")
    details = Column(JSON, default=dict)
    created_at = Column(DateTime, default=utcnow)

    user = relationship("User", back_populates="comparisons")
    job = relationship("JobDescription", back_populates="comparisons")


class Recommendation(Base):
    __tablename__ = "recommendations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("job_descriptions.id", ondelete="CASCADE"), nullable=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    relevance_score = Column(Float, default=0.0)
    learning_priority = Column(String(30), default="High")
    missing_skills_covered = Column(JSON, default=list)
    overlap_skills = Column(JSON, default=list)
    reason = Column(Text, default="")
    created_at = Column(DateTime, default=utcnow)

    user = relationship("User", back_populates="recommendations")
    course = relationship("Course", back_populates="recommendations")


class LearningRoadmap(Base):
    __tablename__ = "learning_roadmaps"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("job_descriptions.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(200), nullable=False)
    target_role = Column(String(120), default="")
    total_weeks = Column(Integer, default=4)
    total_hours = Column(Float, default=0.0)
    hours_per_week = Column(Float, default=10.0)
    baseline_readiness = Column(Float, default=0.0)
    projected_readiness = Column(Float, default=0.0)
    weeks = Column(JSON, default=list)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="roadmaps")


class LearningProgress(Base):
    __tablename__ = "learning_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "course_id", name="uq_user_course_progress"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(30), default="not_started")  # not_started | in_progress | completed
    progress_percent = Column(Float, default=0.0)
    skills_acquired = Column(JSON, default=list)
    hours_spent = Column(Float, default=0.0)
    completed_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="progress_items")
    course = relationship("Course", back_populates="progress_items")


class CourseBookmark(Base):
    __tablename__ = "course_bookmarks"
    __table_args__ = (
        UniqueConstraint("user_id", "course_id", name="uq_user_course_bookmark"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime, default=utcnow)

    user = relationship("User", back_populates="bookmarks")
    course = relationship("Course", back_populates="bookmarks")


class RagConversationMessage(Base):
    __tablename__ = "rag_messages"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    citations = Column(JSON, default=list)
    retrieval_mode = Column(String(60), default="hybrid_tfidf_rrf")
    generator_mode = Column(String(40), default="grounded_local")
    latency_ms = Column(Integer, default=0)
    helpful = Column(Boolean, nullable=True)  # None | True | False
    created_at = Column(DateTime, default=utcnow)

    user = relationship("User", back_populates="rag_messages")
