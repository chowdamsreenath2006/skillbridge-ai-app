from functools import lru_cache
from typing import Any
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from app.ai.ontology import get_ontology, clean_token
from app.config import settings

# Optional Sentence Transformers model (only loaded when enabled & available)
_ST_MODEL = None
_ST_TRIED = False


def _get_st_model():
    global _ST_MODEL, _ST_TRIED
    if not settings.ENABLE_SENTENCE_TRANSFORMERS:
        return None
    if not _ST_TRIED:
        _ST_TRIED = True
        try:
            from sentence_transformers import SentenceTransformer
            _ST_MODEL = SentenceTransformer(settings.SENTENCE_TRANSFORMER_MODEL)
        except Exception:
            _ST_MODEL = None
    return _ST_MODEL


def get_engine_mode() -> str:
    return "sentence_transformers" if _get_st_model() is not None else "tfidf_ontology"


@lru_cache(maxsize=1)
def _build_tfidf_index() -> tuple[TfidfVectorizer, list[str], Any]:
    ontology = get_ontology()
    names = list(ontology.skills.keys())
    corpus = [ontology.skill_docs[n] for n in names]
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        stop_words="english",
        sublinear_tf=True,
    )
    matrix = vectorizer.fit_transform(corpus)
    return vectorizer, names, matrix


def compute_semantic_similarity(skill_a: str, skill_b: str) -> float:
    """Compute similarity strictly between 0.0 and 1.0 using synonyms, Sentence Transformers, or TF-IDF."""
    ontology = get_ontology()
    canon_a = ontology.normalize(skill_a)
    canon_b = ontology.normalize(skill_b)

    if clean_token(canon_a) == clean_token(canon_b):
        return 1.0

    # Sentence Transformers path when enabled
    st_model = _get_st_model()
    if st_model is not None:
        doc_a = ontology.skill_docs.get(canon_a, canon_a)
        doc_b = ontology.skill_docs.get(canon_b, canon_b)
        embs = st_model.encode([doc_a, doc_b], normalize_embeddings=True)
        sim = float(np.dot(embs[0], embs[1]))
        return round(max(0.0, min(1.0, sim)), 3)

    # TF-IDF cosine similarity fallback enriched with ontology documents
    vectorizer, _, _ = _build_tfidf_index()
    doc_a = ontology.skill_docs.get(canon_a, canon_a)
    doc_b = ontology.skill_docs.get(canon_b, canon_b)
    vecs = vectorizer.transform([doc_a, doc_b])
    sim = float(cosine_similarity(vecs[0:1], vecs[1:2])[0][0])

    # Only gently boost if explicitly linked in the curated ontology graph
    if ontology.are_related(canon_a, canon_b):
        sim = max(sim, 0.58)
    else:
        # Guardrail: prevent unrelated terms from accidentally scoring high on generic words
        cat_a = ontology.get_category(canon_a)
        cat_b = ontology.get_category(canon_b)
        if cat_a != cat_b and sim < 0.45:
            sim *= 0.5

    return round(max(0.0, min(1.0, sim)), 3)


def _explain_missing_skill(skill: str, job_title: str, importance: str) -> str:
    ontology = get_ontology()
    desc = ontology.get_description(skill)
    priority_text = {
        "Critical": f"Essential core requirement for {job_title}.",
        "High": f"Strongly expected skill across {job_title} interviews and daily work.",
        "Medium": f"Valuable supporting capability that strengthens your {job_title} profile.",
        "Low": f"Optional differentiator that helps you stand out as a {job_title}.",
    }.get(importance, f"Important for {job_title}.")
    return f"{priority_text} {desc}"


def compare_skills(
    student_skills: list[dict[str, Any] | str],
    job_skills: list[dict[str, Any]],
    job_title: str = "Target Role",
) -> dict[str, Any]:
    """
    Compare student skills against required job skills using ontology + semantic similarity.
    Returns matched, related, missing skills, priorities, coverage, readiness, and explanations.
    """
    ontology = get_ontology()

    # Normalize student skills into canonical list preserving metadata
    normalized_student: dict[str, dict[str, Any]] = {}
    for s in student_skills:
        if isinstance(s, str):
            raw_name = s
            prof = "Intermediate"
            mastered = False
        else:
            raw_name = s.get("skill_name", "")
            prof = s.get("proficiency", "Intermediate")
            mastered = bool(s.get("is_mastered", False))
        canon = ontology.normalize(raw_name)
        if not canon:
            continue
        if canon not in normalized_student:
            normalized_student[canon] = {
                "skill_name": canon,
                "original_name": raw_name,
                "proficiency": prof,
                "is_mastered": mastered,
                "category": ontology.get_category(canon),
            }

    student_names = list(normalized_student.keys())

    matched: list[dict[str, Any]] = []
    related: list[dict[str, Any]] = []
    missing: list[dict[str, Any]] = []

    total_weight = 0.0
    earned_weight = 0.0
    required_total = 0
    required_covered = 0.0

    # Deduplicate job skills by canonical name
    seen_job: set[str] = set()
    clean_job_skills: list[dict[str, Any]] = []
    for js in job_skills:
        canon = ontology.normalize(js.get("skill_name", ""))
        if not canon or canon in seen_job:
            continue
        seen_job.add(canon)
        clean_job_skills.append({
            **js,
            "skill_name": canon,
            "category": js.get("category") or ontology.get_category(canon),
            "importance": js.get("importance") or "High",
            "requirement_type": js.get("requirement_type") or "required",
            "weight": float(js.get("weight") or 1.0),
        })

    for js in clean_job_skills:
        target = js["skill_name"]
        weight = js["weight"]
        req_type = js["requirement_type"]
        importance = js["importance"]
        category = js["category"]

        total_weight += weight
        if req_type == "required":
            required_total += 1

        # 1. Exact canonical / synonym match
        if target in normalized_student:
            st = normalized_student[target]
            prof_bonus = 1.0 if st["proficiency"] in ("Intermediate", "Advanced") or st["is_mastered"] else 0.85
            earned_weight += weight * prof_bonus
            if req_type == "required":
                required_covered += 1.0
            matched.append({
                "skill_name": target,
                "matched_from": st["original_name"],
                "category": category,
                "importance": importance,
                "requirement_type": req_type,
                "similarity": 1.0,
                "proficiency": st["proficiency"],
                "status": "matched",
            })
            continue

        # 2. Check best curated relation or semantic similarity
        best_student_skill: str | None = None
        best_sim = 0.0
        best_is_graph_related = False

        for st_name in student_names:
            sim = compute_semantic_similarity(st_name, target)
            is_graph = ontology.are_related(st_name, target)
            score = sim + (0.08 if is_graph else 0.0)
            best_score = best_sim + (0.08 if best_is_graph_related else 0.0)
            if score > best_score:
                best_sim = sim
                best_student_skill = st_name
                best_is_graph_related = is_graph

        # Very high semantic equivalence (rare for distinct ontology nodes, useful for custom terms)
        if best_student_skill and best_sim >= 0.86:
            earned_weight += weight * 0.9
            if req_type == "required":
                required_covered += 0.9
            matched.append({
                "skill_name": target,
                "matched_from": best_student_skill,
                "category": category,
                "importance": importance,
                "requirement_type": req_type,
                "similarity": round(best_sim, 2),
                "proficiency": normalized_student[best_student_skill]["proficiency"],
                "status": "matched",
            })
        elif best_student_skill and (best_is_graph_related or best_sim >= 0.56):
            # Related skill: partial credit, still warrants focused upskilling
            earned_weight += weight * 0.42
            if req_type == "required":
                required_covered += 0.4
            related.append({
                "skill_name": target,
                "related_to": best_student_skill,
                "category": category,
                "importance": importance,
                "requirement_type": req_type,
                "similarity": round(max(best_sim, 0.55), 2),
                "status": "related",
                "explanation": f"Your existing experience with {best_student_skill} provides a stepping stone toward {target}, though dedicated practice is still recommended.",
            })
        else:
            # Classify missing priority strictly from importance / requirement type
            priority = importance
            if req_type == "optional" and priority not in ("Medium", "Low"):
                priority = "Low"
            missing.append({
                "skill_name": target,
                "category": category,
                "importance": importance,
                "priority": priority,
                "requirement_type": req_type,
                "similarity": round(best_sim, 2),
                "status": "missing",
                "explanation": _explain_missing_skill(target, job_title, priority),
            })

    priority_rank = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    missing.sort(key=lambda x: (priority_rank.get(x["priority"], 4), x["skill_name"]))
    related.sort(key=lambda x: (priority_rank.get(x["importance"], 4), -x["similarity"]))

    total_skills = max(1, len(clean_job_skills))
    readiness_score = round((earned_weight / max(0.1, total_weight)) * 100, 1)
    matching_percentage = round(((len(matched) + 0.35 * len(related)) / total_skills) * 100, 1)
    required_coverage = round((required_covered / max(1, required_total)) * 100, 1)

    # Estimate study hours saved by skipping courses/modules for skills the student already mastered
    hours_saved = round(len(matched) * 4.5 + len(related) * 1.5, 1)

    # Category-level breakdown for charts
    category_stats: dict[str, dict[str, int]] = {}
    for item in matched:
        cat = item["category"]
        category_stats.setdefault(cat, {"category": cat, "matched": 0, "related": 0, "missing": 0})
        category_stats[cat]["matched"] += 1
    for item in related:
        cat = item["category"]
        category_stats.setdefault(cat, {"category": cat, "matched": 0, "related": 0, "missing": 0})
        category_stats[cat]["related"] += 1
    for item in missing:
        cat = item["category"]
        category_stats.setdefault(cat, {"category": cat, "matched": 0, "related": 0, "missing": 0})
        category_stats[cat]["missing"] += 1

    # Priority breakdown for charts
    priority_counts = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    for item in missing:
        priority_counts[item["priority"]] = priority_counts.get(item["priority"], 0) + 1

    return {
        "job_title": job_title,
        "engine_mode": get_engine_mode(),
        "total_required_skills": len(clean_job_skills),
        "matched_count": len(matched),
        "related_count": len(related),
        "missing_count": len(missing),
        "matching_percentage": min(100.0, matching_percentage),
        "readiness_score": min(100.0, readiness_score),
        "required_coverage": min(100.0, required_coverage),
        "hours_saved": hours_saved,
        "matched_skills": matched,
        "related_skills": related,
        "missing_skills": missing,
        "category_breakdown": sorted(category_stats.values(), key=lambda c: -(c["missing"] + c["matched"] + c["related"])),
        "priority_breakdown": [
            {"priority": p, "count": priority_counts[p]}
            for p in ("Critical", "High", "Medium", "Low")
        ],
    }
