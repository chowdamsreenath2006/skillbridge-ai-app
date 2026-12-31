from typing import Any
from app.ai.ontology import get_ontology

PRIORITY_WEIGHTS = {
    "Critical": 1.6,
    "High": 1.25,
    "Medium": 0.85,
    "Low": 0.55,
}

PRICE_BONUS = {
    "Free": 6.0,
    "Free Audit": 4.0,
    "Subscription": 1.0,
    "Paid": 0.0,
}


def recommend_courses(
    courses: list[dict[str, Any]],
    matched_skills: list[dict[str, Any]],
    related_skills: list[dict[str, Any]],
    missing_skills: list[dict[str, Any]],
    max_results: int = 12,
) -> list[dict[str, Any]]:
    """
    Recommend courses that cover MISSING (and lightly RELATED) skills while
    penalizing and excluding courses that primarily repeat already-mastered skills.
    """
    ontology = get_ontology()

    mastered_set = {ontology.normalize(s["skill_name"]) for s in matched_skills}
    missing_map: dict[str, str] = {
        ontology.normalize(s["skill_name"]): s.get("priority", "High")
        for s in missing_skills
    }
    related_map: dict[str, str] = {
        ontology.normalize(s["skill_name"]): s.get("importance", "Medium")
        for s in related_skills
    }

    recommendations: list[dict[str, Any]] = []

    for course in courses:
        taught = [ontology.normalize(sk) for sk in course.get("skills_taught", [])]
        if not taught:
            continue

        missing_covered = [sk for sk in taught if sk in missing_map]
        related_covered = [sk for sk in taught if sk in related_map and sk not in missing_map]
        overlap = [sk for sk in taught if sk in mastered_set]

        # Strict anti-repetition filter: must teach at least 1 missing or related skill
        if not missing_covered and not related_covered:
            continue

        total_taught = len(taught)
        overlap_ratio = len(overlap) / total_taught

        # Exclude courses that predominantly repeat already-mastered skills
        if overlap_ratio >= 0.75 and len(missing_covered) <= 1:
            continue

        # Weighted score favoring multi-gap coverage, high priorities, efficiency, and low repetition
        priority_sum = sum(PRIORITY_WEIGHTS.get(missing_map[sk], 1.0) for sk in missing_covered)
        priority_sum += sum(0.45 * PRIORITY_WEIGHTS.get(related_map[sk], 0.8) for sk in related_covered)

        total_target_gaps = max(1.0, len(missing_map) * 1.15)
        gap_coverage_score = min(55.0, (priority_sum / total_target_gaps) * 80.0 + len(missing_covered) * 11.0)

        novelty_bonus = (1.0 - overlap_ratio) * 24.0
        rating_bonus = (float(course.get("rating", 4.5)) - 4.0) * 6.0
        price_bonus = PRICE_BONUS.get(course.get("price_category", "Free"), 1.0)

        # Efficiency bonus for focused courses covering gaps without bloat
        duration = max(2.0, float(course.get("duration_hours", 10.0)))
        efficiency_bonus = min(8.0, (len(missing_covered) + 0.5 * len(related_covered)) / duration * 25.0)

        # Slight level bonus: Beginner/Intermediate slightly preferred for gap filling
        level_bonus = {"Beginner": 3.0, "Intermediate": 4.0, "Advanced": 1.5}.get(course.get("level", "Intermediate"), 2.0)

        raw_score = gap_coverage_score + novelty_bonus + rating_bonus + price_bonus + efficiency_bonus + level_bonus
        relevance_score = round(min(99.0, max(20.0, raw_score)), 1)

        # Determine learning priority
        priorities = [missing_map[sk] for sk in missing_covered]
        if "Critical" in priorities:
            learning_priority = "Critical"
        elif "High" in priorities:
            learning_priority = "High"
        elif priorities or related_covered:
            learning_priority = "Medium"
        else:
            learning_priority = "Low"

        target_summary = missing_covered + [f"{r} (upgrade)" for r in related_covered[:2]]
        reason_parts = [f"Covers {len(missing_covered)} missing skill(s): {', '.join(missing_covered)}."] if missing_covered else []
        if related_covered:
            reason_parts.append(f"Deepens related skill(s): {', '.join(related_covered)}.")
        if overlap:
            reason_parts.append(f"Minimal overlap ({len(overlap)}/{total_taught} already known).")
        else:
            reason_parts.append("Zero repetition of your existing mastered skills.")

        recommendations.append({
            **course,
            "relevance_score": relevance_score,
            "missing_skills_covered": missing_covered,
            "related_skills_covered": related_covered,
            "overlap_skills": overlap,
            "target_skills_summary": target_summary,
            "learning_priority": learning_priority,
            "reason": " ".join(reason_parts),
        })

    priority_order = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    recommendations.sort(
        key=lambda r: (
            -r["relevance_score"],
            priority_order.get(r["learning_priority"], 4),
            r["duration_hours"],
        )
    )
    return recommendations[:max_results]
