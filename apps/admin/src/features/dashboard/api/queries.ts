import type { HistoryPage } from '../../admin/dataViews';
import { useQuery } from '@tanstack/react-query';
import { getHealth, getJson, API_BASE } from '../../../shared/api/client';
import type { JavaHealth, DataSource, IngestionJob, IngestionRun, RawPayload, ValidationResult, DataVersion, RunInspection } from '../types/dto';
export type DashboardSection = 'overview' | 'jobs' | 'runs' | 'quality' | 'other';
export function useDashboardQueries(section: DashboardSection) {
  const javaHealth = useQuery({ queryKey: ['java-health'], queryFn: () => getHealth<JavaHealth>(API_BASE, '/api/health') });
  const jobs = useQuery({ queryKey: ['jobs'], queryFn: () => getJson<IngestionJob[]>(API_BASE, '/api/ingestion-jobs?activeOnly=false'), enabled: ['overview', 'jobs', 'runs'].includes(section), staleTime: 5 * 60000 });
  const sources = useQuery({ queryKey: ['sources'], queryFn: () => getJson<DataSource[]>(API_BASE, '/api/data-sources'), enabled: ['overview', 'jobs', 'runs'].includes(section), staleTime: 5 * 60000 });
  // Jobs also loads the 20-run sample so job/source drawers can link related runs.
  const runs = useQuery({ queryKey: ['runs'], queryFn: () => getJson<IngestionRun[]>(API_BASE, '/api/ingestions?limit=20'), enabled: ['overview', 'runs', 'jobs'].includes(section) });
  const openIssues = useQuery({ queryKey: ['open-issues'], queryFn: () => getJson<ValidationResult[]>(API_BASE, '/api/admin/validation/results/open?limit=50'), enabled: section === 'overview' });
  return { javaHealth, jobs, sources, runs, openIssues };
}
export function useRunDetail(id: string | null, enabled = true) {
  const run = useQuery({ queryKey: ['run', id], queryFn: () => getJson<IngestionRun>(API_BASE, `/api/ingestions/${encodeURIComponent(id!)}`), enabled: !!id && enabled });
  const payloads = useQuery({ queryKey: ['payloads', id], queryFn: () => getJson<RawPayload[]>(API_BASE, `/api/raw-payloads?runId=${encodeURIComponent(id!)}&includeBody=false`), enabled: !!id && enabled });
  return { run, payloads };
}
export function useRunInspection(id: string | null) {
  return useQuery({
    queryKey: ['run-inspection', id],
    enabled: !!id,
    queryFn: async () => {
      try {
        const data = await getJson<RunInspection | unknown>(API_BASE, `/api/admin/console/runs/${encodeURIComponent(id!)}`);
        if (!data || typeof data !== 'object' || Array.isArray(data) || !('clickedRun' in data)) return null;
        return data as RunInspection;
      } catch {
        return null;
      }
    },
  });
}

export const LINKED_LIMIT = 100;
export function useLinkedValidation(runId?: string | null, rawId?: string | null, enabled = true) {
  const params = new URLSearchParams({ size: String(LINKED_LIMIT) });
  if (runId) params.set('runId', runId);
  if (rawId) params.set('rawPayloadId', rawId);
  return useQuery({ queryKey: ['linked-validation', runId ?? null, rawId ?? null], enabled: enabled && !!(runId || rawId),
    queryFn: ({ signal }) => getJson<HistoryPage<ValidationResult>>(API_BASE, `/api/admin/validation/results/history?${params}`, signal),
    select: page => page.content });
}
export function useLinkedVersions(runId?: string | null, enabled = true) {
  return useQuery({ queryKey: ['linked-versions', runId ?? null], enabled: enabled && !!runId,
    queryFn: ({ signal }) => getJson<HistoryPage<DataVersion>>(API_BASE,
      `/api/admin/validation/data-versions/history?size=${LINKED_LIMIT}&runId=${encodeURIComponent(runId!)}`, signal),
    select: page => page.content });
}
