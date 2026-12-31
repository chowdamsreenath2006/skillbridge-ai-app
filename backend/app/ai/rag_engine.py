"""
Hybrid Retrieval-Augmented Generation (RAG) Engine for SkillBridge AI.

Architecture:
- Document Chunking: Splits global knowledge (ontology skills, courses catalog, preset JDs)
  and private user knowledge (resume sections, student skills, custom JDs, live gap report,
  active roadmap) into clean, metadata-rich retrievable chunks.
- Strict Tenant Isolation: User-private chunks are strictly scoped by `user_id` so one
  student can never retrieve another student's resume or profile data.
- Hybrid Retrieval + Reciprocal Rank Fusion (RRF):
    1. Word n-gram TF-IDF cosine similarity (with ontology acronym/synonym query expansion)
    2. Character n-gram TF-IDF cosine similarity (typo & abbreviation robustness: k8s, reactjs, ml)
    3. Optional Sentence Transformers dense retrieval (when ENABLE_SENTENCE_TRANSFORMERS=true)
- Grounded Synthesis:
    - Default: 100% local, zero-hallucination structured synthesizer with inline [1], [2] citations
    - Optional: Connects to local Ollama, OpenAI, or Gemini when configured in .env
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import httpx
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy.orm import Session

from app.ai.matcher import _get_st_model
from app.ai.ontology import get_ontology
from app.ai.recommender import recommend_courses
from app.config import settings
from app.models.entities import (
    Course,
    JobDescription,
    LearningProgress,
    LearningRoadmap,
    ResumeProfile,
    StudentSkill,
    User,
)
from app.services.analytics_service import compute_live_comparison, get_active_job_for_user
from app.services.seed_service import serialize_course


@dataclass
class RagChunk:
    chunk_id: str
    doc_type: str  # resume | student_skill | job_role | course | skill_ontology | gap_analysis | roadmap
    title: str
    text: str
    metadata: dict[str, Any] = field(default_factory=dict)
    user_id: int | None = None  # None = shared global knowledge base


def _chunk_text(text: str, max_chars: int = 520, overlap: int = 80) -> list[str]:
    clean = re.sub(r"\s+", " ", (text or "").strip())
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]
    chunks: list[str] = []
    start = 0
    while start < len(clean):
        end = min(len(clean), start + max_chars)
        if end < len(clean):
            # Prefer breaking cleanly on sentence or space boundary
            boundary = max(clean.rfind(". ", start, end), clean.rfind(" ", start, end))
            if boundary > start + max_chars // 2:
                end = boundary + 1
        part = clean[start:end].strip()
        if part:
            chunks.append(part)
        if end >= len(clean):
            break
        start = max(start + 1, end - overlap)
    return chunks


def _expand_query(query: str) -> str:
    """Expand acronyms/synonyms from the curated skill ontology for stronger recall."""
    ontology = get_ontology()
    additions: list[str] = []
    tokens = re.findall(r"[A-Za-z0-9+#.\-]+", query.lower())
    for tok in tokens:
        if tok in ontology.synonym_to_canonical:
            canon = ontology.synonym_to_canonical[tok]
            if canon.lower() not in query.lower() and canon not in additions:
                additions.append(canon)
    # Boundary-safe phrase expansion so short aliases like "ai" never match inside "containers"
    q_low = query.lower()
    for alias, canon in ontology.get_all_patterns():
        al = alias.lower()
        if len(al) >= 2 and re.search(rf"(?<![a-z0-9]){re.escape(al)}(?![a-z0-9])", q_low):
            if canon.lower() not in q_low and canon not in additions:
                additions.append(canon)
                if len(additions) >= 6:
                    break
    return f"{query} {' '.join(additions)}".strip()


class HybridVectorIndex:
    """In-memory hybrid TF-IDF (word + char) + optional SentenceTransformer index."""

    def __init__(self, chunks: list[RagChunk]) -> None:
        self.chunks = chunks
        self.built_at = datetime.now(timezone.utc).isoformat()
        self.corpus = [f"{c.title}. {c.text}" for c in chunks]
        self.word_vec: TfidfVectorizer | None = None
        self.word_mat = None
        self.char_vec: TfidfVectorizer | None = None
        self.char_mat = None
        self.dense_mat = None
        self.st_model = _get_st_model()

        if self.corpus:
            self.word_vec = TfidfVectorizer(
                ngram_range=(1, 2),
                stop_words="english",
                sublinear_tf=True,
                max_features=12000,
            )
            self.word_mat = self.word_vec.fit_transform(self.corpus)

            self.char_vec = TfidfVectorizer(
                analyzer="char_wb",
                ngram_range=(3, 5),
                sublinear_tf=True,
                max_features=15000,
            )
            self.char_mat = self.char_vec.fit_transform(self.corpus)

            if self.st_model is not None:
                try:
                    self.dense_mat = self.st_model.encode(self.corpus, normalize_embeddings=True)
                except Exception:
                    self.dense_mat = None

    @property
    def retrieval_mode(self) -> str:
        return "hybrid_dense_tfidf_rrf" if self.dense_mat is not None else "hybrid_tfidf_rrf"

    def search(
        self,
        query: str,
        top_k: int = 6,
        doc_types: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        if not self.chunks or not query.strip():
            return []

        expanded = _expand_query(query)
        n = len(self.chunks)

        # Compute word similarity
        w_scores = (
            cosine_similarity(self.word_vec.transform([expanded]), self.word_mat)[0]
            if self.word_vec is not None
            else np.zeros(n)
        )
        # Compute char similarity (resilient to abbreviations & typos)
        c_scores = (
            cosine_similarity(self.char_vec.transform([expanded]), self.char_mat)[0]
            if self.char_vec is not None
            else np.zeros(n)
        )
        # Optional dense semantic similarity
        d_scores = None
        if self.st_model is not None and self.dense_mat is not None:
            q_emb = self.st_model.encode([expanded], normalize_embeddings=True)[0]
            d_scores = np.dot(self.dense_mat, q_emb)

        # Reciprocal Rank Fusion (k=40) across active retrieval channels
        rrf_k = 40.0
        rrf_scores = np.zeros(n, dtype=float)

        w_rank = np.argsort(-w_scores)
        c_rank = np.argsort(-c_scores)
        for rank_idx, doc_idx in enumerate(w_rank):
            if w_scores[doc_idx] > 0:
                rrf_scores[doc_idx] += 1.2 / (rrf_k + rank_idx + 1)
        for rank_idx, doc_idx in enumerate(c_rank):
            if c_scores[doc_idx] > 0:
                rrf_scores[doc_idx] += 0.9 / (rrf_k + rank_idx + 1)
        if d_scores is not None:
            d_rank = np.argsort(-d_scores)
            for rank_idx, doc_idx in enumerate(d_rank):
                if d_scores[doc_idx] > 0:
                    rrf_scores[doc_idx] += 1.6 / (rrf_k + rank_idx + 1)

        # Intent-aware lightweight type boost
        q_low = query.lower()
        type_boosts: dict[str, float] = {}
        if any(k in q_low for k in ("resume", "cv", "project", "education", "experience", "my background")):
            type_boosts["resume"] = 1.25
        if any(k in q_low for k in ("course", "learn", "study", "free", "coursera", "kaggle", "udemy", "edx", "cert")):
            type_boosts["course"] = 1.3
        if any(k in q_low for k in ("missing", "gap", "weak", "lack", "priority", "critical", "readiness", "why")):
            type_boosts["gap_analysis"] = 1.3
        if any(k in q_low for k in ("roadmap", "week", "plan", "schedule", "timeline", "milestone", "hours")):
            type_boosts["roadmap"] = 1.3
        if any(k in q_low for k in ("job", "role", "requirement", "posting", "salary", "qualif")):
            type_boosts["job_role"] = 1.15
        if any(k in q_low for k in ("my skill", "know", "mastered", "proficiency")):
            type_boosts["student_skill"] = 1.2

        # Normalize score to intuitive 0..100 display confidence
        max_rrf = float(np.max(rrf_scores)) if np.max(rrf_scores) > 0 else 1.0
        allowed = set(doc_types) if doc_types else None

        candidates: list[dict[str, Any]] = []
        for idx, chunk in enumerate(self.chunks):
            if allowed and chunk.doc_type not in allowed:
                continue
            raw_rrf = float(rrf_scores[idx])
            if raw_rrf <= 0 and float(w_scores[idx]) <= 0 and float(c_scores[idx]) <= 0:
                continue
            boosted = raw_rrf * type_boosts.get(chunk.doc_type, 1.0)
            combined_sim = max(float(w_scores[idx]), float(c_scores[idx]))
            if d_scores is not None:
                combined_sim = max(combined_sim, float(d_scores[idx]))
            display_score = round(min(99.0, max(12.0, (boosted / max_rrf) * 72.0 + combined_sim * 32.0)), 1)
            candidates.append({
                "chunk_id": chunk.chunk_id,
                "doc_type": chunk.doc_type,
                "title": chunk.title,
                "snippet": chunk.text,
                "score": display_score,
                "metadata": chunk.metadata,
            })

        candidates.sort(key=lambda x: -x["score"])
        return candidates[:top_k]


def _build_global_chunks(db: Session) -> list[RagChunk]:
    ontology = get_ontology()
    chunks: list[RagChunk] = []

    # 1. Skill ontology knowledge
    for name, entry in ontology.skills.items():
        syns = ", ".join(entry.get("synonyms", [])) or "none"
        rels = ", ".join(entry.get("related", [])) or "none"
        chunks.append(RagChunk(
            chunk_id=f"ont_{ontology.normalize_key(name).replace(' ', '_')}",
            doc_type="skill_ontology",
            title=f"Skill: {name} ({entry['category']})",
            text=(
                f"{name} is a {entry['type']} skill in {entry['category']}. "
                f"{entry.get('description', '')} Equivalent terms/synonyms: {syns}. "
                f"Related bridgeable skills: {rels}."
            ),
            metadata={"skill_name": name, "category": entry["category"], "type": entry["type"]},
        ))

    # 2. Curated Course Catalog
    for c in db.query(Course).all():
        skills = [cs.skill_name for cs in c.skills]
        chunks.append(RagChunk(
            chunk_id=f"course_{c.id}",
            doc_type="course",
            title=f"{c.title} ({c.provider})",
            text=(
                f"Course '{c.title}' offered by {c.provider}. Level: {c.level}. "
                f"Duration: {c.duration_hours} hours. Price: {c.price_category}. Rating: {c.rating}/5. "
                f"Category: {c.primary_category}. Skills taught: {', '.join(skills)}. "
                f"Description: {c.description}"
            ),
            metadata={
                "course_id": c.id,
                "provider": c.provider,
                "url": c.url,
                "level": c.level,
                "price_category": c.price_category,
                "duration_hours": c.duration_hours,
                "rating": c.rating,
                "skills": skills,
            },
        ))

    # 3. Preset Job Role Benchmarks
    for job in db.query(JobDescription).filter(JobDescription.is_preset == True).all():
        req = [rs.skill_name for rs in job.required_skills if rs.requirement_type == "required"]
        opt = [rs.skill_name for rs in job.required_skills if rs.requirement_type == "optional"]
        soft = [rs.skill_name for rs in job.required_skills if rs.requirement_type == "soft"]
        chunks.append(RagChunk(
            chunk_id=f"preset_job_{job.id}",
            doc_type="job_role",
            title=f"Role Benchmark: {job.title}",
            text=(
                f"Target career role: {job.title}. Required skills: {', '.join(req)}. "
                f"Optional skills: {', '.join(opt)}. Soft skills: {', '.join(soft)}. "
                f"Tools: {', '.join(job.tools_and_technologies or [])}. "
                f"Experience: {' '.join(job.experience_requirements or [])}. "
                f"Education: {' '.join(job.education_requirements or [])}. "
                f"Overview: {job.description_text}"
            ),
            metadata={"job_id": job.id, "role": job.title, "is_preset": True},
        ))

    return chunks


def _build_user_chunks(db: Session, user: User) -> tuple[list[RagChunk], dict[str, Any]]:
    chunks: list[RagChunk] = []

    # 1. Active Resume Profile (chunked cleanly by section)
    resume = (
        db.query(ResumeProfile)
        .filter(ResumeProfile.user_id == user.id, ResumeProfile.is_active == True)
        .order_by(ResumeProfile.created_at.desc())
        .first()
    )
    if resume:
        if resume.education:
            chunks.append(RagChunk(
                chunk_id=f"u{user.id}_resume_edu",
                doc_type="resume",
                title=f"Your Resume — Education ({resume.filename})",
                text="Education background from resume: " + " | ".join(resume.education),
                metadata={"resume_id": resume.id, "section": "education", "filename": resume.filename},
                user_id=user.id,
            ))
        if resume.projects:
            for i, part in enumerate(_chunk_text(" | ".join(resume.projects), max_chars=480)):
                chunks.append(RagChunk(
                    chunk_id=f"u{user.id}_resume_proj_{i}",
                    doc_type="resume",
                    title=f"Your Resume — Projects (Part {i + 1})",
                    text=f"Projects from your resume: {part}",
                    metadata={"resume_id": resume.id, "section": "projects", "filename": resume.filename},
                    user_id=user.id,
                ))
        if resume.experience:
            for i, part in enumerate(_chunk_text(" | ".join(resume.experience), max_chars=480)):
                chunks.append(RagChunk(
                    chunk_id=f"u{user.id}_resume_exp_{i}",
                    doc_type="resume",
                    title=f"Your Resume — Experience (Part {i + 1})",
                    text=f"Work/internship experience from your resume: {part}",
                    metadata={"resume_id": resume.id, "section": "experience", "filename": resume.filename},
                    user_id=user.id,
                ))
        chunks.append(RagChunk(
            chunk_id=f"u{user.id}_resume_meta",
            doc_type="resume",
            title=f"Your Resume Summary ({resume.filename})",
            text=(
                f"Active resume file '{resume.filename}' has completeness score {resume.completeness_score}% "
                f"with {len(resume.extracted_skills or [])} extracted skills."
            ),
            metadata={"resume_id": resume.id, "completeness": resume.completeness_score},
            user_id=user.id,
        ))

    # 2. Student Saved Skills
    skills = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    if skills:
        by_cat: dict[str, list[StudentSkill]] = {}
        for sk in skills:
            by_cat.setdefault(sk.category, []).append(sk)
        for cat, sk_list in by_cat.items():
            details = [
                f"{s.skill_name} ({s.proficiency}{', mastered' if s.is_mastered else ''}"
                f"{f', evidence: {s.evidence[:90]}' if s.evidence else ''})"
                for s in sk_list
            ]
            chunks.append(RagChunk(
                chunk_id=f"u{user.id}_skills_{cat.lower().replace(' ', '_')}",
                doc_type="student_skill",
                title=f"Your Skills — {cat}",
                text=f"Saved student skills in {cat}: {'; '.join(details)}.",
                metadata={"category": cat, "count": len(sk_list)},
                user_id=user.id,
            ))

    # 3. Custom User Job Descriptions
    for job in db.query(JobDescription).filter(JobDescription.user_id == user.id, JobDescription.is_preset == False).all():
        req = [rs.skill_name for rs in job.required_skills]
        chunks.append(RagChunk(
            chunk_id=f"u{user.id}_job_{job.id}",
            doc_type="job_role",
            title=f"Custom Job: {job.title}" + (f" at {job.company}" if job.company else ""),
            text=(
                f"Custom saved job posting '{job.title}' ({job.company}). "
                f"Extracted requirements: {', '.join(req)}. {job.description_text[:400]}"
            ),
            metadata={"job_id": job.id, "role": job.title, "is_preset": False},
            user_id=user.id,
        ))

    # 4. Live Skill Gap Comparison Findings
    active_job = get_active_job_for_user(db, user)
    comparison = compute_live_comparison(db, user, active_job) if active_job else None
    all_courses = [serialize_course(c) for c in db.query(Course).all()]
    recs = (
        recommend_courses(
            all_courses,
            comparison["matched_skills"],
            comparison["related_skills"],
            comparison["missing_skills"],
            max_results=8,
        )
        if comparison
        else []
    )
    if comparison:
        matched_names = [s["skill_name"] for s in comparison["matched_skills"]]
        related_pairs = [f"{s['related_to']} -> {s['skill_name']}" for s in comparison["related_skills"]]
        missing_details = [f"{s['skill_name']} [{s['priority']}]" for s in comparison["missing_skills"]]
        chunks.append(RagChunk(
            chunk_id=f"u{user.id}_gap_summary",
            doc_type="gap_analysis",
            title=f"Your Live Gap Analysis — {comparison['job_title']}",
            text=(
                f"Target role: {comparison['job_title']}. Job readiness score: {comparison['readiness_score']}%. "
                f"Skill match rate: {comparison['matching_percentage']}%. Required coverage: {comparison['required_coverage']}%. "
                f"Estimated study hours saved by skipping known skills: {comparison['hours_saved']} hours. "
                f"Matched skills ({len(matched_names)}): {', '.join(matched_names)}. "
                f"Related bridgeable skills ({len(related_pairs)}): {', '.join(related_pairs)}. "
                f"Missing prioritized skills ({len(missing_details)}): {', '.join(missing_details)}."
            ),
            metadata={
                "role": comparison["job_title"],
                "readiness": comparison["readiness_score"],
                "missing_count": comparison["missing_count"],
                "hours_saved": comparison["hours_saved"],
            },
            user_id=user.id,
        ))
        for ms in comparison["missing_skills"]:
            chunks.append(RagChunk(
                chunk_id=f"u{user.id}_gap_missing_{ms['skill_name'].lower().replace(' ', '_')}",
                doc_type="gap_analysis",
                title=f"Missing Skill Gap: {ms['skill_name']} ({ms['priority']})",
                text=(
                    f"Missing skill '{ms['skill_name']}' for target role {comparison['job_title']}. "
                    f"Priority: {ms['priority']}. Category: {ms['category']}. "
                    f"Requirement type: {ms['requirement_type']}. Why it matters: {ms['explanation']}"
                ),
                metadata={"skill_name": ms["skill_name"], "priority": ms["priority"], "role": comparison["job_title"]},
                user_id=user.id,
            ))

    # 5. Active Learning Roadmap Weeks
    roadmap = (
        db.query(LearningRoadmap)
        .filter(LearningRoadmap.user_id == user.id, LearningRoadmap.is_active == True)
        .order_by(LearningRoadmap.created_at.desc())
        .first()
    )
    completed_ids = {
        p.course_id
        for p in db.query(LearningProgress)
        .filter(LearningProgress.user_id == user.id, LearningProgress.status == "completed")
        .all()
    }
    if roadmap:
        chunks.append(RagChunk(
            chunk_id=f"u{user.id}_roadmap_overview",
            doc_type="roadmap",
            title=f"Roadmap Overview: {roadmap.title}",
            text=(
                f"Active roadmap '{roadmap.title}' for {roadmap.target_role}: "
                f"{roadmap.total_hours} total hours across {roadmap.total_weeks} weeks at {roadmap.hours_per_week} hrs/week. "
                f"Readiness projection: {roadmap.baseline_readiness}% before learning -> {roadmap.projected_readiness}% after learning."
            ),
            metadata={"roadmap_id": roadmap.id, "total_hours": roadmap.total_hours, "total_weeks": roadmap.total_weeks},
            user_id=user.id,
        ))
        for w in roadmap.weeks or []:
            c_titles = [
                f"{c.get('title')} ({c.get('provider')}, {c.get('duration_hours')}h, {'done' if c.get('course_id') in completed_ids else 'pending'})"
                for c in w.get("courses", [])
            ]
            chunks.append(RagChunk(
                chunk_id=f"u{user.id}_roadmap_w{w.get('week')}",
                doc_type="roadmap",
                title=f"Roadmap Week {w.get('week')}: {w.get('title')}",
                text=(
                    f"Week {w.get('week')} ({w.get('estimated_hours')} hours) focuses on {', '.join(w.get('focus_skills', []))}. "
                    f"Milestone: {w.get('milestone')}. Courses: {'; '.join(c_titles) or 'Capstone practice'}. "
                    f"Goals: {' '.join(w.get('goals', []))}"
                ),
                metadata={"week": w.get("week"), "estimated_hours": w.get("estimated_hours")},
                user_id=user.id,
            ))

    context_snapshot = {
        "user_name": user.full_name,
        "target_role": active_job.title if active_job else user.target_role,
        "has_resume": resume is not None,
        "skills_count": len(skills),
        "comparison": comparison,
        "recommended_courses": recs,
        "roadmap": roadmap,
        "completed_course_ids": completed_ids,
    }
    return chunks, context_snapshot


def build_user_rag_index(db: Session, user: User) -> tuple[HybridVectorIndex, dict[str, Any], dict[str, int]]:
    global_chunks = _build_global_chunks(db)
    user_chunks, context_snapshot = _build_user_chunks(db, user)
    all_chunks = user_chunks + global_chunks

    breakdown: dict[str, int] = {}
    for ch in all_chunks:
        breakdown[ch.doc_type] = breakdown.get(ch.doc_type, 0) + 1

    index = HybridVectorIndex(all_chunks)
    return index, context_snapshot, breakdown


def get_suggested_prompts(context: dict[str, Any]) -> list[str]:
    role = context.get("target_role") or "Data Scientist"
    comp = context.get("comparison")
    missing = [s["skill_name"] for s in (comp["missing_skills"] if comp else [])]
    prompts = [
        f"Summarize my readiness and biggest skill gaps for {role}",
        f"Which free courses cover my missing skills without repeating what I know?",
        f"Audit my resume projects and suggest improvements for {role}",
        "Walk me through my personalized weekly learning roadmap",
    ]
    if missing:
        prompts.insert(0, f"Why is {missing[0]} important for {role}, and how should I learn it?")
    return prompts[:5]


def _try_external_llm(question: str, citations: list[dict[str, Any]], context: dict[str, Any]) -> tuple[str | None, str]:
    """Optional external LLM synthesis if user configured LLM_PROVIDER in .env."""
    provider = settings.LLM_PROVIDER
    if provider == "local":
        return None, "grounded_local"

    context_blocks = "\n\n".join(
        f"[{i}] ({c['doc_type']}) {c['title']}:\n{c['snippet']}"
        for i, c in enumerate(citations, start=1)
    )
    system_prompt = (
        "You are SkillBridge AI Copilot, a concise, professional career coach. "
        "Answer ONLY using the provided retrieved context below. Cite sources inline as [1], [2], etc. "
        "If information is missing from context, say so honestly. Never invent course URLs or fake metrics."
    )
    user_prompt = f"Student: {context['user_name']} | Target Role: {context['target_role']}\n\nRetrieved Context:\n{context_blocks}\n\nQuestion: {question}"

    try:
        if provider == "ollama":
            model = settings.LLM_MODEL or "llama3.2"
            res = httpx.post(
                f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat",
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "stream": False,
                },
                timeout=18.0,
            )
            if res.status_code == 200:
                text = res.json().get("message", {}).get("content", "").strip()
                if text:
                    return text, f"ollama:{model}"

        elif provider == "openai" and settings.LLM_API_KEY:
            model = settings.LLM_MODEL or "gpt-4o-mini"
            res = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.LLM_API_KEY}"},
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": 0.2,
                },
                timeout=18.0,
            )
            if res.status_code == 200:
                text = res.json()["choices"][0]["message"]["content"].strip()
                if text:
                    return text, f"openai:{model}"

        elif provider == "gemini" and settings.LLM_API_KEY:
            model = settings.LLM_MODEL or "gemini-2.0-flash"
            res = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={settings.LLM_API_KEY}",
                json={
                    "contents": [
                        {"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}
                    ]
                },
                timeout=18.0,
            )
            if res.status_code == 200:
                parts = res.json()["candidates"][0]["content"]["parts"]
                text = "".join(p.get("text", "") for p in parts).strip()
                if text:
                    return text, f"gemini:{model}"
    except Exception:
        pass

    return None, "grounded_local"


def _synthesize_local_answer(
    question: str,
    citations: list[dict[str, Any]],
    context: dict[str, Any],
) -> str:
    """
    Deterministic, grounded, citation-backed RAG synthesizer that runs 100% locally.
    Builds rich career guidance strictly from retrieved knowledge chunks & live DB context.
    """
    q = question.lower()
    comp = context.get("comparison")
    recs = context.get("recommended_courses", [])
    roadmap = context.get("roadmap")
    role = context.get("target_role") or "your target role"

    cite_idx_by_type: dict[str, list[int]] = {}
    for i, c in enumerate(citations, start=1):
        cite_idx_by_type.setdefault(c["doc_type"], []).append(i)

    def ref(indices: list[int] | None, fallback: int = 1) -> str:
        if not indices:
            return f"[{min(fallback, max(1, len(citations)))}]" if citations else ""
        return " ".join(f"[{i}]" for i in indices[:2])

    # Intent 1: Specific skill explanation / "why" question
    if comp:
        mentioned_missing = [
            s for s in comp["missing_skills"] if s["skill_name"].lower() in q
        ]
        if mentioned_missing:
            ms = mentioned_missing[0]
            matching_courses = [
                c for c in recs
                if ms["skill_name"] in c.get("missing_skills_covered", [])
            ][:3]
            lines = [
                f"### Why **{ms['skill_name']}** Matters for {role} {ref(cite_idx_by_type.get('gap_analysis'))}",
                f"- **Priority:** `{ms['priority']}` | **Category:** {ms['category']} | **Type:** {ms['requirement_type']}",
                f"- **Gap Rationale:** {ms['explanation']}",
                "",
                "### Best Courses to Close This Gap (Zero Repetition)",
            ]
            if matching_courses:
                for c in matching_courses:
                    lines.append(
                        f"- **{c['title']}** ({c['provider']}) — {c['duration_hours']}h • {c['price_category']} • "
                        f"*{c['relevance_score']}% match* — covers {', '.join(c['missing_skills_covered'])}"
                    )
            else:
                lines.append(f"- No single short course matched directly; inspect the Full Catalog filtered by `{ms['category']}`.")
            lines.append("")
            lines.append(f"Closing **{ms['skill_name']}** directly strengthens your **{comp['readiness_score']}%** readiness toward **{role}**.")
            return "\n".join(lines)

    # Intent 2: Free / course recommendation inquiry
    if any(k in q for k in ("course", "free", "learn", "study", "coursera", "kaggle", "udemy", "edx")):
        wants_free = "free" in q
        selected = [
            c for c in recs
            if (not wants_free or "free" in c["price_category"].lower())
        ][:5]
        header = "### Recommended Free Gap-Closing Courses" if wants_free else "### Top Personalized Course Recommendations"
        lines = [
            f"{header} {ref(cite_idx_by_type.get('course'))}",
        ]
        if comp:
            lines.append(
                f"Filtered against your **{(comp['matched_count'])} matched skills** to avoid redundant content "
                f"(saving an estimated **{comp['hours_saved']} study hours**) {ref(cite_idx_by_type.get('gap_analysis'))}."
            )
        lines.append("")
        if selected:
            for c in selected:
                lines.append(
                    f"- **{c['title']}** — {c['provider']} | {c['duration_hours']} hrs | {c['level']} | "
                    f"**{c['price_category']}** | Relevance: **{c['relevance_score']}%**\n"
                    f"  - *Fills gaps:* {', '.join(c['missing_skills_covered']) or 'Deepens related skills'}"
                )
        else:
            lines.append("- No free courses matched your exact filter. Switch to All Pricing on the Courses page.")
        return "\n".join(lines)

    # Intent 3: Roadmap / weekly plan / timeline
    if any(k in q for k in ("roadmap", "week", "schedule", "plan", "timeline", "milestone")):
        if not roadmap:
            return "No active roadmap found yet. Open **Learning Roadmap** and click **Regenerate** to generate a tailored weekly schedule."
        lines = [
            f"### Your Personalized **{role}** Roadmap {ref(cite_idx_by_type.get('roadmap'))}",
            f"- **Total Effort:** **{roadmap.total_hours} hrs** across **{roadmap.total_weeks} weeks** ({roadmap.hours_per_week} hrs/week)",
            f"- **Readiness Impact:** **{roadmap.baseline_readiness}%** (Before) → **{roadmap.projected_readiness}%** (Projected After)",
            "",
        ]
        for w in roadmap.weeks or []:
            courses_str = ", ".join(f"{c.get('title')} ({c.get('duration_hours')}h)" for c in w.get("courses", []))
            lines.append(
                f"- **Week {w.get('week')}: {w.get('title')}** (~{w.get('estimated_hours')} hrs)\n"
                f"  - *Focus:* {', '.join(w.get('focus_skills', [])[:4])}\n"
                f"  - *Courses:* {courses_str or 'Applied capstone practice'}"
            )
        return "\n".join(lines)

    # Intent 4: Resume audit / projects / experience
    if any(k in q for k in ("resume", "cv", "project", "education", "experience", "audit")):
        resume_chunks = [c for c in citations if c["doc_type"] == "resume"]
        missing_top = [s["skill_name"] for s in (comp["missing_skills"][:4] if comp else [])]
        lines = [
            f"### Resume Audit for **{role}** {ref(cite_idx_by_type.get('resume'))}",
        ]
        if resume_chunks:
            for ch in resume_chunks[:3]:
                lines.append(f"- **{ch['title']}:** {ch['snippet'][:240]}{'...' if len(ch['snippet']) > 240 else ''}")
        else:
            lines.append("- No uploaded resume chunks were found. Upload a PDF or DOCX on **Resume Analyzer** to ground personalized edits.")
        if missing_top:
            lines.extend([
                "",
                "### Highest-Impact Additions to Stand Out",
                f"- Build or document 1–2 measurable projects featuring **{', '.join(missing_top)}**.",
                "- Add quantified outcomes (accuracy, latency, hours saved, rows processed) under every project bullet.",
                "- Mirror exact job terminology only for skills you have genuinely practiced.",
            ])
        return "\n".join(lines)

    # Intent 5: General readiness summary & grounded citation synthesis
    lines: list[str] = []
    if comp:
        top_missing = [f"**{s['skill_name']}** ({s['priority']})" for s in comp["missing_skills"][:5]]
        lines.extend([
            f"### Career Readiness Snapshot — **{role}** {ref(cite_idx_by_type.get('gap_analysis'))}",
            f"- **Job Readiness Score:** **{comp['readiness_score']}%** | **Match Rate:** {comp['matching_percentage']}% | **Required Coverage:** {comp['required_coverage']}%",
            f"- **Matched Skills:** {comp['matched_count']} | **Related Bridgeable:** {comp['related_count']} | **Missing Gaps:** {comp['missing_count']}",
            f"- **Study Time Saved:** **~{comp['hours_saved']} hrs** by skipping mastered topics",
        ])
        if top_missing:
            lines.append(f"- **Priority Gaps:** {', '.join(top_missing)}")
        lines.append("")

    if citations:
        lines.append("### Grounded Evidence Retrieved for Your Question")
        for i, ch in enumerate(citations[:4], start=1):
            snippet_short = ch["snippet"][:210] + ("..." if len(ch["snippet"]) > 210 else "")
            lines.append(f"- **[{i}] {ch['title']}** (*{ch['doc_type'].replace('_', ' ')}*, {ch['score']}% relevance): {snippet_short}")

    if recs:
        best = recs[0]
        lines.extend([
            "",
            f"**Recommended Next Step:** Start **{best['title']}** ({best['provider']}, {best['duration_hours']}h, {best['price_category']}) to close {', '.join(best['missing_skills_covered']) or 'key gaps'}.",
        ])

    return "\n".join(lines) if lines else "No matching knowledge chunks were found. Try asking about your target role, missing skills, resume, courses, or roadmap."


def answer_rag_query(
    db: Session,
    user: User,
    question: str,
    top_k: int = 6,
    doc_types: list[str] | None = None,
) -> dict[str, Any]:
    started = time.perf_counter()
    index, context, breakdown = build_user_rag_index(db, user)
    retrieved = index.search(question, top_k=top_k, doc_types=doc_types)

    # Attempt optional external LLM if configured, else deterministic grounded local synthesizer
    llm_answer, gen_mode = _try_external_llm(question, retrieved, context)
    answer = llm_answer if llm_answer else _synthesize_local_answer(question, retrieved, context)
    latency_ms = int((time.perf_counter() - started) * 1000)

    return {
        "answer": answer,
        "citations": retrieved,
        "retrieval_mode": index.retrieval_mode,
        "generator_mode": gen_mode,
        "latency_ms": latency_ms,
        "total_chunks_searched": len(index.chunks),
        "index_breakdown": breakdown,
        "suggested_prompts": get_suggested_prompts(context),
    }
