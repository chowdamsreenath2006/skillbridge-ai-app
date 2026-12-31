from math import ceil
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.database import get_db
from app.models.entities import (
    LearningProgress,
    LearningRoadmap,
    SkillGapComparison,
    StudentSkill,
    User,
)
from app.services.analytics_service import build_dashboard_payload

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("")
def get_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dashboard = build_dashboard_payload(db, current_user)
    progress_rows = (
        db.query(LearningProgress)
        .filter(LearningProgress.user_id == current_user.id)
        .order_by(LearningProgress.updated_at.asc())
        .all()
    )
    history_rows = (
        db.query(SkillGapComparison)
        .filter(SkillGapComparison.user_id == current_user.id)
        .order_by(SkillGapComparison.created_at.asc())
        .limit(12)
        .all()
    )
    roadmap = (
        db.query(LearningRoadmap)
        .filter(LearningRoadmap.user_id == current_user.id, LearningRoadmap.is_active == True)
        .order_by(LearningRoadmap.created_at.desc())
        .first()
    )
    skills = db.query(StudentSkill).filter(StudentSkill.user_id == current_user.id).all()

    proficiency_dist = {"Beginner": 0, "Intermediate": 0, "Advanced": 0}
    source_dist = {"resume": 0, "manual": 0, "course_completed": 0}
    for s in skills:
        proficiency_dist[s.proficiency] = proficiency_dist.get(s.proficiency, 0) + 1
        source_dist[s.source] = source_dist.get(s.source, 0) + 1

    completed_count = sum(1 for p in progress_rows if p.status == "completed")
    in_progress_count = sum(1 for p in progress_rows if p.status == "in_progress")
    total_hours_spent = round(sum(p.hours_spent for p in progress_rows), 1)
    est_total_hours = round(roadmap.total_hours, 1) if roadmap else round(dashboard["stats"]["missing_skills"] * 6.0, 1)
    remaining_hours = max(0.0, round(est_total_hours - total_hours_spent, 1))
    est_weeks_left = ceil(remaining_hours / max(1.0, roadmap.hours_per_week if roadmap else 10.0)) if remaining_hours > 0 else 0

    readiness_history = [
        {
            "date": h.created_at.strftime("%b %d"),
            "role": h.job.title if h.job else "Role",
            "readiness": round(h.readiness_score, 1),
            "coverage": round(h.required_coverage, 1),
            "missing": h.missing_count,
        }
        for h in history_rows
    ]

    # Cumulative skills acquired over time based on actual timestamps
    skills_sorted = sorted(skills, key=lambda x: x.created_at)
    timeline_map: dict[str, int] = {}
    running = 0
    for sk in skills_sorted:
        running += 1
        label = sk.created_at.strftime("%b %d")
        timeline_map[label] = running
    skills_over_time = [{"date": k, "total_skills": v} for k, v in timeline_map.items()]

    return {
        "summary": {
            "readiness_score": dashboard["stats"]["readiness_score"],
            "required_coverage": dashboard["stats"]["required_coverage"],
            "matching_percentage": dashboard["stats"]["matching_percentage"],
            "critical_missing_count": next(
                (p["count"] for p in dashboard["charts"]["skill_priority"] if p["priority"] == "Critical"),
                0,
            ),
            "total_hours_estimated": est_total_hours,
            "total_hours_spent": total_hours_spent,
            "remaining_hours": remaining_hours,
            "estimated_weeks_left": est_weeks_left,
            "hours_saved": dashboard["stats"]["hours_saved"],
            "completed_courses": completed_count,
            "in_progress_courses": in_progress_count,
            "mastered_skills": sum(1 for s in skills if s.is_mastered),
            "total_skills": len(skills),
        },
        "charts": {
            **dashboard["charts"],
            "proficiency_distribution": [
                {"level": k, "count": v} for k, v in proficiency_dist.items()
            ],
            "source_distribution": [
                {"source": k.replace("_", " ").title(), "count": v}
                for k, v in source_dist.items()
                if v > 0
            ],
            "readiness_history": readiness_history,
            "skills_over_time": skills_over_time,
            "course_completion": [
                {"status": "Completed", "count": completed_count, "color": "#22d3ee"},
                {"status": "In Progress", "count": in_progress_count, "color": "#a855f7"},
                {
                    "status": "Remaining",
                    "count": max(0, dashboard["stats"]["courses_recommended"] - completed_count - in_progress_count),
                    "color": "#334155",
                },
            ],
        },
        "critical_missing_skills": [
            s for s in dashboard["top_missing_skills"] if s.get("priority") in ("Critical", "High")
        ],
    }
