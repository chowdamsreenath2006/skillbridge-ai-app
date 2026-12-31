from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from app.ai.extractor import extract_skills_from_text
from app.ai.ontology import get_ontology
from app.ai.parser import calculate_completeness, extract_text_from_bytes, parse_resume_sections
from app.api.deps import get_current_user
from app.database import get_db
from app.models.entities import ResumeProfile, SkillCategory, StudentSkill, User
from app.schemas.schemas import ResumeAnalyzeRequest, ResumeProfileOut
from app.utils.security import save_private_upload, validate_and_read_upload

router = APIRouter(prefix="/api/resume", tags=["Resume Analyzer"])


def _sync_extracted_skills(db: Session, user: User, extracted: list[dict]) -> int:
    cat_map = {c.name: c.id for c in db.query(SkillCategory).all()}
    added = 0
    for item in extracted:
        norm = item["normalized_name"]
        existing = (
            db.query(StudentSkill)
            .filter(StudentSkill.user_id == user.id, StudentSkill.normalized_name == norm)
            .first()
        )
        if existing:
            # Update confidence / evidence if resume gave stronger signal
            if item["confidence"] > existing.confidence:
                existing.confidence = item["confidence"]
            if item.get("evidence") and not existing.evidence:
                existing.evidence = item["evidence"]
        else:
            cat_name = item["category"]
            db.add(StudentSkill(
                user_id=user.id,
                category_id=cat_map.get(cat_name),
                skill_name=item["skill_name"],
                normalized_name=norm,
                category=cat_name,
                skill_type=item["skill_type"],
                proficiency="Intermediate",
                confidence=item["confidence"],
                source="resume",
                evidence=item.get("evidence", ""),
                is_mastered=False,
            ))
            added += 1
    db.commit()
    return added


@router.post("/upload", response_model=ResumeProfileOut, status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    safe_name, ext, content = await validate_and_read_upload(file)
    try:
        raw_text = extract_text_from_bytes(content, ext)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Failed to parse document text. Ensure the file is valid and not password-protected. ({type(exc).__name__})",
        )

    if len(raw_text.strip()) < 20:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not extract enough readable text from this file. Try a text-based PDF or DOCX.",
        )

    stored_name = save_private_upload(content, ext)
    sections = parse_resume_sections(raw_text)
    extracted = extract_skills_from_text(raw_text, "\n".join(sections["skills_lines"]))
    completeness = calculate_completeness(raw_text, sections, len(extracted))

    # Deactivate prior resumes for clean active selection
    db.query(ResumeProfile).filter(ResumeProfile.user_id == current_user.id).update({"is_active": False})

    profile = ResumeProfile(
        user_id=current_user.id,
        filename=safe_name,
        stored_filename=stored_name,
        file_type=ext.lstrip("."),
        file_size=len(content),
        raw_text=raw_text,
        education=sections["education"],
        projects=sections["projects"],
        experience=sections["experience"],
        extracted_skills=extracted,
        completeness_score=completeness,
        is_active=True,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)

    _sync_extracted_skills(db, current_user, extracted)
    return profile


@router.post("/analyze")
def analyze_resume(
    payload: ResumeAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_resume: ResumeProfile | None = None
    raw_text = (payload.text or "").strip()

    if payload.resume_id:
        target_resume = (
            db.query(ResumeProfile)
            .filter(ResumeProfile.id == payload.resume_id, ResumeProfile.user_id == current_user.id)
            .first()
        )
        if not target_resume:
            raise HTTPException(status_code=404, detail="Resume profile not found.")
        if not raw_text:
            raw_text = target_resume.raw_text
    elif not raw_text:
        target_resume = (
            db.query(ResumeProfile)
            .filter(ResumeProfile.user_id == current_user.id, ResumeProfile.is_active == True)
            .order_by(ResumeProfile.created_at.desc())
            .first()
        )
        if not target_resume:
            raise HTTPException(status_code=400, detail="Please upload a resume or provide resume text to analyze.")
        raw_text = target_resume.raw_text

    sections = parse_resume_sections(raw_text)
    extracted = extract_skills_from_text(raw_text, "\n".join(sections["skills_lines"]))
    completeness = calculate_completeness(raw_text, sections, len(extracted))

    if target_resume:
        target_resume.raw_text = raw_text
        target_resume.education = sections["education"]
        target_resume.projects = sections["projects"]
        target_resume.experience = sections["experience"]
        target_resume.extracted_skills = extracted
        target_resume.completeness_score = completeness
        db.commit()
        db.refresh(target_resume)
    else:
        db.query(ResumeProfile).filter(ResumeProfile.user_id == current_user.id).update({"is_active": False})
        target_resume = ResumeProfile(
            user_id=current_user.id,
            filename="Pasted_Resume.txt",
            stored_filename=None,
            file_type="txt",
            file_size=len(raw_text.encode("utf-8")),
            raw_text=raw_text,
            education=sections["education"],
            projects=sections["projects"],
            experience=sections["experience"],
            extracted_skills=extracted,
            completeness_score=completeness,
            is_active=True,
        )
        db.add(target_resume)
        db.commit()
        db.refresh(target_resume)

    added_count = 0
    if payload.save_skills:
        added_count = _sync_extracted_skills(db, current_user, extracted)

    # Group extracted skills by category
    categories: dict[str, list[dict]] = {}
    for sk in extracted:
        categories.setdefault(sk["category"], []).append(sk)

    return {
        "resume": ResumeProfileOut.model_validate(target_resume),
        "extracted_skills": extracted,
        "categories": categories,
        "sections": sections,
        "completeness_score": completeness,
        "new_skills_saved": added_count,
        "ontology_version": len(get_ontology().skills),
    }


@router.get("/latest", response_model=ResumeProfileOut | None)
def get_latest_resume(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(ResumeProfile)
        .filter(ResumeProfile.user_id == current_user.id)
        .order_by(ResumeProfile.is_active.desc(), ResumeProfile.created_at.desc())
        .first()
    )


@router.get("/history", response_model=list[ResumeProfileOut])
def get_resume_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(ResumeProfile)
        .filter(ResumeProfile.user_id == current_user.id)
        .order_by(ResumeProfile.created_at.desc())
        .limit(10)
        .all()
    )
