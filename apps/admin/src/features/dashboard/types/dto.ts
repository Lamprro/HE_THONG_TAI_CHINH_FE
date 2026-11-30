export type IngestionStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILED' | 'CANCELLED';
export interface JavaHealth { status: string; service: string }
export interface DataSource { id: number; code: string; name: string; provider: string; sourceType: string; priority: number; official: boolean; licenseStatus: string | null; baseUrl: string | null; active: boolean }
export interface IngestionJob { id: string; dataSourceId: number; dataSourceCode: string; code: string; name: string; datasetType: string; cronExpression: string | null; parameters: unknown; maxRetries: number; timeoutSeconds: number; active: boolean; createdAt: string }
export interface IngestionRun { id: string; ingestionJobId: string | null; jobCode?: string | null; jobName?: string | null; dataSourceId: number; dataSourceCode?: string | null; dataSourceName?: string | null; triggerType: string; status: IngestionStatus; startedAt: string | null; finishedAt: string | null; requestQueryParams: unknown; fetchedCount: number; insertedCount: number; updatedCount: number; skippedCount?: number | null; rejectedCount: number; errorCount: number; errorMessage: string | null; metadata: unknown; requestMethod: string | null; requestUrl: string | null; responseHttpStatus: number | null; responseContentType: string | null; createdAt: string }
export interface RawPayload { id: string; ingestionRunId: string; dataSourceId: number; externalKey: string | null; entityType: string | null; sourceSymbol: string | null; sourceUrl: string | null; contentType: string | null; body: null; checksumSha256: string | null; fetchedAt: string | null; createdAt: string }
export interface ValidationResult { id: string; validationRuleId: number; ingestionRunId: string | null; status: string; ruleCode: string; severity: string; handlingStatus: string; observedValue: string | null; expectedValue: string | null; message: string | null; checkedAt: string; rawPayloadId: string | null; resolvedByUserId: string | null; resolvedAt: string | null; resolutionNote: string | null; validationTarget?: string | null; symbol?: string | null }
export interface DataVersion { id: string; dataDomain: string | null; versionCode: string | null; status: string | null; parentDataVersionId: string | null; ingestionRunId: string | null; effectiveFrom: string | null; effectiveTo: string | null; rowCount: number | null; checksumSha256: string | null; notes: string | null; createdAt: string | null; activatedAt: string | null; symbol?: string | null; buildRunId?: string | null; buildInserted?: number | null; buildUpdated?: number | null; buildSkipped?: number | null }
export interface StorageOutcome {
  outputTable: string | null;
  versionId: string | null;
  versionCode: string | null;
  versionStatus: string | null;
  versionWrittenCount: number;
  fetchedCount: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number | null;
  skipReason: string | null;
  symbol: string | null;
  writtenPreview: Record<string, unknown>[];
  existingCount: number;
  existingPreview: Record<string, unknown>[];
  existingExactFilters: Record<string, string>;
}
export interface RunInspection {
  clickedRun: IngestionRun;
  sourceRun: IngestionRun;
  buildRuns: IngestionRun[];
  rawPayloads: RawPayload[];
  validationResults: ValidationResult[];
  versions: DataVersion[];
  storageOutcome: StorageOutcome;
}
