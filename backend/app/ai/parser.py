import io
import re
from typing import Any
import pymupdf  # PyMuPDF
from docx import Document


SECTION_HEADERS = {
    "education": [
        "education",
        "academic background",
        "academics",
        "qualifications",
        "degree",
    ],
    "projects": [
        "projects",
        "academic projects",
        "personal projects",
        "key projects",
        "selected projects",
    ],
    "experience": [
        "experience",
        "work experience",
        "professional experience",
        "employment",
        "internships",
        "internship",
    ],
    "skills": [
        "skills",
        "technical skills",
        "core competencies",
        "technologies",
        "tools",
        "proficiencies",
    ],
    "summary": [
        "summary",
        "profile",
        "objective",
        "about",
        "professional summary",
    ],
    "certifications": [
        "certifications",
        "certificates",
        "awards",
        "achievements",
        "publications",
    ],
}


def extract_text_from_bytes(content: bytes, ext: str) -> str:
    """Extract readable plain text from PDF, DOCX, or TXT bytes."""
    ext = ext.lower()
    if ext == ".pdf":
        text_parts: list[str] = []
        with pymupdf.open(stream=content, filetype="pdf") as doc:
            for page in doc:
                text_parts.append(page.get_text("text"))
        return normalize_extracted_text("\n".join(text_parts))

    if ext == ".docx":
        doc = Document(io.BytesIO(content))
        lines: list[str] = []
        for para in doc.paragraphs:
            if para.text.strip():
                lines.append(para.text.strip())
        for table in doc.tables:
            for row in table.rows:
                row_vals = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if row_vals:
                    lines.append(" | ".join(row_vals))
        return normalize_extracted_text("\n".join(lines))

    if ext == ".txt":
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            text = content.decode("latin-1", errors="ignore")
        return normalize_extracted_text(text)

    raise ValueError(f"Unsupported extension: {ext}")


def normalize_extracted_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _detect_section(line: str) -> str | None:
    cleaned = re.sub(r"[:\-\u2013\u2014]+$", "", line.strip()).lower()
    if len(cleaned) > 40 or not cleaned:
        return None
    for section, headers in SECTION_HEADERS.items():
        if cleaned in headers:
            return section
    return None


def parse_resume_sections(text: str) -> dict[str, Any]:
    """Parse resume text into structured sections and calculate completeness."""
    sections: dict[str, list[str]] = {k: [] for k in SECTION_HEADERS.keys()}
    current_section: str | None = None

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        detected = _detect_section(line)
        if detected:
            current_section = detected
            continue
        if current_section:
            cleaned = re.sub(r"^[\-\*\u2022\u25cf\u00b7]\s*", "", line).strip()
            if cleaned:
                sections[current_section].append(cleaned)

    # Fallback regex detection if headers were formatted inline
    if not sections["education"]:
        edu_matches = re.findall(
            r"[^\n]*(?:b\.?tech|b\.?sc|m\.?tech|m\.?sc|bachelor|master|ph\.?d|university|institute of technology|college|cgpa|gpa)[^\n]*",
            text,
            flags=re.IGNORECASE,
        )
        sections["education"] = [m.strip() for m in edu_matches[:5]]

    if not sections["experience"]:
        exp_matches = re.findall(
            r"[^\n]*(?:intern|engineer|developer|analyst|scientist|research assistant|manager)[^\n]*(?:20\d{2}|present|current)[^\n]*",
            text,
            flags=re.IGNORECASE,
        )
        sections["experience"] = [m.strip() for m in exp_matches[:6]]

    return {
        "education": sections["education"][:10],
        "projects": sections["projects"][:14],
        "experience": sections["experience"][:14],
        "skills_lines": sections["skills"][:16],
        "summary": sections["summary"][:6],
        "certifications": sections["certifications"][:8],
    }


def calculate_completeness(
    raw_text: str,
    sections: dict[str, Any],
    skill_count: int,
) -> float:
    score = 0.0
    if re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", raw_text):
        score += 10.0
    if re.search(r"(?:\+?\d[\d\s\-()]{8,16}\d)", raw_text):
        score += 8.0
    if sections.get("summary"):
        score += 10.0
    if sections.get("education"):
        score += 16.0
    if sections.get("projects"):
        score += 16.0
    if sections.get("experience"):
        score += 16.0
    if skill_count >= 10:
        score += 24.0
    elif skill_count > 0:
        score += min(24.0, skill_count * 2.4)
    return round(min(100.0, score), 1)
