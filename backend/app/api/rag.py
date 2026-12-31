from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.rag_engine import (
    answer_rag_query,
    build_user_rag_index,
    get_suggested_prompts,
)
from app.api.deps import get_current_user
from app.config import settings
from app.database import get_db
from app.models.entities import RagConversationMessage, User

router = APIRouter(prefix="/api/rag", tags=["RAG AI Copilot"])


class RagChatRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1200)
    top_k: int = Field(6, ge=1, le=12)
    doc_types: list[str] | None = None


class RagSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    top_k: int = Field(8, ge=1, le=20)
    doc_types: list[str] | None = None


class RagFeedbackRequest(BaseModel):
    helpful: bool


@router.get("/status")
def rag_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    index, context, breakdown = build_user_rag_index(db, current_user)
    private_count = sum(1 for c in index.chunks if c.user_id == current_user.id)
    global_count = len(index.chunks) - private_count
    return {
        "status": "ready",
        "total_chunks": len(index.chunks),
        "global_chunks": global_count,
        "private_user_chunks": private_count,
        "breakdown": breakdown,
        "retrieval_mode": index.retrieval_mode,
        "generator_mode": settings.LLM_PROVIDER if settings.LLM_PROVIDER != "local" else "grounded_local",
        "built_at": index.built_at,
        "tenant_isolated": True,
        "target_role": context.get("target_role"),
        "suggested_prompts": get_suggested_prompts(context),
    }


@router.post("/reindex")
def rag_reindex(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    index, context, breakdown = build_user_rag_index(db, current_user)
    return {
        "message": "Knowledge base reindexed successfully.",
        "total_chunks": len(index.chunks),
        "breakdown": breakdown,
        "retrieval_mode": index.retrieval_mode,
        "built_at": index.built_at,
        "suggested_prompts": get_suggested_prompts(context),
    }


@router.post("/search")
def rag_search(
    payload: RagSearchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    index, _, _ = build_user_rag_index(db, current_user)
    results = index.search(payload.query, top_k=payload.top_k, doc_types=payload.doc_types)
    return {
        "query": payload.query,
        "retrieval_mode": index.retrieval_mode,
        "total_chunks_searched": len(index.chunks),
        "results": results,
    }


@router.post("/chat")
def rag_chat(
    payload: RagChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    question = payload.question.strip()
    user_msg = RagConversationMessage(
        user_id=current_user.id,
        role="user",
        content=question,
        citations=[],
    )
    db.add(user_msg)
    db.flush()

    result = answer_rag_query(
        db=db,
        user=current_user,
        question=question,
        top_k=payload.top_k,
        doc_types=payload.doc_types,
    )

    assistant_msg = RagConversationMessage(
        user_id=current_user.id,
        role="assistant",
        content=result["answer"],
        citations=result["citations"],
        retrieval_mode=result["retrieval_mode"],
        generator_mode=result["generator_mode"],
        latency_ms=result["latency_ms"],
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return {
        "user_message": {
            "id": user_msg.id,
            "role": "user",
            "content": user_msg.content,
            "citations": [],
            "created_at": user_msg.created_at,
        },
        "assistant_message": {
            "id": assistant_msg.id,
            "role": "assistant",
            "content": assistant_msg.content,
            "citations": assistant_msg.citations,
            "retrieval_mode": assistant_msg.retrieval_mode,
            "generator_mode": assistant_msg.generator_mode,
            "latency_ms": assistant_msg.latency_ms,
            "helpful": assistant_msg.helpful,
            "created_at": assistant_msg.created_at,
        },
        "total_chunks_searched": result["total_chunks_searched"],
        "suggested_prompts": result["suggested_prompts"],
    }


@router.get("/history")
def rag_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msgs = (
        db.query(RagConversationMessage)
        .filter(RagConversationMessage.user_id == current_user.id)
        .order_by(RagConversationMessage.created_at.asc())
        .limit(80)
        .all()
    )
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "citations": m.citations or [],
            "retrieval_mode": m.retrieval_mode,
            "generator_mode": m.generator_mode,
            "latency_ms": m.latency_ms,
            "helpful": m.helpful,
            "created_at": m.created_at,
        }
        for m in msgs
    ]


@router.delete("/history", status_code=status.HTTP_204_NO_CONTENT)
def clear_rag_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(RagConversationMessage).filter(RagConversationMessage.user_id == current_user.id).delete()
    db.commit()


@router.post("/messages/{message_id}/feedback")
def rag_feedback(
    message_id: int,
    payload: RagFeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = (
        db.query(RagConversationMessage)
        .filter(RagConversationMessage.id == message_id, RagConversationMessage.user_id == current_user.id)
        .first()
    )
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found.")
    msg.helpful = payload.helpful
    db.commit()
    return {"id": msg.id, "helpful": msg.helpful}
