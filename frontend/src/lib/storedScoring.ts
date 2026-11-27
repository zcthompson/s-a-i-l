import type { DimensionScore, ScoredUseCaseResponse, UseCase } from '../types/use_case';
import { CANONICAL_DIMENSIONS, normalizeDimensionKey } from './dimensions';

const validScore = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;

/**
 * Build the breakdown from a flat `{dimension_key: score}` dict (the seeded /
 * historical shape). A complete flat dict is a recorded score, not a
 * fabrication; a partial or malformed one is withheld (null).
 */
function flatDimensions(saved: Record<string, unknown>): DimensionScore[] | null {
  const byNorm = new Map<string, unknown>();
  for (const [key, value] of Object.entries(saved)) byNorm.set(normalizeDimensionKey(key), value);
  const dimensions: DimensionScore[] = [];
  for (const canonical of CANONICAL_DIMENSIONS) {
    const score = byNorm.get(normalizeDimensionKey(canonical.name));
    if (!validScore(score)) return null;
    dimensions.push({ name: canonical.name, score, weight: canonical.weight, description: '' });
  }
  return dimensions;
}

/** Restore only a complete saved breakdown; never fabricate scores or dates. */
export function storedScoring(useCase: UseCase): ScoredUseCaseResponse | null {
  const saved = useCase.scores;
  if (!saved || typeof saved !== 'object') return null;
  const overall = useCase.overall_score ?? saved.overall_score;
  if (!validScore(overall)) return null;
  if (!Array.isArray(saved.dimension_scores)) {
    const flat = flatDimensions(saved);
    return flat ? envelope(useCase, saved, flat, overall) : null;
  }
  if (saved.dimension_scores.length === 0) return null;
  const dimensions: DimensionScore[] = [];
  for (const dimension of saved.dimension_scores) {
    if (!dimension || typeof dimension !== 'object' || typeof dimension.name !== 'string' || !dimension.name.trim() || !validScore(dimension.score) || typeof dimension.weight !== 'number' || !Number.isFinite(dimension.weight) || dimension.weight < 0 || dimension.weight > 1) return null;
    dimensions.push({ name: dimension.name, score: dimension.score, weight: dimension.weight, description: typeof dimension.description === 'string' ? dimension.description : '' });
  }
  return envelope(useCase, saved, dimensions, overall);
}

function envelope(useCase: UseCase, saved: Record<string, unknown>, dimensions: DimensionScore[], overall: number): ScoredUseCaseResponse {
  return {
    use_case: useCase,
    scores: {
      dimension_scores: dimensions,
      overall_score: overall,
      reasoning: typeof saved.reasoning === 'string' ? saved.reasoning : '',
      scored_at: useCase.scored_at || (typeof saved.scored_at === 'string' ? saved.scored_at : ''),
      recommendations: Array.isArray(saved.recommendations) ? saved.recommendations.filter((item): item is string => typeof item === 'string') : [],
    },
  };
}
