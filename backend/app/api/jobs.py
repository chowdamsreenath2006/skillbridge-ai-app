from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from app.ai.extractor import extract_job_requirements
from app.ai.ontology import get_ontology
from app.ai.parser import extract_text_from_bytes
from app.api.deps import get_current_user
from app.database import get_db
from app.models.entities import JobDescription, RequiredSkill, SkillCategory, User
from app.schemas.schemas import JobAnalyzeRequest, JobDescriptionOut, RequiredSkillUpdate
from app.utils.security import validate_and_read_upload

router = APIRouter(prefix="/api/jobs", tags=["Job Analyzer"])


@router.get("/presets", response_model=list[JobDescriptionOut])
def list_preset_jobs(db: Session = Depends(get_db)):
    return (
        db.query(JobDescription)
        .filter(JobDescription.is_preset == True)
        .order_by(JobDescription.title.asc())
        .all()
    )


@router.get("", response_model=list[JobDescriptionOut])
def list_user_and_preset_jobs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(JobDescription)
        .filter((JobDescription.user_id == current_user.id) | (JobDescription.is_preset == True))
        .order_by(JobDescription.is_preset.asc(), JobDescription.created_at.desc())
        .all()
    )


@router.post("/upload")
async def upload_job_description(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    safe_name, ext, content = await validate_and_read_upload(file)
    try:
        raw_text = extract_text_from_bytes(content, ext)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unable to parse job description file ({type(exc).__name__}).",
        )
    if len(raw_text.strip()) < 20:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Extracted job description text is too short.",
        )
    return {"filename": safe_name, "text": raw_text}


@router.post("/analyze", response_model=JobDescriptionOut, status_code=status.HTTP_201_CREATED)
def analyze_job(
    payload: JobAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # If preset_role selected with no custom text, return or clone preset info cleanly
    if payload.preset_role and not (payload.description_text and payload.description_text.strip()):
        preset = (
            db.query(JobDescription)
            .filter(JobDescription.is_preset == True, JobDescription.title == payload.preset_role)
            .first()
        )
        if not preset:
            raise HTTPException(status_code=404, detail=f"Preset role '{payload.preset_role}' not found.")
        current_user.target_role = preset.title
        db.commit()
        return preset

    desc_text = (payload.description_text or "").strip()
    if len(desc_text) < 15:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a job description of at least 15 characters or select a preset role.",
        )

    extracted = extract_job_requirements(desc_text)
    cat_map = {c.name: c.id for c in db.query(SkillCategory).all()}

    job = JobDescription(
        user_id=current_user.id,
        title=payload.title.strip(),
        role_category=payload.role_category or payload.title.strip(),
        company=(payload.company or "").strip(),
        description_text=desc_text,
        experience_requirements=extracted["experience_requirements"],
        education_requirements=extracted["education_requirements"],
        tools_and_technologies=extracted["tools"],
        is_preset=False,
        is_active=True,
    )
    db.add(job)
    db.flush()

    for item in extracted["all_skills"]:
        db.add(RequiredSkill(
            job_id=job.id,
            category_id=cat_map.get(item["category"]),
            skill_name=item["skill_name"],
            normalized_name=item["normalized_name"],
            category=item["category"],
            requirement_type=item["requirement_type"],
            importance=item["importance"],
            weight=item["weight"],
        ))

    current_user.target_role = job.title
    db.commit()
    db.refresh(job)
    return job


@router.get("/{job_id}", response_model=JobDescriptionOut)
def get_job(
    job_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(JobDescription)
        .filter(
            JobDescription.id == job_id,
            (JobDescription.user_id == current_user.id) | (JobDescription.is_preset == True),
        )
        .first()
    )
    if not job:
        raise HTTPException(status_code=404, detail="Job description not found.")
    return job


@router.post("/{job_id}/skills", response_model=JobDescriptionOut)
def add_required_skill(
    job_id: int,
    payload: RequiredSkillUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = db.query(JobDescription).filter(JobDescription.id == job_id, JobDescription.user_id == current_user.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Editable custom job not found. Analyze a custom JD to edit skills.")

    ontology = get_ontology()
    canon = ontology.normalize(payload.skill_name)
    norm = ontology.normalize_key(canon)
    cat_name = ontology.get_category(canon)
    cat = db.query(SkillCategory).filter(SkillCategory.name == cat_name).first()

    existing = (
        db.query(RequiredSkill)
        .filter(RequiredSkill.job_id == job.id, RequiredSkill.normalized_name == norm)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail=f"Skill '{canon}' is already listed for this job.")

    weight = {"Critical": 1.5, "High": 1.15, "Medium": 0.75, "Low": 0.5}.get(payload.importance, 1.0)
    db.add(RequiredSkill(
        job_id=job.id,
        category_id=cat.id if cat else None,
        skill_name=canon,
        normalized_name=norm,
        category=cat_name,
        requirement_type=payload.requirement_type,
        importance=payload.importance,
        weight=weight,
    ))
    db.commit()
    db.refresh(job)
    return job


@router.delete("/{job_id}/skills/{req_skill_id}", response_model=JobDescriptionOut)
def remove_required_skill(
    job_id: int,
    req_skill_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = db.query(JobDescription).filter(JobDescription.id == job_id, JobDescription.user_id == current_user.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Editable custom job not found.")
    req = db.query(RequiredSkill).filter(RequiredSkill.id == req_skill_id, RequiredSkill.job_id == job.id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Required skill not found.")
    db.delete(req)
    db.commit()
    db.refresh(job)
    return job


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job(
    job_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = db.query(JobDescription).filter(JobDescription.id == job_id, JobDescription.user_id == current_user.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Custom job description not found.")
    db.delete(job)
    db.commit()
