import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent

load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BASE_DIR / ".env")


class Settings:
    APP_NAME: str = "SkillBridge AI"
    APP_VERSION: str = "1.0.0"
    SECRET_KEY: str = os.getenv(
        "SECRET_KEY",
        "skillbridge-ai-dev-secret-change-in-production-9f8a7b6c5d4e3f2a1b0c",
    )
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440")
    )
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL", f"sqlite:///{(BASE_DIR / 'skillbridge.db').as_posix()}"
    )
    MAX_UPLOAD_SIZE_MB: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "5"))
    MAX_UPLOAD_SIZE_BYTES: int = MAX_UPLOAD_SIZE_MB * 1024 * 1024
    ALLOWED_EXTENSIONS: set[str] = {".pdf", ".docx", ".txt"}
    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    DATASETS_DIR: Path = BASE_DIR / "datasets"
    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
        ).split(",")
        if origin.strip()
    ]
    ENABLE_SENTENCE_TRANSFORMERS: bool = (
        os.getenv("ENABLE_SENTENCE_TRANSFORMERS", "false").lower() == "true"
    )
    SENTENCE_TRANSFORMER_MODEL: str = os.getenv(
        "SENTENCE_TRANSFORMER_MODEL", "all-MiniLM-L6-v2"
    )
    # Optional LLM synthesizer for RAG (works 100% locally without any API key)
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "local").lower()  # local | ollama | openai | gemini
    LLM_MODEL: str = os.getenv("LLM_MODEL", "")
    LLM_API_KEY: str = os.getenv("LLM_API_KEY", "")
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
