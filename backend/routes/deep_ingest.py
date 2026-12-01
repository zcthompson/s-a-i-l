"""Deep-ingest route: raw research evidence for an existing customer."""

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from backend.auth import get_user_from_request
from backend.dependencies import get_db
from backend.schemas.deep_ingest import DeepIngestReport, DeepIngestRequest
from backend.services import deep_ingest_service as service
from backend.services import sales_access
from backend.services.customer_access import read_or_404
from backend.services.knowledge_enrichment_service import EnrichmentError

router = APIRouter(tags=["deep-ingest"])


def _require_user(request: Request) -> dict:
    """Return authenticated user or 401."""
    user = get_user_from_request(request)
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user


def _require_manager(user: dict, db: Session, customer_id: int) -> None:
    """Admin or sales manager, with edit rights on this customer (404-first)."""
    read_or_404(db, user, customer_id)
    if (sales_access.effective_role(user) not in {"system_admin", "sales_manager"}
            or not sales_access.can(user, db, sales_access.CAP_EDIT, customer_id)):
        raise HTTPException(status_code=403, detail="Not authorized to modify this customer")


# Sync on purpose: the LLM call runs in the threadpool, off the event loop.
@router.post("/api/customers/{customer_id}/deep-ingest", response_model=DeepIngestReport)
def deep_ingest(request: Request, customer_id: int, payload: DeepIngestRequest,
                db: Session = Depends(get_db)):
    user = _require_user(request)
    _require_manager(user, db, customer_id)
    try:
        return service.deep_ingest(db, customer_id, payload.model_dump(), user["username"])
    except EnrichmentError as exc:
        status = 503 if exc.kind == "llm_unavailable" else 502
        raise HTTPException(status, exc.message) from exc
