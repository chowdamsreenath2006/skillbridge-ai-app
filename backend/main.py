import logging
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.ai.extractor import get_extractor_mode
from app.ai.matcher import get_engine_mode
from app.ai.ontology import get_ontology
from app.api import analytics, auth, courses, dashboard, jobs, rag, resume, roadmap, skills
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.services.seed_service import seed_database

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
logger = logging.getLogger("skillbridge")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schema exists and seed curated data idempotently
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="SkillBridge AI API",
    description="Smart Skill Gap Analyzer & Personalized Learning Platform REST API",
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request timing header & safe global error boundary
@app.middleware("http")
async def add_timing_header(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.1f}"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred. Please retry."},
    )


# Register API routers
app.include_router(auth.router)
app.include_router(resume.router)
app.include_router(jobs.router)
app.include_router(skills.router)
app.include_router(courses.router)
app.include_router(roadmap.router)
app.include_router(dashboard.router)
app.include_router(analytics.router)
app.include_router(rag.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "semantic_engine": get_engine_mode(),
        "extractor_engine": get_extractor_mode(),
        "rag_mode": "hybrid_dense_tfidf_rrf" if settings.ENABLE_SENTENCE_TRANSFORMERS else "hybrid_tfidf_rrf",
        "llm_provider": settings.LLM_PROVIDER,
        "ontology_skills_count": len(get_ontology().skills),
    }


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to SkillBridge AI API",
        "docs": "/docs",
        "health": "/api/health",
    }
