import re
import uuid
from pathlib import Path
from fastapi import HTTPException, UploadFile, status
from app.config import settings

FILENAME_SAFE_RE = re.compile(r"[^a-zA-Z0-9._-]")


def sanitize_filename(filename: str) -> str:
    base = Path(filename).name
    cleaned = FILENAME_SAFE_RE.sub("_", base)
    return cleaned[:120] or "upload"


async def validate_and_read_upload(file: UploadFile) -> tuple[str, str, bytes]:
    """Validate extension, content presence, and file size limit."""
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must have a valid filename.",
        )

    ext = Path(file.filename).suffix.lower()
    if ext not in settings.ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(settings.ALLOWED_EXTENSIONS))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed formats: {allowed}",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    safe_name = sanitize_filename(file.filename)
    return safe_name, ext, content


def save_private_upload(content: bytes, ext: str) -> str:
    """Persist uploaded resume in a non-public directory under a UUID filename."""
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    dest = (settings.UPLOAD_DIR / stored_name).resolve()
    if settings.UPLOAD_DIR.resolve() not in dest.parents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid storage path.",
        )
    dest.write_bytes(content)
    return stored_name
