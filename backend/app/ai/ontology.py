import json
import re
from functools import lru_cache
from typing import Any
from app.config import settings


def clean_token(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[\u2013\u2014_/]+", " ", text)
    text = re.sub(r"[^\w\s+#.&-]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


class SkillOntology:
    """Curated skill ontology with canonical names, synonyms, categories, and safe relation graph."""

    def __init__(self) -> None:
        raw_path = settings.DATASETS_DIR / "skills_ontology.json"
        data = json.loads(raw_path.read_text(encoding="utf-8"))
        self.categories: list[dict[str, Any]] = data["categories"]
        self.category_map: dict[str, dict[str, Any]] = {
            c["name"]: c for c in self.categories
        }
        self.skills: dict[str, dict[str, Any]] = {}
        self.canonical_by_norm: dict[str, str] = {}
        self.synonym_to_canonical: dict[str, str] = {}
        self.related_graph: dict[str, set[str]] = {}
        self.skill_docs: dict[str, str] = {}

        for entry in data["skills"]:
            name = entry["name"]
            norm = clean_token(name)
            self.skills[name] = entry
            self.canonical_by_norm[norm] = name
            self.synonym_to_canonical[norm] = name
            for syn in entry.get("synonyms", []):
                syn_norm = clean_token(syn)
                if syn_norm:
                    self.synonym_to_canonical[syn_norm] = name

            doc_parts = [name] + entry.get("synonyms", []) + [entry.get("category", ""), entry.get("description", "")]
            self.skill_docs[name] = " ".join(doc_parts)

        # Build symmetric curated relatedness graph (strictly domain-grounded)
        for entry in data["skills"]:
            name = entry["name"]
            self.related_graph.setdefault(name, set())
            for rel in entry.get("related", []):
                if rel in self.skills and rel != name:
                    self.related_graph[name].add(rel)
                    self.related_graph.setdefault(rel, set()).add(name)

    def normalize(self, skill_name: str) -> str:
        norm = clean_token(skill_name)
        if not norm:
            return skill_name.strip()
        if norm in self.synonym_to_canonical:
            return self.synonym_to_canonical[norm]
        return skill_name.strip()

    def normalize_key(self, skill_name: str) -> str:
        canonical = self.normalize(skill_name)
        return clean_token(canonical)

    def get_info(self, skill_name: str) -> dict[str, Any] | None:
        canonical = self.normalize(skill_name)
        return self.skills.get(canonical)

    def get_category(self, skill_name: str) -> str:
        info = self.get_info(skill_name)
        return info["category"] if info else "Technical"

    def get_type(self, skill_name: str) -> str:
        info = self.get_info(skill_name)
        return info["type"] if info else "technical"

    def get_description(self, skill_name: str) -> str:
        info = self.get_info(skill_name)
        if info and info.get("description"):
            return info["description"]
        return f"Core capability expected for modern roles requiring {skill_name}."

    def are_related(self, skill_a: str, skill_b: str) -> bool:
        ca = self.normalize(skill_a)
        cb = self.normalize(skill_b)
        if ca == cb:
            return True
        return cb in self.related_graph.get(ca, set())

    def get_related(self, skill_name: str) -> list[str]:
        canonical = self.normalize(skill_name)
        return sorted(self.related_graph.get(canonical, set()))

    def get_all_patterns(self) -> list[tuple[str, str]]:
        """Return (alias_text, canonical_name) sorted longest-first for greedy phrase extraction."""
        pairs: list[tuple[str, str]] = []
        seen: set[str] = set()
        for name, entry in self.skills.items():
            for alias in [name] + entry.get("synonyms", []):
                key = alias.lower().strip()
                if key and key not in seen:
                    seen.add(key)
                    pairs.append((alias.strip(), name))
        pairs.sort(key=lambda item: len(item[0]), reverse=True)
        return pairs


@lru_cache(maxsize=1)
def get_ontology() -> SkillOntology:
    return SkillOntology()
