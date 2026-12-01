// Mirrors backend/schemas/deep_ingest.py.

export interface DeepIngestPayload {
  contacts: { name: string; buying_role?: string | null; corroborated: boolean }[];
  technologies: { name: string }[];
  profile_facts: Record<string, unknown>;
  notes?: string | null;
  source_ref?: string | null;
}

export type DeepIngestOutcome = 'applied' | 'skipped' | 'suggested';

export interface DeepIngestItem {
  knowledge_item_id: number;
  kind: string;
  name: string;
  normalized: Record<string, unknown>;
  score: number;
  rank: string;
  provenance: string;
  verification_state: string;
  confidence: number | null;
  evidence: string;
  outcome: DeepIngestOutcome;
  reason: string | null;
  object_type: string | null;
  object_id: number | null;
}

export interface DeepIngestReport {
  customer_id: number;
  knowledge_id: number;
  source_ref: string | null;
  counts: { total: number } & Record<DeepIngestOutcome, number>;
  items: DeepIngestItem[];
}
