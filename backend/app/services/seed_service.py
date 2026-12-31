import json
from sqlalchemy.orm import Session
from app.ai.extractor import extract_skills_from_text
from app.ai.matcher import compare_skills
from app.ai.ontology import get_ontology
from app.ai.parser import calculate_completeness, parse_resume_sections
from app.ai.recommender import recommend_courses
from app.ai.roadmap_engine import generate_learning_roadmap
from app.config import settings
from app.models.entities import (
    Course,
    CourseSkill,
    JobDescription,
    LearningRoadmap,
    Recommendation,
    RequiredSkill,
    ResumeProfile,
    SkillCategory,
    SkillGapComparison,
    StudentSkill,
    User,
)
from app.services.auth_service import hash_password

DEMO_EMAIL = "demo@skillbridge.ai"
DEMO_PASSWORD = "DemoPassword123!"


def serialize_course(course: Course) -> dict:
    return {
        "id": course.id,
        "title": course.title,
        "provider": course.provider,
        "url": course.url,
        "description": course.description,
        "level": course.level,
        "duration_hours": course.duration_hours,
        "price_category": course.price_category,
        "rating": course.rating,
        "primary_category": course.primary_category,
        "skills_taught": [cs.skill_name for cs in course.skills],
    }


def seed_database(db: Session) -> None:
    """Idempotently seed skill categories, curated courses, preset job roles, and demo user."""
    ontology = get_ontology()

    # 1. Skill Categories
    cat_by_name: dict[str, SkillCategory] = {}
    for cat in ontology.categories:
        existing = db.query(SkillCategory).filter(SkillCategory.name == cat["name"]).first()
        if not existing:
            existing = SkillCategory(
                name=cat["name"],
                slug=cat["slug"],
                description=cat.get("description", ""),
                color=cat.get("color", "#38bdf8"),
            )
            db.add(existing)
            db.flush()
        cat_by_name[existing.name] = existing

    # 2. Curated Courses
    courses_path = settings.DATASETS_DIR / "courses_catalog.json"
    courses_data = json.loads(courses_path.read_text(encoding="utf-8"))
    for c_item in courses_data:
        existing = db.query(Course).filter(Course.title == c_item["title"]).first()
        if not existing:
            existing = Course(
                title=c_item["title"],
                provider=c_item["provider"],
                url=c_item["url"],
                description=c_item.get("description", ""),
                level=c_item.get("level", "Beginner"),
                duration_hours=float(c_item.get("duration_hours", 10.0)),
                price_category=c_item.get("price_category", "Free"),
                rating=float(c_item.get("rating", 4.7)),
                primary_category=c_item.get("primary_category", "General"),
            )
            db.add(existing)
            db.flush()
            for sk in c_item.get("skills", []):
                canon = ontology.normalize(sk)
                db.add(CourseSkill(
                    course_id=existing.id,
                    skill_name=canon,
                    normalized_name=ontology.normalize_key(canon),
                    coverage_depth=0.9,
                ))

    # 3. Preset Job Descriptions (10 roles)
    roles_path = settings.DATASETS_DIR / "job_roles.json"
    roles_data = json.loads(roles_path.read_text(encoding="utf-8"))
    preset_ds_job: JobDescription | None = None

    for role in roles_data:
        existing_job = (
            db.query(JobDescription)
            .filter(JobDescription.is_preset == True, JobDescription.title == role["title"])
            .first()
        )
        if not existing_job:
            existing_job = JobDescription(
                user_id=None,
                title=role["title"],
                role_category=role["role_category"],
                company=role.get("company", "SkillBridge Preset"),
                description_text=role["description_text"],
                experience_requirements=role.get("experience_requirements", []),
                education_requirements=role.get("education_requirements", []),
                tools_and_technologies=role.get("tools", []),
                is_preset=True,
                is_active=True,
            )
            db.add(existing_job)
            db.flush()

            # Add structured required/optional/soft skills
            for idx, sk in enumerate(role.get("required_skills", [])):
                canon = ontology.normalize(sk)
                cat_name = ontology.get_category(canon)
                imp = "Critical" if idx < 4 else "High"
                wt = 1.5 if imp == "Critical" else 1.15
                db.add(RequiredSkill(
                    job_id=existing_job.id,
                    category_id=cat_by_name[cat_name].id if cat_name in cat_by_name else None,
                    skill_name=canon,
                    normalized_name=ontology.normalize_key(canon),
                    category=cat_name,
                    requirement_type="required",
                    importance=imp,
                    weight=wt,
                ))

            for sk in role.get("optional_skills", []):
                canon = ontology.normalize(sk)
                cat_name = ontology.get_category(canon)
                db.add(RequiredSkill(
                    job_id=existing_job.id,
                    category_id=cat_by_name[cat_name].id if cat_name in cat_by_name else None,
                    skill_name=canon,
                    normalized_name=ontology.normalize_key(canon),
                    category=cat_name,
                    requirement_type="optional",
                    importance="Low",
                    weight=0.55,
                ))

            for sk in role.get("soft_skills", []):
                canon = ontology.normalize(sk)
                cat_name = ontology.get_category(canon)
                db.add(RequiredSkill(
                    job_id=existing_job.id,
                    category_id=cat_by_name[cat_name].id if cat_name in cat_by_name else None,
                    skill_name=canon,
                    normalized_name=ontology.normalize_key(canon),
                    category=cat_name,
                    requirement_type="soft",
                    importance="Medium",
                    weight=0.75,
                ))

        if existing_job.title == "Data Scientist":
            preset_ds_job = existing_job

    db.commit()

    # 4. Demo Student Account (realistic sample resume, skills, analysis, recommendations, roadmap)
    demo_user = db.query(User).filter(User.email == DEMO_EMAIL).first()
    if not demo_user:
        demo_user = User(
            full_name="Aarav Sharma",
            email=DEMO_EMAIL,
            hashed_password=hash_password(DEMO_PASSWORD),
            headline="Final-Year CS Student • Aspiring Data Scientist",
            target_role="Data Scientist",
            education_summary="B.Tech in Computer Science, NIT (2022–2026)",
            experience_level="Student / Fresher",
            is_demo=True,
        )
        db.add(demo_user)
        db.flush()

        sample_resume_path = settings.DATASETS_DIR / "sample_resume.txt"
        raw_text = sample_resume_path.read_text(encoding="utf-8")
        sections = parse_resume_sections(raw_text)
        extracted = extract_skills_from_text(raw_text, "\n".join(sections["skills_lines"]))
        completeness = calculate_completeness(raw_text, sections, len(extracted))

        resume = ResumeProfile(
            user_id=demo_user.id,
            filename="Aarav_Sharma_Data_Science_Resume.pdf",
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
        db.add(resume)

        # Save realistic subset so demo immediately showcases Matched + Related + Missing clearly
        student_skill_objs = []
        for item in extracted:
            cat_name = item["category"]
            sk = StudentSkill(
                user_id=demo_user.id,
                category_id=cat_by_name[cat_name].id if cat_name in cat_by_name else None,
                skill_name=item["skill_name"],
                normalized_name=item["normalized_name"],
                category=cat_name,
                skill_type=item["skill_type"],
                proficiency="Advanced" if item["skill_name"] in ("Python", "SQL", "Pandas") else "Intermediate",
                confidence=item["confidence"],
                source="resume",
                evidence=item.get("evidence", ""),
                is_mastered=item["skill_name"] in ("Python", "SQL", "HTML", "CSS", "Git"),
            )
            db.add(sk)
            student_skill_objs.append(sk)

        db.flush()

        # Generate initial skill gap comparison, recommendations, and roadmap for Demo User
        if preset_ds_job:
            req_skills = [
                {
                    "skill_name": rs.skill_name,
                    "category": rs.category,
                    "requirement_type": rs.requirement_type,
                    "importance": rs.importance,
                    "weight": rs.weight,
                }
                for rs in preset_ds_job.required_skills
            ]
            st_list = [
                {
                    "skill_name": s.skill_name,
                    "proficiency": s.proficiency,
                    "is_mastered": s.is_mastered,
                }
                for s in student_skill_objs
            ]
            comparison = compare_skills(st_list, req_skills, preset_ds_job.title)
            db.add(SkillGapComparison(
                user_id=demo_user.id,
                job_id=preset_ds_job.id,
                matching_percentage=comparison["matching_percentage"],
                readiness_score=comparison["readiness_score"],
                required_coverage=comparison["required_coverage"],
                matched_count=comparison["matched_count"],
                related_count=comparison["related_count"],
                missing_count=comparison["missing_count"],
                hours_saved=comparison["hours_saved"],
                engine_mode=comparison["engine_mode"],
                details=comparison,
            ))

            all_courses = [serialize_course(c) for c in db.query(Course).all()]
            recs = recommend_courses(
                all_courses,
                comparison["matched_skills"],
                comparison["related_skills"],
                comparison["missing_skills"],
                max_results=10,
            )
            for r in recs:
                db.add(Recommendation(
                    user_id=demo_user.id,
                    job_id=preset_ds_job.id,
                    course_id=r["id"],
                    relevance_score=r["relevance_score"],
                    learning_priority=r["learning_priority"],
                    missing_skills_covered=r["missing_skills_covered"],
                    overlap_skills=r["overlap_skills"],
                    reason=r["reason"],
                ))

            roadmap = generate_learning_roadmap(
                target_role=preset_ds_job.title,
                missing_skills=comparison["missing_skills"],
                recommended_courses=recs,
                baseline_readiness=comparison["readiness_score"],
                hours_per_week=10.0,
            )
            db.add(LearningRoadmap(
                user_id=demo_user.id,
                job_id=preset_ds_job.id,
                title=roadmap["title"],
                target_role=roadmap["target_role"],
                total_weeks=roadmap["total_weeks"],
                total_hours=roadmap["total_hours"],
                hours_per_week=roadmap["hours_per_week"],
                baseline_readiness=roadmap["baseline_readiness"],
                projected_readiness=roadmap["projected_readiness"],
                weeks=roadmap["weeks"],
                is_active=True,
            ))

        db.commit()
