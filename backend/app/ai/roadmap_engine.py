from math import ceil
from typing import Any

# Learning sequence ordering so fundamentals naturally precede advanced topics
FOUNDATION_ORDER = {
    "Linear Algebra": 1,
    "Probability": 1,
    "Statistical Analysis": 1,
    "SQL": 1,
    "Linux": 1,
    "Git": 1,
    "HTML": 1,
    "CSS": 1,
    "Networking": 1,
    "Cybersecurity Fundamentals": 1,
    "Requirements Gathering": 1,
    "Excel": 1,
    "Data Cleaning": 2,
    "Data Analysis": 2,
    "Data Visualization": 2,
    "JavaScript": 2,
    "TypeScript": 2,
    "Python": 2,
    "Bash": 2,
    "Database Design": 2,
    "Power BI": 2,
    "Tableau": 2,
    "Business Intelligence": 2,
    "Data Structures & Algorithms": 2,
    "OOP": 2,
    "Machine Learning": 3,
    "Scikit-learn": 3,
    "Feature Engineering": 3,
    "Model Evaluation": 3,
    "React": 3,
    "Node.js": 3,
    "Express.js": 3,
    "FastAPI": 3,
    "Django": 3,
    "REST APIs": 3,
    "Docker": 3,
    "Cloud Computing": 3,
    "AWS": 3,
    "Azure": 3,
    "Network Security": 3,
    "SIEM": 3,
    "Deep Learning": 4,
    "PyTorch": 4,
    "TensorFlow": 4,
    "Natural Language Processing": 4,
    "Computer Vision": 4,
    "Kubernetes": 4,
    "Terraform": 4,
    "CI/CD": 4,
    "Incident Response": 4,
    "OWASP": 4,
    "Penetration Testing": 4,
    "Large Language Models": 5,
    "Generative AI": 5,
    "RAG": 5,
    "Prompt Engineering": 5,
    "LangChain": 5,
    "MLOps": 5,
    "System Design": 5,
    "Cloud Security": 5,
}

PRIORITY_ORDER = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}


def generate_learning_roadmap(
    target_role: str,
    missing_skills: list[dict[str, Any]],
    recommended_courses: list[dict[str, Any]],
    baseline_readiness: float,
    hours_per_week: float = 10.0,
    target_weeks: int | None = None,
    completed_course_ids: set[int] | None = None,
) -> dict[str, Any]:
    """Generate a realistic, prerequisite-ordered weekly learning roadmap mapped to courses."""
    completed_ids = completed_course_ids or set()

    if not recommended_courses and not missing_skills:
        return {
            "title": f"{target_role} Readiness Plan",
            "target_role": target_role,
            "total_weeks": 1,
            "total_hours": 0.0,
            "hours_per_week": hours_per_week,
            "baseline_readiness": baseline_readiness,
            "projected_readiness": 100.0,
            "weeks": [
                {
                    "week": 1,
                    "title": "Portfolio Polish & Mock Interviews",
                    "focus_skills": [],
                    "milestone": f"Ship a flagship {target_role} capstone project and practice behavioral/technical interviews.",
                    "estimated_hours": 6.0,
                    "goals": [
                        "Polish GitHub READMEs and live project demos",
                        "Run 2 role-specific mock interviews",
                    ],
                    "courses": [],
                    "completed": False,
                }
            ],
        }

    # Sort recommended courses by prerequisite stage then priority and relevance
    def course_stage(course: dict[str, Any]) -> tuple[int, int, float]:
        covered = course.get("missing_skills_covered") or course.get("skills_taught") or []
        min_stage = min((FOUNDATION_ORDER.get(s, 3) for s in covered), default=3)
        prio = PRIORITY_ORDER.get(course.get("learning_priority", "High"), 2)
        return (min_stage, prio, -float(course.get("relevance_score", 0.0)))

    ordered_courses = sorted(recommended_courses[:8], key=course_stage)

    # Greedily select unique high-value courses that cover missing skills without bloated repetition
    selected_courses: list[dict[str, Any]] = []
    covered_missing: set[str] = set()
    missing_names = {s["skill_name"] for s in missing_skills}

    for c in ordered_courses:
        c_missing = set(c.get("missing_skills_covered", []))
        if c_missing - covered_missing or len(selected_courses) < 3:
            selected_courses.append(c)
            covered_missing.update(c_missing)
        if missing_names and covered_missing >= missing_names and len(selected_courses) >= 4:
            break
        if len(selected_courses) >= 6:
            break

    # Build weeks respecting hours_per_week capacity
    weeks: list[dict[str, Any]] = []
    current_week_courses: list[dict[str, Any]] = []
    current_hours = 0.0
    week_num = 1
    total_hours = 0.0

    for c in selected_courses:
        c_hours = max(3.0, float(c.get("duration_hours", 8.0)))
        total_hours += c_hours

        # Split large courses across weekly pacing note or place one per week when >= 80% budget
        if current_week_courses and (current_hours + c_hours > hours_per_week * 1.25):
            weeks.append(_build_week_entry(week_num, current_week_courses, completed_ids))
            week_num += 1
            current_week_courses = []
            current_hours = 0.0

        current_week_courses.append(c)
        current_hours += c_hours

    if current_week_courses:
        weeks.append(_build_week_entry(week_num, current_week_courses, completed_ids))

    if target_weeks and target_weeks > len(weeks):
        # Update pacing estimate message without inventing fake courses
        extra = target_weeks - len(weeks)
        for i in range(extra):
            weeks.append({
                "week": len(weeks) + 1,
                "title": "Applied Capstone & Interview Readiness" if i == extra - 1 else "Hands-On Practice & Mini-Project",
                "focus_skills": list(covered_missing)[:3],
                "milestone": (
                    f"Complete an end-to-end {target_role} portfolio project combining newly learned skills."
                    if i == extra - 1
                    else "Reinforce previous week's skills through guided labs and coding exercises."
                ),
                "estimated_hours": round(min(hours_per_week, 8.0), 1),
                "goals": [
                    "Build a small portfolio artifact showcasing this milestone",
                    "Document learnings and update your SkillBridge profile",
                ],
                "courses": [],
                "completed": False,
            })

    # Project realistic post-learning readiness boost from covered missing skills
    missing_total = max(1, len(missing_names))
    covered_ratio = len(covered_missing) / missing_total if missing_names else 1.0
    remaining_gap = max(0.0, 100.0 - baseline_readiness)
    projected_readiness = round(min(98.0, baseline_readiness + remaining_gap * max(0.6, covered_ratio * 0.88)), 1)

    recommended_total_weeks = max(len(weeks), ceil(total_hours / max(2.0, hours_per_week)))

    return {
        "title": f"{target_role} Personalized Roadmap",
        "target_role": target_role,
        "total_weeks": recommended_total_weeks if not target_weeks else target_weeks,
        "total_hours": round(total_hours, 1),
        "hours_per_week": hours_per_week,
        "baseline_readiness": round(baseline_readiness, 1),
        "projected_readiness": projected_readiness,
        "weeks": weeks,
    }


def _build_week_entry(
    week_num: int,
    courses: list[dict[str, Any]],
    completed_ids: set[int],
) -> dict[str, Any]:
    focus_skills: list[str] = []
    for c in courses:
        for sk in c.get("missing_skills_covered", []) + c.get("related_skills_covered", []):
            if sk not in focus_skills:
                focus_skills.append(sk)
    if not focus_skills:
        focus_skills = [courses[0].get("primary_category", "Core Skills")]

    lead_skills = ", ".join(focus_skills[:3])
    week_title = f"{lead_skills}" if len(lead_skills) <= 48 else f"{focus_skills[0]} & {focus_skills[1]}"
    est_hours = round(sum(float(c.get("duration_hours", 8.0)) for c in courses), 1)
    course_refs = [
        {
            "course_id": c["id"],
            "title": c["title"],
            "provider": c["provider"],
            "url": c["url"],
            "duration_hours": c["duration_hours"],
            "level": c["level"],
            "price_category": c["price_category"],
            "skills": c.get("missing_skills_covered", []),
            "completed": c["id"] in completed_ids,
        }
        for c in courses
    ]

    goals = [
        f"Complete core modules in {c['title']} ({c['provider']})"
        for c in courses
    ]
    goals.append(f"Apply {focus_skills[0]} in a short hands-on exercise and mark mastered.")

    return {
        "week": week_num,
        "title": week_title,
        "focus_skills": focus_skills[:5],
        "milestone": f"Gain practical command of {lead_skills} and verify progress with a mini-project.",
        "estimated_hours": est_hours,
        "goals": goals,
        "courses": course_refs,
        "completed": all(ref["completed"] for ref in course_refs) if course_refs else False,
    }
