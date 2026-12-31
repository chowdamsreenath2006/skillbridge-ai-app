import re
from functools import lru_cache
from typing import Any
from app.ai.ontology import get_ontology

# Optional spaCy integration (gracefully degrades if unavailable on Python 3.13)
try:
    import spacy
    _SPACY_AVAILABLE = True
except Exception:
    spacy = None
    _SPACY_AVAILABLE = False

_SPACY_NLP = None


def _get_spacy_nlp():
    global _SPACY_NLP
    if not _SPACY_AVAILABLE:
        return None
    if _SPACY_NLP is None:
        for model_name in ("en_core_web_sm",):
            try:
                _SPACY_NLP = spacy.load(model_name)
                return _SPACY_NLP
            except Exception:
                continue
        _SPACY_NLP = False
    return _SPACY_NLP if _SPACY_NLP is not False else None


# Ambiguous ultra-short aliases that require stricter uppercase/context validation
CASE_SENSITIVE_SHORT = {"r", "c", "go", "ai", "ml", "dl", "js", "ts", "bi", "qa", "tf", "cv", "sh", "pg", "py"}


@lru_cache(maxsize=1)
def _compiled_patterns() -> list[tuple[str, str, re.Pattern]]:
    ontology = get_ontology()
    compiled: list[tuple[str, str, re.Pattern]] = []
    for alias, canonical in ontology.get_all_patterns():
        escaped = re.escape(alias)
        # Allow ++ and # cleanly without breaking word boundaries
        if alias.lower() in CASE_SENSITIVE_SHORT:
            if alias.lower() in {"r", "c", "go"}:
                pattern = re.compile(rf"(?<![A-Za-z0-9/.\-])({re.escape(alias.upper()) if alias.lower() != 'go' else 'Go'})(?![A-Za-z0-9+#])")
            else:
                pattern = re.compile(rf"(?<![A-Za-z0-9_])({escaped})(?![A-Za-z0-9_+#])", re.IGNORECASE)
        elif alias.lower() in {"c++", "c#", "node.js", "next.js", "vue.js", "express.js", "react.js", "angular.js", "scikit-learn", "ci/cd", "tcp/ip", "ui/ux", "a/b testing", "t-sql", "pl/sql", "es6+"}:
            pattern = re.compile(rf"(?<![A-Za-z0-9])({escaped})(?![A-Za-z0-9])", re.IGNORECASE)
        else:
            pattern = re.compile(rf"(?<![A-Za-z0-9_])({escaped})(?![A-Za-z0-9_+#])", re.IGNORECASE)
        compiled.append((alias, canonical, pattern))
    return compiled


def _is_false_positive_short(canonical: str, alias: str, text: str, start: int, end: int) -> bool:
    """Guard against common English false positives for single-letter/short skills."""
    low = alias.lower()
    if low == "go":
        snippet = text[max(0, start - 15):min(len(text), end + 20)].lower()
        verbs = ("go to ", "go through", "go live", "to go ", "will go ", "can go ")
        return any(v in snippet for v in verbs)
    if low == "c":
        snippet = text[max(0, start - 6):min(len(text), end + 10)]
        # Reject grades like "C+" or initials like "A. C." or "C-level"
        if re.search(r"(?:level|suite|section|class\s+c|vitamin)", snippet, re.IGNORECASE):
            return True
    if low == "r":
        snippet = text[max(0, start - 12):min(len(text), end + 12)].lower()
        if re.search(r"(?:r&d|h\.r\.|p\.r\.|c\.r\.|r\s+&|\br\.)", snippet):
            return True
    if low == "ai":
        matched_raw = text[start:end]
        if matched_raw.islower():
            # Avoid matching common substrings or typos unless paired with tech context
            return True
    return False


def extract_skills_from_text(
    text: str,
    skills_section_text: str = "",
) -> list[dict[str, Any]]:
    """Extract canonical skills from resume or JD text with confidence scores."""
    if not text or not text.strip():
        return []

    ontology = get_ontology()
    nlp = _get_spacy_nlp()
    spacy_hint_terms: set[str] = set()
    if nlp is not None:
        doc = nlp(text[:15000])
        for chunk in doc.noun_chunks:
            spacy_hint_terms.add(chunk.text.strip().lower())

    found: dict[str, dict[str, Any]] = {}
    skills_sec_lower = skills_section_text.lower()

    for alias, canonical, pattern in _compiled_patterns():
        matches = list(pattern.finditer(text))
        valid_matches = [
            m for m in matches
            if not _is_false_positive_short(canonical, alias, text, m.start(), m.end())
        ]
        if not valid_matches:
            continue

        # Base confidence driven by match count, exactness, section placement, and spaCy noun chunk confirmation
        count = len(valid_matches)
        exact_match = alias.lower() == canonical.lower()
        in_skills_sec = bool(skills_sec_lower and alias.lower() in skills_sec_lower)
        in_spacy = alias.lower() in spacy_hint_terms

        confidence = 0.72
        if exact_match:
            confidence += 0.12
        if in_skills_sec:
            confidence += 0.08
        if count >= 2:
            confidence += min(0.08, (count - 1) * 0.03)
        if in_spacy:
            confidence += 0.03
        confidence = round(min(0.99, confidence), 2)

        existing = found.get(canonical)
        if existing:
            existing["mentions"] += count
            existing["confidence"] = round(min(0.99, max(existing["confidence"], confidence) + 0.02), 2)
            if alias not in existing["matched_terms"]:
                existing["matched_terms"].append(alias)
        else:
            info = ontology.get_info(canonical) or {}
            # First contextual snippet as evidence
            m0 = valid_matches[0]
            ctx_start = max(0, m0.start() - 35)
            ctx_end = min(len(text), m0.end() + 45)
            snippet = text[ctx_start:ctx_end].replace("\n", " ").strip()
            found[canonical] = {
                "skill_name": canonical,
                "normalized_name": ontology.normalize_key(canonical),
                "category": info.get("category", "Technical"),
                "skill_type": info.get("type", "technical"),
                "confidence": confidence,
                "mentions": count,
                "matched_terms": [alias],
                "evidence": f"...{snippet}..." if len(snippet) > 0 else "",
            }

    results = list(found.values())
    results.sort(key=lambda x: (-x["confidence"], -x["mentions"], x["skill_name"]))
    return results


def extract_job_requirements(description_text: str) -> dict[str, Any]:
    """Extract structured requirements, optional skills, soft skills, tools, edu & experience from a JD."""
    if not description_text or not description_text.strip():
        return {
            "required_skills": [],
            "optional_skills": [],
            "soft_skills": [],
            "tools": [],
            "experience_requirements": [],
            "education_requirements": [],
            "all_skills": [],
        }

    # Split text into sentences/clauses to classify required vs optional signals
    clauses = re.split(r"(?:\n+|\.(?:\s|$)|;)", description_text)
    optional_cue = re.compile(
        r"\b(nice to have|optional|plus|bonus|preferred|good to have|familiarity with|desirable|advantageous|helpful)\b",
        re.IGNORECASE,
    )
    critical_cue = re.compile(
        r"\b(must have|required|core|essential|strong proficiency|expert in|mandatory|proficient in|deep understanding)\b",
        re.IGNORECASE,
    )

    extracted_all = extract_skills_from_text(description_text)
    skill_context_map: dict[str, str] = {}

    for item in extracted_all:
        skill = item["skill_name"]
        terms = [skill] + item.get("matched_terms", [])
        skill_flag = "required"
        importance = "High"

        matched_clauses = [
            c for c in clauses
            if any(re.search(rf"(?<![A-Za-z0-9]){re.escape(t)}(?![A-Za-z0-9])", c, re.IGNORECASE) for t in terms)
        ]

        if matched_clauses:
            has_opt = any(optional_cue.search(c) for c in matched_clauses)
            has_crit = any(critical_cue.search(c) for c in matched_clauses)
            if has_opt and not has_crit:
                skill_flag = "optional"
                importance = "Medium"
            elif has_crit:
                skill_flag = "required"
                importance = "Critical"

        if item["skill_type"] == "soft":
            skill_flag = "soft"
            importance = "Medium" if importance != "Critical" else "High"
        elif item["skill_type"] == "tool" and skill_flag == "required":
            # Keep tools visible in both tools list and required classification
            pass

        skill_context_map[skill] = f"{skill_flag}|{importance}"

    required_skills: list[dict[str, Any]] = []
    optional_skills: list[dict[str, Any]] = []
    soft_skills: list[dict[str, Any]] = []
    tools: list[str] = []
    all_structured: list[dict[str, Any]] = []

    for idx, item in enumerate(extracted_all):
        skill = item["skill_name"]
        req_type, imp = skill_context_map[skill].split("|")
        # Promote top few core required technical skills to Critical if none tagged
        if req_type == "required" and idx < 4 and item["skill_type"] != "soft":
            imp = "Critical"
        weight = {"Critical": 1.5, "High": 1.15, "Medium": 0.75, "Low": 0.5}.get(imp, 1.0)
        entry = {
            "skill_name": skill,
            "normalized_name": item["normalized_name"],
            "category": item["category"],
            "skill_type": item["skill_type"],
            "requirement_type": req_type,
            "importance": imp,
            "weight": weight,
            "confidence": item["confidence"],
        }
        all_structured.append(entry)
        if item["skill_type"] == "tool":
            tools.append(skill)
        if req_type == "optional":
            optional_skills.append(entry)
        elif req_type == "soft":
            soft_skills.append(entry)
        else:
            required_skills.append(entry)

    exp_reqs = []
    for m in re.finditer(
        r"[^\n.]*(?:\d+\s*[\-\u2013to]+\s*\d+\s*\+?\s*years?|\d+\+?\s*years? of experience|entry[- ]level|fresher|internship)[^\n.]*",
        description_text,
        re.IGNORECASE,
    ):
        line = m.group(0).strip()
        if line and line not in exp_reqs:
            exp_reqs.append(line)

    edu_reqs = []
    for m in re.finditer(
        r"[^\n.]*(?:bachelor|master|ph\.?d|b\.?tech|b\.?s\.?|m\.?s\.?|degree in|certification)[^\n.]*",
        description_text,
        re.IGNORECASE,
    ):
        line = m.group(0).strip()
        if line and line not in edu_reqs:
            edu_reqs.append(line)

    return {
        "required_skills": required_skills,
        "optional_skills": optional_skills,
        "soft_skills": soft_skills,
        "tools": sorted(set(tools)),
        "experience_requirements": exp_reqs[:4],
        "education_requirements": edu_reqs[:4],
        "all_skills": all_structured,
    }


def get_extractor_mode() -> str:
    return "spacy_ontology" if _get_spacy_nlp() is not None else "nlp_ontology_rules"
