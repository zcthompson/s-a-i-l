"""Deep-ingest request, strict model-response, and report schemas."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator, model_validator

from backend.models.customer_technology import CATEGORIES, DEPLOYMENT_MODELS

MAX_EVIDENCE_CHARS = 60_000


def flatten_evidence(value: Any, label: str = "") -> list[str]:
    """Render evidence as ``label: value`` parts; unknown (null) values vanish."""
    if isinstance(value, dict):
        return [part for key, child in value.items() for part in flatten_evidence(child, str(key))]
    if isinstance(value, list):
        return [part for child in value for part in flatten_evidence(child, label)]
    if value is None or not str(value).strip():
        return []
    return [f"{label}: {value}" if label else str(value)]


# ── Request ──────────────────────────────────────────────────────────────

class RawContact(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: str = Field(..., min_length=1, max_length=255)
    buying_role: str | None = Field(None, max_length=100)
    corroborated: StrictBool = False


class RawTechnology(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: str = Field(..., min_length=1, max_length=255)


class DeepIngestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    contacts: list[RawContact] = Field(default_factory=list, max_length=200)
    technologies: list[RawTechnology] = Field(default_factory=list, max_length=200)
    profile_facts: dict[str, Any] = Field(default_factory=dict)
    notes: str | None = None
    source_ref: str | None = Field(None, max_length=500)

    def evidence_text(self) -> str:
        """The exact text the model sees and that its quotes are checked against."""
        return "\n".join(flatten_evidence(self.model_dump(exclude={"source_ref"})))

    @model_validator(mode="after")
    def _bounded(self):
        text = self.evidence_text()
        if not text:
            raise ValueError("evidence is required")
        # Rejected rather than truncated: silently ignored evidence misleads the reviewer.
        if len(text) > MAX_EVIDENCE_CHARS:
            raise ValueError(f"evidence exceeds {MAX_EVIDENCE_CHARS} characters")
        return self


# ── Model response (strict: no coercion, no extra keys) ──────────────────

class ScoredItem(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    score: int = Field(..., ge=1, le=10)
    rank: Literal["high", "medium", "low"]
    provenance: Literal["explicit", "derived", "suggested"]
    # Small models drop these sometimes; both are genuinely optional in the
    # report. Missing evidence means the item cannot be verified -> skipped.
    confidence: float | None = Field(None, ge=0.0, le=1.0)
    evidence: str = Field("", max_length=4000)


class IngestContact(ScoredItem):
    display_name: str = Field(..., min_length=1, max_length=255)
    title: str | None = Field(None, max_length=255)
    email: str | None = Field(None, max_length=255)
    phone: str | None = Field(None, max_length=50)
    department: str | None = Field(None, max_length=100)


class IngestTechnology(ScoredItem):
    name: str = Field(..., min_length=1, max_length=255)
    vendor: str | None = Field(None, max_length=255)
    # Small models emit labels outside the inventory set (e.g. "commerce",
    # "crm"): accept any string and keep only known categories; unknown maps
    # to None upstream, which the service persists as "other".
    category: str | None = Field(None, max_length=50)
    version_edition: str | None = Field(None, max_length=255)
    deployment_model: str | None = Field(None, max_length=50)
    quantity: int | None = Field(None, ge=1, le=2**31 - 1)

    @field_validator("category")
    @classmethod
    def _valid_category(cls, v):
        return v if v in CATEGORIES else None

    @field_validator("deployment_model")
    @classmethod
    def _valid_deployment_model(cls, v):
        return v if v in DEPLOYMENT_MODELS else None


class IngestFact(ScoredItem):
    field: Literal["headcount", "annual_revenue_usd", "revenue_band", "industry", "hq_location"]
    value: int | str | None

    @model_validator(mode="after")
    def _typed_value(self):
        if self.value is None:
            return self
        limit = {"headcount": 2**31 - 1, "annual_revenue_usd": 2**63 - 1}.get(self.field)
        if limit is not None:
            if not isinstance(self.value, int) or not 0 <= self.value <= limit:
                raise ValueError(f"{self.field} must be an integer between 0 and {limit}")
        elif not isinstance(self.value, str):
            raise ValueError(f"{self.field} must be a string")
        elif not 0 < len(self.value.strip()) <= (100 if self.field == "revenue_band" else 255):
            raise ValueError(f"{self.field} has an invalid length")
        return self


class DeepIngestResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    contacts: list[IngestContact]
    technologies: list[IngestTechnology]
    profile_facts: list[IngestFact]


# ── Report ───────────────────────────────────────────────────────────────

class ReportItem(BaseModel):
    knowledge_item_id: int
    kind: str
    name: str
    normalized: dict[str, Any]
    score: int
    rank: str
    provenance: str
    verification_state: str
    confidence: float | None
    evidence: str
    outcome: Literal["applied", "skipped", "suggested"]
    reason: str | None
    object_type: str | None
    object_id: int | None


class DeepIngestReport(BaseModel):
    customer_id: int
    knowledge_id: int
    source_ref: str | None
    counts: dict[str, int]
    items: list[ReportItem]
