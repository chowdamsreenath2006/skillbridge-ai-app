from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.ai.ontology import get_ontology
from app.ai.recommender import recommend_courses
from app.api.deps import get_current_user
from app.database import get_db
from app.models.entities import (
    Course,
    CourseBookmark,
    LearningProgress,
    Recommendation,
    SkillCategory,
    StudentSkill,
    User,
)
from app.schemas.schemas import ProgressUpdateRequest
from app.services.analytics_service import compute_live_comparison, get_active_job_for_user
from app.services.seed_service import serialize_course

router = APIRouter(tags=["Courses & Progress"])


def _attach_user_state(
    items: list[dict],
    db: Session,
    user_id: int,
) -> list[dict]:
    bookmarks = {
        b.course_id for b in db.query(CourseBookmark).filter(CourseBookmark.user_id == user_id).all()
    }
    progress_map = {
        p.course_id: p for p in db.query(LearningProgress).filter(LearningProgress.user_id == user_id).all()
    }
    enriched = []
    for item in items:
        cid = item["id"]
        prog = progress_map.get(cid)
        enriched.append({
            **item,
            "is_bookmarked": cid in bookmarks,
            "progress_status": prog.status if prog else "not_started",
            "progress_percent": prog.progress_percent if prog else 0.0,
        })
    return enriched


@router.get("/api/courses/recommend")
def get_recommended_courses(
    job_id: int | None = Query(None),
    level: str | None = Query(None),
    price: str | None = Query(None),
    provider: str | None = Query(None),
    max_results: int = Query(12, ge=1, le=40),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = get_active_job_for_user(db, current_user, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="No target job selected yet.")

    comparison = compute_live_comparison(db, current_user, job)
    all_courses = [serialize_course(c) for c in db.query(Course).all()]

    # Apply optional user filters
    if level and level != "All":
        all_courses = [c for c in all_courses if c["level"].lower() == level.lower()]
    if price and price != "All":
        all_courses = [c for c in all_courses if c["price_category"].lower() == price.lower()]
    if provider and provider != "All":
        all_courses = [c for c in all_courses if c["provider"].lower() == provider.lower()]

    recs = recommend_courses(
        all_courses,
        comparison["matched_skills"],
        comparison["related_skills"],
        comparison["missing_skills"],
        max_results=max_results,
    )

    # Save fresh recommendations for user when unfiltered
    if not level and not price and not provider:
        db.query(Recommendation).filter(
            Recommendation.user_id == current_user.id,
            Recommendation.job_id == job.id,
        ).delete()
        for r in recs:
            db.add(Recommendation(
                user_id=current_user.id,
                job_id=job.id,
                course_id=r["id"],
                relevance_score=r["relevance_score"],
                learning_priority=r["learning_priority"],
                missing_skills_covered=r["missing_skills_covered"],
                overlap_skills=r["overlap_skills"],
                reason=r["reason"],
            ))
        db.commit()

    enriched = _attach_user_state(recs, db, current_user.id)
    return {
        "job_id": job.id,
        "target_role": job.title,
        "missing_skills_count": comparison["missing_count"],
        "matched_skills_skipped": [s["skill_name"] for s in comparison["matched_skills"]],
        "hours_saved": comparison["hours_saved"],
        "recommendations": enriched,
    }


@router.get("/api/courses/catalog")
def get_full_catalog(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    courses = [serialize_course(c) for c in db.query(Course).order_by(Course.rating.desc()).all()]
    return _attach_user_state(courses, db, current_user.id)


@router.post("/api/courses/{course_id}/bookmark")
def toggle_bookmark(
    course_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")

    existing = (
        db.query(CourseBookmark)
        .filter(CourseBookmark.user_id == current_user.id, CourseBookmark.course_id == course_id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"course_id": course_id, "is_bookmarked": False}

    db.add(CourseBookmark(user_id=current_user.id, course_id=course_id))
    db.commit()
    return {"course_id": course_id, "is_bookmarked": True}


@router.post("/api/progress/update")
def update_learning_progress(
    payload: ProgressUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    course = db.query(Course).filter(Course.id == payload.course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")

    prog = (
        db.query(LearningProgress)
        .filter(LearningProgress.user_id == current_user.id, LearningProgress.course_id == course.id)
        .first()
    )
    pct = payload.progress_percent
    if pct is None:
        pct = 100.0 if payload.status == "completed" else (45.0 if payload.status == "in_progress" else 0.0)
    if payload.status == "completed":
        pct = 100.0

    hours = payload.hours_spent if payload.hours_spent is not None else (course.duration_hours if payload.status == "completed" else course.duration_hours * (pct / 100.0))
    course_skill_names = [cs.skill_name for cs in course.skills]

    if not prog:
        prog = LearningProgress(
            user_id=current_user.id,
            course_id=course.id,
            status=payload.status,
            progress_percent=round(pct, 1),
            skills_acquired=course_skill_names if payload.status == "completed" else [],
            hours_spent=round(hours, 1),
            completed_at=datetime.now(timezone.utc) if payload.status == "completed" else None,
        )
        db.add(prog)
    else:
        prog.status = payload.status
        prog.progress_percent = round(pct, 1)
        prog.hours_spent = round(hours, 1)
        if payload.status == "completed":
            prog.skills_acquired = course_skill_names
            prog.completed_at = datetime.now(timezone.utc)
        elif payload.status == "not_started":
            prog.skills_acquired = []
            prog.completed_at = None

    # Auto-add acquired skills to the student's profile when a course is completed!
    skills_added: list[str] = []
    if payload.status == "completed" and payload.add_skills_to_profile:
        ontology = get_ontology()
        cat_map = {c.name: c.id for c in db.query(SkillCategory).all()}
        for sk_name in course_skill_names:
            canon = ontology.normalize(sk_name)
            norm = ontology.normalize_key(canon)
            exists = (
                db.query(StudentSkill)
                .filter(StudentSkill.user_id == current_user.id, StudentSkill.normalized_name == norm)
                .first()
            )
            if not exists:
                cat_name = ontology.get_category(canon)
                db.add(StudentSkill(
                    user_id=current_user.id,
                    category_id=cat_map.get(cat_name),
                    skill_name=canon,
                    normalized_name=norm,
                    category=cat_name,
                    skill_type=ontology.get_type(canon),
                    proficiency="Intermediate",
                    confidence=0.92,
                    source="course_completed",
                    evidence=f"Completed course: {course.title} ({course.provider})",
                    is_mastered=True,
                ))
                skills_added.append(canon)
            elif not exists.is_mastered:
                exists.is_mastered = True
                if exists.proficiency == "Beginner":
                    exists.proficiency = "Intermediate"

    db.commit()
    return {
        "course_id": course.id,
        "course_title": course.title,
        "status": prog.status,
        "progress_percent": prog.progress_percent,
        "hours_spent": prog.hours_spent,
        "skills_added_to_profile": skills_added,
    }
