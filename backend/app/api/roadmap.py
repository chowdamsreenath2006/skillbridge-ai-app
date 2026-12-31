from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.ai.recommender import recommend_courses
from app.ai.roadmap_engine import generate_learning_roadmap
from app.api.deps import get_current_user
from app.database import get_db
from app.models.entities import Course, LearningProgress, LearningRoadmap, User
from app.schemas.schemas import RoadmapGenerateRequest
from app.services.analytics_service import compute_live_comparison, get_active_job_for_user
from app.services.seed_service import serialize_course

router = APIRouter(prefix="/api/roadmap", tags=["Learning Roadmap"])


def _sync_roadmap_completion(roadmap: LearningRoadmap, db: Session, user_id: int) -> dict:
    completed_ids = {
        p.course_id
        for p in db.query(LearningProgress)
        .filter(LearningProgress.user_id == user_id, LearningProgress.status == "completed")
        .all()
    }
    in_progress_ids = {
        p.course_id
        for p in db.query(LearningProgress)
        .filter(LearningProgress.user_id == user_id, LearningProgress.status == "in_progress")
        .all()
    }
    total_courses = 0
    done_courses = 0
    weeks = []
    for w in roadmap.weeks or []:
        updated_courses = []
        for c in w.get("courses", []):
            cid = c.get("course_id")
            is_done = cid in completed_ids
            total_courses += 1
            if is_done:
                done_courses += 1
            updated_courses.append({
                **c,
                "completed": is_done,
                "status": "completed" if is_done else ("in_progress" if cid in in_progress_ids else "not_started"),
            })
        weeks.append({
            **w,
            "courses": updated_courses,
            "completed": bool(updated_courses) and all(x["completed"] for x in updated_courses),
        })

    progress_pct = round((done_courses / total_courses) * 100, 1) if total_courses > 0 else 0.0
    return {
        "id": roadmap.id,
        "job_id": roadmap.job_id,
        "title": roadmap.title,
        "target_role": roadmap.target_role,
        "total_weeks": roadmap.total_weeks,
        "total_hours": roadmap.total_hours,
        "hours_per_week": roadmap.hours_per_week,
        "baseline_readiness": roadmap.baseline_readiness,
        "projected_readiness": roadmap.projected_readiness,
        "completion_percentage": progress_pct,
        "completed_courses": done_courses,
        "total_courses": total_courses,
        "weeks": weeks,
        "updated_at": roadmap.updated_at,
    }


@router.get("/active")
def get_active_roadmap(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    roadmap = (
        db.query(LearningRoadmap)
        .filter(LearningRoadmap.user_id == current_user.id, LearningRoadmap.is_active == True)
        .order_by(LearningRoadmap.created_at.desc())
        .first()
    )
    if not roadmap:
        # Auto-generate one seamlessly if user already has a target role
        job = get_active_job_for_user(db, current_user)
        if not job:
            return None
        return _create_roadmap(db, current_user, job.id, 10.0, None)
    return _sync_roadmap_completion(roadmap, db, current_user.id)


@router.post("/generate")
def generate_roadmap(
    payload: RoadmapGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _create_roadmap(
        db,
        current_user,
        payload.job_id,
        payload.hours_per_week,
        payload.target_weeks,
    )


def _create_roadmap(
    db: Session,
    user: User,
    job_id: int | None,
    hours_per_week: float,
    target_weeks: int | None,
) -> dict:
    job = get_active_job_for_user(db, user, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="No target job found to build a roadmap.")

    comparison = compute_live_comparison(db, user, job)
    all_courses = [serialize_course(c) for c in db.query(Course).all()]
    recs = recommend_courses(
        all_courses,
        comparison["matched_skills"],
        comparison["related_skills"],
        comparison["missing_skills"],
        max_results=12,
    )
    completed_ids = {
        p.course_id
        for p in db.query(LearningProgress)
        .filter(LearningProgress.user_id == user.id, LearningProgress.status == "completed")
        .all()
    }

    plan = generate_learning_roadmap(
        target_role=job.title,
        missing_skills=comparison["missing_skills"],
        recommended_courses=recs,
        baseline_readiness=comparison["readiness_score"],
        hours_per_week=hours_per_week,
        target_weeks=target_weeks,
        completed_course_ids=completed_ids,
    )

    db.query(LearningRoadmap).filter(LearningRoadmap.user_id == user.id).update({"is_active": False})
    roadmap = LearningRoadmap(
        user_id=user.id,
        job_id=job.id,
        title=plan["title"],
        target_role=plan["target_role"],
        total_weeks=plan["total_weeks"],
        total_hours=plan["total_hours"],
        hours_per_week=plan["hours_per_week"],
        baseline_readiness=plan["baseline_readiness"],
        projected_readiness=plan["projected_readiness"],
        weeks=plan["weeks"],
        is_active=True,
    )
    db.add(roadmap)
    db.commit()
    db.refresh(roadmap)
    return _sync_roadmap_completion(roadmap, db, user.id)
