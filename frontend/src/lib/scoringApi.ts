/**
 * UX-47: score-governance client (review/approve/reject score history +
 * versioned dimension config). Contracts: backend/routes/scoring.py.
 *
 * lib/api.ts keeps `request()` private, so this module carries a minimal
 * wrapper that mirrors its conventions: `/api` base, Bearer token from
 * lib/auth, JSON body, FastAPI `detail` rendered into `err.message`, and the
 * HTTP status riding on the Error (`err.status`) so callers can branch on
 * 403 / 409. It deliberately imports nothing from lib/api.ts.
 */
import { getAuthToken } from './auth';

const API_BASE = '/api';

export type ScoreHistoryStatus = 'draft' | 'approved' | 'rejected';

/** One dimension inside ScoreHistory.dimension_scores (stored JSON; shape is
 *  the scoring envelope's — only name/score are relied on). */
export interface ScoreHistoryDimension {
  name?: string;
  dimension?: string;
  score?: number;
  [key: string]: unknown;
}

/** GET /scoring/history/{use_case_id}/ entry (ScoreHistory.to_dict()). */
export interface ScoreHistoryEntry {
  id: number;
  use_case_id: number;
  score: number;
  scored_at: string | null;
  scored_by: string;
  is_manual: boolean;
  reasoning: string | null;
  status: ScoreHistoryStatus | string;
  dimension_scores: ScoreHistoryDimension[] | Record<string, unknown> | null;
}

/** GET /scoring/dimensions/ entry (DimensionInfo). */
export interface DimensionInfo {
  name: string;
  weight: number;
}

/** GET/POST /scoring/dimensions/config/ entry (DimensionConfigResponse). */
export interface DimensionConfig {
  id: number;
  version: string;
  name: string;
  weight: number;
  is_active: boolean;
  created_at: string | null;
}

export interface DimensionConfigCreate {
  version: string;
  name: string;
  weight: number;
}

/** PUT /scoring/history/{id}/reject/ response. */
export interface RejectScoreResponse {
  message: string;
  status: string;
  use_case_id: number;
}

export type ScoringApiError = Error & { status?: number };

function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string' && detail) return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((e: any) => (typeof e === 'string' ? e : typeof e?.msg === 'string' ? e.msg : ''))
      .filter(Boolean);
    if (parts.length) return parts.join('; ');
  }
  return `HTTP ${status}`;
}

async function scoringRequest<T>(endpoint: string, query?: Record<string, string>, init?: RequestInit): Promise<T> {
  let url = `${API_BASE}${endpoint}`;
  if (query && Object.keys(query).length > 0) url += `?${new URLSearchParams(query).toString()}`;
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(url, { ...init, headers });
  const text = await response.text().catch(() => '');
  if (!response.ok) {
    let body: unknown;
    try { body = JSON.parse(text); } catch { body = { detail: text || response.statusText }; }
    const message = response.status === 401 ? 'Your session has expired — sign in again.' : errorMessage(body, response.status);
    throw Object.assign(new Error(message), { status: response.status }) as ScoringApiError;
  }
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export const scoringApi = {
  /** GET /scoring/dimensions/ — canonical dimensions + weights (no auth needed). */
  getDimensions: () => scoringRequest<DimensionInfo[]>('/scoring/dimensions/'),
  /** GET /scoring/dimensions/config/?version= — active config rows for a version. */
  getDimensionConfigs: (version = '1') =>
    scoringRequest<DimensionConfig[]>('/scoring/dimensions/config/', { version }),
  /** POST /scoring/dimensions/config/ — admin only; 409 when the version exists. */
  createDimensionConfig: (data: DimensionConfigCreate) =>
    scoringRequest<DimensionConfig>('/scoring/dimensions/config/', undefined, { method: 'POST', body: JSON.stringify(data) }),
  /** GET /scoring/history/{use_case_id}/ — newest first; out-of-scope = 404. */
  getHistory: (useCaseId: number) => scoringRequest<ScoreHistoryEntry[]>(`/scoring/history/${useCaseId}/`),
  /** PUT /scoring/history/{id}/approve/ — admin only; draft only (else 400). No body. */
  approve: (historyId: number) =>
    scoringRequest<unknown>(`/scoring/history/${historyId}/approve/`, undefined, { method: 'PUT' }),
  /** PUT /scoring/history/{id}/reject/ — admin only; draft only. No body (no reason field). */
  reject: (historyId: number) =>
    scoringRequest<RejectScoreResponse>(`/scoring/history/${historyId}/reject/`, undefined, { method: 'PUT' }),
};
