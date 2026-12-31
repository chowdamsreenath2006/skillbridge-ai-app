from typing import Any
from sqlalchemy.orm import Session
from app.ai.matcher import compare_skills
from app.ai.recommender import recommend_courses
from app.models.entities import (
    Course,
    CourseBookmark,
    JobDescription,
    LearningProgress,
    LearningRoadmap,
    ResumeProfile,
    SkillGapComparison,
    StudentSkill,
    User,
)
from app.services.seed_service import serialize_course


def get_active_job_for_user(db: Session, user: User, job_id: int | None = None) -> JobDescription | None:
    if job_id is not None:
        job = db.query(JobDescription).filter(
            JobDescription.id == job_id,
            (JobDescription.user_id == user.id) | (JobDescription.is_preset == True),
        ).first()
        if job:
            return job

    # Latest comparison job if exists
    latest_comp = (
        db.query(SkillGapComparison)
        .filter(SkillGapComparison.user_id == user.id)
        .order_by(SkillGapComparison.created_at.desc())
        .first()
    )
    if latest_comp and latest_comp.job:
        return latest_comp.job

    # Preset matching user's target role
    if user.target_role:
        preset = (
            db.query(JobDescription)
            .filter(
                JobDescription.is_preset == True,
                JobDescription.title == user.target_role,
            )
            .first()
        )
        if preset:
            return preset

    return db.query(JobDescription).filter(JobDescription.is_preset == True).first()


def compute_live_comparison(db: Session, user: User, job: JobDescription) -> dict[str, Any]:
    skills = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    student_list = [
        {
            "skill_name": s.skill_name,
            "proficiency": s.proficiency,
            "is_mastered": s.is_mastered,
        }
        for s in skills
    ]
    req_list = [
        {
            "skill_name": rs.skill_name,
            "category": rs.category,
            "requirement_type": rs.requirement_type,
            "importance": rs.importance,
            "weight": rs.weight,
        }
        for rs in job.required_skills
    ]
    return compare_skills(student_list, req_list, job.title)


def build_dashboard_payload(db: Session, user: User) -> dict[str, Any]:
    student_skills = db.query(StudentSkill).filter(StudentSkill.user_id == user.id).all()
    active_resume = (
        db.query(ResumeProfile)
        .filter(ResumeProfile.user_id == user.id, ResumeProfile.is_active == True)
        .order_by(ResumeProfile.created_at.desc())
        .first()
    )
    active_job = get_active_job_for_user(db, user)
    progress_rows = db.query(LearningProgress).filter(LearningProgress.user_id == user.id).all()
    completed_courses = [p for p in progress_rows if p.status == "completed"]
    in_progress_courses = [p for p in progress_rows if p.status == "in_progress"]
    bookmarks_count = db.query(CourseBookmark).filter(CourseBookmark.user_id == user.id).count()

    comparison = compute_live_comparison(db, user, active_job) if active_job else None
    all_courses = [serialize_course(c) for c in db.query(Course).all()]
    recs = (
        recommend_courses(
            all_courses,
            comparison["matched_skills"],
            comparison["related_skills"],
            comparison["missing_skills"],
            max_results=6,
        )
        if comparison
        else []
    )

    active_roadmap = (
        db.query(LearningRoadmap)
        .filter(LearningRoadmap.user_id == user.id, LearningRoadmap.is_active == True)
        .order_by(LearningRoadmap.created_at.desc())
        .first()
    )

    # Calculate roadmap learning progress percentage accurately from actual course states
    completed_ids = {p.course_id for p in completed_courses}
    total_roadmap_courses = 0
    done_roadmap_courses = 0
    if active_roadmap and active_roadmap.weeks:
        for w in active_roadmap.weeks:
            for c in w.get("courses", []):
                total_roadmap_courses += 1
                if c.get("course_id") in completed_ids:
                    done_roadmap_courses += 1

    learning_progress_pct = round(
        (done_roadmap_courses / total_roadmap_courses) * 100, 1
    ) if total_roadmap_courses > 0 else (
        round((len(completed_courses) / max(1, len(recs))) * 100, 1) if completed_courses else 0.0
    )

    # Before vs After Learning comparison based on actual baseline + completed/projected gains
    baseline_readiness = (
        active_roadmap.baseline_readiness
        if active_roadmap and active_roadmap.target_role == (active_job.title if active_job else "")
        else (comparison["readiness_score"] if comparison else 0.0)
    )
    current_readiness = comparison["readiness_score"] if comparison else 0.0
    projected_readiness = (
        active_roadmap.projected_readiness
        if active_roadmap and active_roadmap.target_role == (active_job.title if active_job else "")
        else min(96.0, round(current_readiness + max(0.0, (100.0 - current_readiness) * 0.78), 1))
    )

    # Skills distribution by category for charts
    category_counts: dict[str, int] = {}
    for sk in student_skills:
        category_counts[sk.category] = category_counts.get(sk.category, 0) + 1

    # Weekly progress series driven by actual completed/in-progress progress + target roadmap
    progress_series = _build_progress_series(active_roadmap, completed_ids, current_readiness, projected_readiness)

    return {
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "headline": user.headline,
            "target_role": active_job.title if active_job else user.target_role,
            "is_demo": user.is_demo,
        },
        "stats": {
            "total_skills": len(student_skills),
            "target_job_role": active_job.title if active_job else user.target_role,
            "target_job_id": active_job.id if active_job else None,
            "matched_skills": comparison["matched_count"] if comparison else 0,
            "related_skills": comparison["related_count"] if comparison else 0,
            "missing_skills": comparison["missing_count"] if comparison else 0,
            "readiness_score": current_readiness,
            "matching_percentage": comparison["matching_percentage"] if comparison else 0.0,
            "required_coverage": comparison["required_coverage"] if comparison else 0.0,
            "courses_recommended": len(recs),
            "hours_saved": comparison["hours_saved"] if comparison else 0.0,
            "learning_progress": learning_progress_pct,
            "completed_courses": len(completed_courses),
            "in_progress_courses": len(in_progress_courses),
            "bookmarked_courses": bookmarks_count,
            "resume_completeness": active_resume.completeness_score if active_resume else 0.0,
            "engine_mode": comparison["engine_mode"] if comparison else "tfidf_ontology",
        },
        "charts": {
            "coverage_donut": [
                {"name": "Matched", "value": comparison["matched_count"] if comparison else 0, "color": "#22d3ee"},
                {"name": "Related", "value": comparison["related_count"] if comparison else 0, "color": "#a855f7"},
                {"name": "Missing", "value": comparison["missing_count"] if comparison else 0, "color": "#f43f5e"},
            ],
            "existing_vs_missing": comparison["category_breakdown"] if comparison else [],
            "skill_priority": comparison["priority_breakdown"] if comparison else [],
            "learning_progress_series": progress_series,
            "before_after": {
                "before": round(baseline_readiness, 1),
                "current": round(current_readiness, 1),
                "after_projected": round(projected_readiness, 1),
                "improvement_delta": round(max(0.0, projected_readiness - baseline_readiness), 1),
            },
            "skill_categories": [
                {"category": k, "count": v}
                for k, v in sorted(category_counts.items(), key=lambda x: -x[1])
            ],
        },
        "top_missing_skills": comparison["missing_skills"][:5] if comparison else [],
        "top_courses": recs[:4],
        "has_resume": active_resume is not None,
    }


def _build_progress_series(
    roadmap: LearningRoadmap | None,
    completed_ids: set[int],
    current_readiness: float,
    projected_readiness: float,
) -> list[dict[str, Any]]:
    if not roadmap or not roadmap.weeks:
        return [
            {"label": "Baseline", "actual": round(current_readiness, 1), "target": round(current_readiness, 1)},
            {"label": "Target", "actual": round(current_readiness, 1), "target": round(projected_readiness, 1)},
        ]

    n_weeks = len(roadmap.weeks)
    step = (projected_readiness - roadmap.baseline_readiness) / max(1, n_weeks)
    series: list[dict[str, Any]] = [
        {"label": "Start", "actual": round(roadmap.baseline_readiness, 1), "target": round(roadmap.baseline_readiness, 1)}
    ]
    completed_so_far = 0
    for idx, week in enumerate(roadmap.weeks, start=1):
        target_val = round(min(100.0, roadmap.baseline_readiness + step * idx), 1)
        w_courses = week.get("courses", [])
        w_done = sum(1 for c in w_courses if c.get("course_id") in completed_ids)
        completed_so_far += w_done
        if w_courses and w_done == len(w_courses):
            actual_val = target_val
        elif w_done > 0:
            actual_val = round(roadmap.baseline_readiness + step * (idx - 0.5), 1)
        else:
            actual_val = round(current_readiness, 1) if idx == 1 else None
        series.append({
            "label": f"W{idx}",
            "actual": actual_val,
            "target": target_val,
        })
    return series
