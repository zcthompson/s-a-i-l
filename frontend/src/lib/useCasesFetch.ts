/**
 * V9/V10: the use-case list route defaults to limit=100, so whole-set
 * aggregates (Business Impact totals, readiness bands) must page through
 * it. Pages of `pageSize` until a short page or the record cap.
 */
import { api } from './api';
import type { UseCase } from '../types/use_case';

type ListParams = Omit<NonNullable<Parameters<typeof api.list>[0]>, 'skip' | 'limit'>;

export async function fetchAllUseCases(
  params: ListParams,
  opts: { pageSize?: number; cap?: number } = {},
): Promise<UseCase[]> {
  const pageSize = opts.pageSize ?? 1000;
  const cap = opts.cap ?? 20000;
  const all: UseCase[] = [];
  while (all.length < cap) {
    const page = await api.list({ ...params, skip: all.length, limit: pageSize });
    all.push(...page);
    if (page.length < pageSize) break;
  }
  return all.slice(0, cap);
}
