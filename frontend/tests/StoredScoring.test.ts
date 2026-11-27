import { expect, it } from 'vitest';
import { storedScoring } from '../src/lib/storedScoring';
import { CANONICAL_DIMENSIONS } from '../src/lib/dimensions';
import type { UseCase } from '../src/types/use_case';
const record = { id: 12, title: 'Saved case', overall_score: 0, scores: { dimension_scores: [{ name: 'Strategy', score: 0, weight: 1 }], reasoning: 'Recorded reasoning', recommendations: ['Recorded next step'] } } as unknown as UseCase;
it('preserves valid zero scores and never invents a scoring date', () => {
  expect(storedScoring(record)?.scores).toMatchObject({ overall_score: 0, scored_at: '', reasoning: 'Recorded reasoning', dimension_scores: [{ score: 0 }] });
});
it.each([null, {}, { dimension_scores: [] }, { dimension_scores: [{ name: 'Strategy', score: '50', weight: 1 }] }, { dimension_scores: [{ name: 'Strategy', score: 101, weight: 1 }] }, { dimension_scores: [{ name: 'Strategy', score: 50, weight: -1 }] }])('withholds an absent or malformed saved breakdown: %j', scores => {
  expect(storedScoring({ ...record, scores } as UseCase)).toBeNull();
});
const flat = { data_readiness: 80, technical_feasibility: 75, organizational_readiness: 65, roi_potential: 85, risk_compliance: 70, implementation_complexity: 60 };
const flatRecord = { id: 13, title: 'Seeded case', overall_score: 74.5, scored_at: '2026-01-02T00:00:00Z', scores: flat } as unknown as UseCase;
it('restores a complete flat score dict as the canonical six dimensions', () => {
  const restored = storedScoring(flatRecord);
  expect(restored?.scores.overall_score).toBe(74.5);
  expect(restored?.scores.scored_at).toBe('2026-01-02T00:00:00Z');
  expect(restored?.scores.dimension_scores.map(({ name, score, weight }) => ({ name, score, weight }))).toEqual(
    CANONICAL_DIMENSIONS.map((d, i) => ({ name: d.name, weight: d.weight, score: [80, 75, 65, 85, 70, 60][i] })),
  );
  expect(restored?.scores.dimension_scores.map(d => d.weight)).toEqual([0.2, 0.2, 0.15, 0.2, 0.15, 0.1]);
});
it.each([
  ['missing one dimension', (({ implementation_complexity: _omit, ...rest }) => rest)(flat)],
  ['non-numeric value', { ...flat, roi_potential: '85' }],
  ['out-of-range value', { ...flat, data_readiness: 105 }],
])('withholds a flat dict with a %s', (_label, scores) => {
  expect(storedScoring({ ...flatRecord, scores } as unknown as UseCase)).toBeNull();
});
it('prefers the dimension_scores envelope when present', () => {
  const restored = storedScoring({ ...flatRecord, scores: { ...flat, dimension_scores: [{ name: 'Strategy', score: 40, weight: 1 }] } } as unknown as UseCase);
  expect(restored?.scores.dimension_scores).toEqual([{ name: 'Strategy', score: 40, weight: 1, description: '' }]);
});
