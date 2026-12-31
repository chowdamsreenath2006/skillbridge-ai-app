from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.ai.extractor import extract_job_requirements
from app.ai.matcher import compare_skills
from app.ai.ontology import get_ontology
from app.api.deps import get_current_user
from app.database import get_db
from app.models.entities import (
    JobDescription,
    SkillCategory,
    SkillGapComparison,
    StudentSkill,
    User,
)
from app.schemas.schemas import SkillCompareRequest, SkillCreate, SkillOut, SkillUpdate
from app.services.analytics_service import get_active_job_for_user

router = APIRouter(prefix="/api/skills", tags=["Skills & Gap Analysis"])


@router.get("", response_model=list[SkillOut])
def list_skills(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(StudentSkill)
        .filter(StudentSkill.user_id == current_user.id)
        .order_by(StudentSkill.category.asc(), StudentSkill.skill_name.asc())
        .all()
    )


@router.get("/ontology")
def list_ontology_skills():
    ontology = get_ontology()
    return {
        "categories": ontology.categories,
        "skills": [
            {
                "name": name,
                "category": entry["category"],
                "type": entry["type"],
                "synonyms": entry.get("synonyms", []),
                "related": entry.get("related", []),
            }
            for name, entry in sorted(ontology.skills.items())
        ],
    }


@router.post("/add", response_model=SkillOut, status_code=status.HTTP_201_CREATED)
def add_skill(
    payload: SkillCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ontology = get_ontology()
    canon = ontology.normalize(payload.skill_name)
    norm = ontology.normalize_key(canon)

    existing = (
        db.query(StudentSkill)
        .filter(StudentSkill.user_id == current_user.id, StudentSkill.normalized_name == norm)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"'{canon}' is already in your skill profile.",
        )

    cat_name = payload.category or ontology.get_category(canon)
    cat = db.query(SkillCategory).filter(SkillCategory.name == cat_name).first()
    skill_type = payload.skill_type or ontology.get_type(canon)

    sk = StudentSkill(
        user_id=current_user.id,
        category_id=cat.id if cat else None,
        skill_name=canon,
        normalized_name=norm,
        category=cat_name,
        skill_type=skill_type,
        proficiency=payload.proficiency,
        confidence=payload.confidence or 0.95,
        source="manual",
        evidence=payload.evidence or "",
        is_mastered=bool(payload.is_mastered),
    )
    db.add(sk)
    db.commit()
    db.refresh(sk)
    return sk


@router.put("/{skill_id}", response_model=SkillOut)
def update_skill(
    skill_id: int,
    payload: SkillUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sk = db.query(StudentSkill).filter(StudentSkill.id == skill_id, StudentSkill.user_id == current_user.id).first()
    if not sk:
        raise HTTPException(status_code=404, detail="Skill not found.")

    ontology = get_ontology()
    if payload.skill_name is not None:
        canon = ontology.normalize(payload.skill_name)
        sk.skill_name = canon
        sk.normalized_name = ontology.normalize_key(canon)
    if payload.category is not None:
        sk.category = payload.category
        cat = db.query(SkillCategory).filter(SkillCategory.name == payload.category).first()
        sk.category_id = cat.id if cat else None
    if payload.skill_type is not None:
        sk.skill_type = payload.skill_type
    if payload.proficiency is not None:
        sk.proficiency = payload.proficiency
    if payload.evidence is not None:
        sk.evidence = payload.evidence
    if payload.is_mastered is not None:
        sk.is_mastered = payload.is_mastered
        if payload.is_mastered:
            sk.proficiency = "Advanced"

    db.commit()
    db.refresh(sk)
    return sk


@router.delete("/{skill_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_skill(
    skill_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sk = db.query(StudentSkill).filter(StudentSkill.id == skill_id, StudentSkill.user_id == current_user.id).first()
    if not sk:
        raise HTTPException(status_code=404, detail="Skill not found.")
    db.delete(sk)
    db.commit()


@router.post("/compare")
def compare_skill_gaps(
    payload: SkillCompareRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Determine student skills
    if payload.custom_student_skills is not None:
        student_list = [{"skill_name": s, "proficiency": "Intermediate", "is_mastered": False} for s in payload.custom_student_skills]
    else:
        db_skills = db.query(StudentSkill).filter(StudentSkill.user_id == current_user.id).all()
        student_list = [
            {"skill_name": s.skill_name, "proficiency": s.proficiency, "is_mastered": s.is_mastered}
            for s in db_skills
        ]

    target_job: JobDescription | None = None
    job_title = payload.custom_job_title or "Target Role"
    req_list: list[dict] = []

    if payload.custom_job_text and payload.custom_job_text.strip():
        extracted = extract_job_requirements(payload.custom_job_text)
        req_list = extracted["all_skills"]
    else:
        if payload.preset_role:
            target_job = (
                db.query(JobDescription)
                .filter(JobDescription.is_preset == True, JobDescription.title == payload.preset_role)
                .first()
            )
        if not target_job:
            target_job = get_active_job_for_user(db, current_user, payload.job_id)

        if not target_job:
            raise HTTPException(status_code=404, detail="No target job description available to compare.")

        job_title = target_job.title
        req_list = [
            {
                "skill_name": rs.skill_name,
                "category": rs.category,
                "requirement_type": rs.requirement_type,
                "importance": rs.importance,
                "weight": rs.weight,
            }
            for rs in target_job.required_skills
        ]

    result = compare_skills(student_list, req_list, job_title)

    # Persist snapshot for analytics when comparing against a real DB job
    if target_job and payload.custom_student_skills is None:
        current_user.target_role = target_job.title
        db.add(SkillGapComparison(
            user_id=current_user.id,
            job_id=target_job.id,
            matching_percentage=result["matching_percentage"],
            readiness_score=result["readiness_score"],
            required_coverage=result["required_coverage"],
            matched_count=result["matched_count"],
            related_count=result["related_count"],
            missing_count=result["missing_count"],
            hours_saved=result["hours_saved"],
            engine_mode=result["engine_mode"],
            details=result,
        ))
        db.commit()
        result["job_id"] = target_job.id
        result["is_preset"] = target_job.is_preset

    return result
