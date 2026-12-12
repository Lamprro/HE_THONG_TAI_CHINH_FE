import { systemMessage } from '../../../../../shared/apiMessages';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { ArrowDownUp, ArrowUpRight, ChevronRight, Copy, RefreshCw } from 'lucide-react';
import { API_BASE, getJson } from '../../../shared/api/client';
import { PaginatedTable, Pagination, usePagination } from '../../../shared/components/Pagination';
import { Badge, Drawer, Panel, QueryState } from '../../../shared/components/Ui';
import { dateTime, duration, safeObject, safeText, safeUrl } from '../../../shared/utils/format';
import { Records, type Row } from '../../admin/Records';
import { jobStage, runStatuses, statusLabels, statusTone, useAdminRows, versionOutput, type DataSelection } from '../../admin/dataViews';
import { LINKED_LIMIT, useLinkedValidation, useLinkedVersions, useRunDetail, useRunInspection } from '../../dashboard/api/queries';
import type { DataSource, DataVersion, IngestionJob, IngestionRun, RawPayload, ValidationResult } from '../../dashboard/types/dto';
import type { Operation } from '../../operations/OperationDrawer';

const statuses = ['ALL', 'PENDING', 'RUNNING', 'SUCCESS', 'PARTIAL_SUCCESS', 'FAILED', 'CANCELLED'];

export function RunDrawer({
  id,
  onClose,
  onOperation,
  onJob,
  onSource,
  onQuality,
  onRaw,
  onIssue,
  onOutput,
  onProcess,
  onLinkedRun,
}: {
  id: string | null;
  onClose: () => void;
  onOperation?: (operation: Operation) => void;
  onJob: (id: string) => void;
  onSource: (id: number) => void;
  onQuality: (id: string) => void;
  onRaw: (id: string) => void;
  onIssue: (issue: ValidationResult) => void;
  onOutput: (selection: DataSelection) => void;
  onProcess: (id: string) => void;
  onLinkedRun: (id: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const inspection = useRunInspection(id);
  const fallbackEnabled = inspection.isFetched && !inspection.data;
  const { run: legacyRun, payloads: legacyPayloads } = useRunDetail(id, fallbackEnabled);
  const legacyValidation = useLinkedValidation(id, null, fallbackEnabled);
  const legacyVersions = useLinkedVersions(id, fallbackEnabled);

  const legacyMeta = legacyRun.data?.metadata as { sourceVersionId?: string } | undefined;
  const legacyBuildVersionId = typeof legacyMeta?.sourceVersionId === 'string' ? legacyMeta.sourceVersionId : undefined;
  const legacyBuildVersion = useQuery({
    queryKey: ['run-build-version', legacyBuildVersionId],
    enabled: fallbackEnabled && !!legacyBuildVersionId,
    queryFn: () => getJson<{ rows: { id: string; data_domain: string; status: string; version_code: string; ingestion_run_id: string }[] }>(
      API_BASE, `/api/admin/console/data/data_versions?id=${encodeURIComponent(legacyBuildVersionId!)}&size=1`),
  });

  if (!id) return null;

  const insp = inspection.data;
  const activeRun: IngestionRun | undefined = insp?.clickedRun ?? legacyRun.data;
  const sourceRun: IngestionRun | undefined = insp?.sourceRun ?? legacyRun.data;
  const buildRuns: IngestionRun[] = insp?.buildRuns ?? [];
  const rawList: RawPayload[] = insp?.rawPayloads ?? (legacyPayloads.data ?? []);
  const validationList: ValidationResult[] = insp?.validationResults ?? (legacyValidation.data ?? []);
  const versionList: DataVersion[] = insp?.versions ?? (legacyBuildVersionId
    ? (legacyBuildVersion.data?.rows ?? []).map(item => ({
      id: item.id,
      dataDomain: item.data_domain,
      versionCode: item.version_code,
      status: item.status,
      parentDataVersionId: null,
      ingestionRunId: item.ingestion_run_id,
      effectiveFrom: null,
      effectiveTo: null,
      rowCount: null,
      checksumSha256: null,
      notes: null,
      createdAt: null,
      activatedAt: null,
    }))
    : (legacyVersions.data ?? []));
  const outcome = insp?.storageOutcome;

  const isBuildView = !!activeRun && (sourceRun?.id !== activeRun.id || !!legacyBuildVersionId
    || !!(activeRun.metadata as { sourceVersionId?: string } | undefined)?.sourceVersionId);
  const effectiveSourceRunId = sourceRun?.id ?? id;
  const activeParams = activeRun?.requestQueryParams as { operation?: string } | undefined;
  const operation = rawList[0]?.entityType ?? activeParams?.operation;
  const skippedMetric = activeRun?.skippedCount;
  const totalWritten = outcome ? outcome.insertedCount + outcome.updatedCount : 0;
  const outcomeSkipped = outcome?.skippedCount ?? null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const drawerReady = !!activeRun;
  const primaryQuery = inspection.isPending || insp ? inspection : legacyRun;
  const payloadStateQuery = inspection.isPending || insp ? inspection : legacyPayloads;
  const validationStateQuery = inspection.isPending || insp ? inspection : legacyValidation;
  const versionStateQuery = inspection.isPending || insp ? inspection : (legacyBuildVersionId ? legacyBuildVersion : legacyVersions);

  return <Drawer
    title="Lượt chạy job"
    subtitle={`${isBuildView ? 'Lượt ghi dữ liệu' : 'Lượt lấy nguồn'} · ${id}`}
    onClose={onClose}
  >
    <button className="light-button" onClick={copy}><Copy size={14}/>{copied ? 'Đã sao chép ID' : 'Sao chép ID lượt chạy'}</button>
    <QueryState query={primaryQuery}>{drawerReady && <>
      {isBuildView && sourceRun && sourceRun.id !== activeRun.id && (
        <div className="drawer-banner">
          <span>Đang mở <strong>lượt ghi dữ liệu</strong> · Dữ liệu nguồn & kiểm tra tự động lấy từ lượt nguồn <code>{sourceRun.id.slice(0, 8)}</code>.</span>
          <button className="light-button" onClick={() => onLinkedRun(sourceRun.id)}>Mở lượt lấy nguồn</button>
        </div>
      )}

      {!isBuildView && buildRuns.length > 0 && (
        <div className="drawer-banner">
          <span>Đã liên kết <strong>{buildRuns.length}</strong> lượt ghi dữ liệu · Đã ghi {Number(buildRuns[0].insertedCount) + Number(buildRuns[0].updatedCount)} · Bỏ qua {buildRuns[0].skippedCount ?? "—"}.</span>
          <button className="light-button" onClick={() => onLinkedRun(buildRuns[0].id)}>Xem lượt ghi dữ liệu</button>
        </div>
      )}

      <div className="detail-section">
        <div className="eyebrow">TỔNG QUAN</div>
        <div className="detail-grid">
          <div><span>Trạng thái</span><Badge tone={statusTone(activeRun.status)}>{statusLabels[activeRun.status] ?? activeRun.status}</Badge></div>
          <div><span>Kích hoạt</span><b>{activeRun.triggerType}</b></div>
          <div><span>Job</span><b className="break">{activeRun.jobName || activeRun.jobCode || activeRun.ingestionJobId || 'Lượt chạy trực tiếp'}</b></div>
          <div><span>Nguồn dữ liệu</span><b>{activeRun.dataSourceName || activeRun.dataSourceCode || activeRun.dataSourceId}</b></div>
        </div>
      </div>

      <div className="operation-actions">
        {activeRun.ingestionJobId && <button className="light-button" onClick={() => onJob(activeRun.ingestionJobId!)}>Xem job</button>}
        <button className="light-button" onClick={() => onSource(activeRun.dataSourceId)}>Xem nguồn dữ liệu</button>
      </div>

      <div className="detail-section">
        <div className="eyebrow">THỰC THI</div>
        {activeRun.errorMessage && <p className="state-error">{safeText(systemMessage(activeRun.errorMessage))}</p>}
        <p>Bắt đầu: {dateTime(activeRun.startedAt)}</p>
        <p>Kết thúc: {dateTime(activeRun.finishedAt)}</p>
        <p>Thời lượng: {duration(activeRun.startedAt, activeRun.finishedAt)}</p>
      </div>

      <div className="detail-section">
        <div className="eyebrow">SỐ BẢN GHI</div>
        <div className="count-grid">
          {[
            [isBuildView ? 'Đã xử lý' : 'Đã lấy', activeRun.fetchedCount],
            ...(isBuildView ? [
              ['Đã ghi', Number(activeRun.insertedCount) + Number(activeRun.updatedCount)],
              ['Thêm mới', activeRun.insertedCount],
              ['Cập nhật', activeRun.updatedCount],
              ['Bỏ qua', skippedMetric ?? '—'],
            ] : [['Đã lưu thô', activeRun.insertedCount]]),
            ['Từ chối', activeRun.rejectedCount],
            ['Lỗi', activeRun.errorCount],
          ].map(([label, value]) => <div key={String(label)}><strong>{value}</strong><span>{label}</span></div>)}
        </div>
      </div>

      <section className="detail-section run-stages">
        <h3>1. Dữ liệu nguồn</h3>
        <QueryState query={payloadStateQuery} empty="Lượt này không có raw riêng.">
          {rawList.length ? rawList.map(payload => (
            <div className="mini-record" key={payload.id}>
              <b>{payload.externalKey || payload.id}</b>
              <span>{payload.entityType || '—'} · {payload.sourceSymbol || '—'} · {payload.contentType || '—'}</span>
              <span>Payload ID: {payload.id}</span>
              <div className="operation-actions">
                <button className="light-button" onClick={() => onRaw(payload.id)}>Xem raw payload</button>
                {onOperation && <button className="light-button" onClick={() => { onClose(); onOperation({ kind: 'validate-raw', rawId: payload.id }); }}>Chạy validation</button>}
              </div>
              <span>Checksum: {payload.checksumSha256 || '—'}</span>
              <span>Lấy lúc: {dateTime(payload.fetchedAt)} · Tạo lúc: {dateTime(payload.createdAt)}</span>
            </div>
          )) : <p className="subtle">Lượt này không có raw riêng.</p>}
        </QueryState>
      </section>

      <section className="detail-section run-stages">
        <div className="run-stage-heading">
          <h3>2. Kết quả kiểm tra</h3>
          {!!validationList.length && <button className="text-button" onClick={() => onQuality(effectiveSourceRunId)}>Mở kết quả kiểm tra</button>}
        </div>
        <QueryState query={validationStateQuery} empty="Chưa có kết quả validation cho lượt chạy này.">
          {validationList.length ? validationList.map(item => (
            <button className="mini-record mini-action" key={item.id} onClick={() => onIssue(item)}>
              <b>{item.ruleCode} · {statusLabels[item.status] ?? item.status}</b>
              <span>{item.severity} · {item.handlingStatus} · {dateTime(item.checkedAt)}</span>
              <span>{safeText(systemMessage(item.message))}</span>
            </button>
          )) : <p className="subtle">Chưa có kết quả validation cho lượt chạy này.</p>}
        </QueryState>
        {validationList.length >= LINKED_LIMIT && <p className="subtle">Hiển thị tối đa {LINKED_LIMIT} kết quả.</p>}
      </section>

      <section className="detail-section run-stages">
        <div className="run-stage-heading">
          <h3>3. Ghi dữ liệu</h3>
          {!!rawList.length && <button className="text-button" onClick={() => { onClose(); onProcess(effectiveSourceRunId); }}>Tiếp tục xử lý</button>}
        </div>
        <QueryState query={versionStateQuery}>
          {versionList.length ? versionList.map(version => {
            const output = versionOutput(version.id, version.dataDomain, version.status, operation ?? undefined);
            const matchesOutcome = outcome && outcome.versionId === version.id;
            const writtenTotal = matchesOutcome ? totalWritten : 0;
            const skippedOnly = matchesOutcome && writtenTotal === 0 && (outcomeSkipped ?? 0) > 0;
            return <div key={version.id} className="run-version">
              <div><strong>{version.versionCode ?? version.id}</strong><small>{version.dataDomain ?? '—'}</small></div>
              {matchesOutcome ? (
                writtenTotal > 0
                  ? <Badge tone="green">Đã lưu {writtenTotal} dòng</Badge>
                  : skippedOnly
                    ? <Badge tone="amber">Bỏ qua {outcomeSkipped} bản ghi</Badge>
                    : <Badge tone={statusTone(version.status)}>{statusLabels[version.status ?? ''] ?? version.status}</Badge>
              ) : (
                <Badge tone={statusTone(version.status)}>{statusLabels[version.status ?? ''] ?? version.status}</Badge>
              )}
              {isBuildView && version.ingestionRunId && version.ingestionRunId !== id && (
                <button className="text-button" onClick={() => onLinkedRun(version.ingestionRunId!)}>Mở lượt lấy nguồn</button>
              )}
              {!outcome && output && (
                <button className="light-button" onClick={() => onOutput(output)}>
                  {output.exact ? 'Xem dữ liệu đã ghi' : 'Xem thành phần rổ chỉ số'}
                </button>
              )}
            </div>;
          }) : <p className="subtle">Chưa có phiên bản liên kết.</p>}
        </QueryState>

        {buildRuns.length > 0 && (
          <div className="run-preview">
            {buildRuns.map(b => (
              <div className="mini-record" key={b.id}>
                <b>{b.jobName || b.jobCode || 'Lượt ghi dữ liệu'} · {statusLabels[b.status] ?? b.status}</b>
                <span>Thêm mới: {b.insertedCount} · Cập nhật: {b.updatedCount} · Bỏ qua: {b.skippedCount ?? "—"} · {dateTime(b.startedAt)}</span>
                {b.id !== activeRun.id && <button className="text-button" onClick={() => onLinkedRun(b.id)}>Xem lượt ghi dữ liệu</button>}
              </div>
            ))}
          </div>
        )}

        {outcome && (buildRuns.length > 0 || outcome.versionWrittenCount > 0 || outcome.existingCount > 0) && (
          <>
            <div className="run-outcome-note">
              {buildRuns.length > 0 && <strong>
                Đã ghi {totalWritten} dòng{outcome.outputTable ? ` vào ${outcome.outputTable}` : ''}
                {' · '}Thêm mới {outcome.insertedCount} · Cập nhật {outcome.updatedCount} · Bỏ qua {outcomeSkipped ?? '—'}
              </strong>}
              {outcome.skipReason && <p>{systemMessage(outcome.skipReason)}</p>}
            </div>

            {outcome.writtenPreview.length > 0 && outcome.outputTable && (
              <div className="run-preview">
                <div className="run-preview-head">
                  <strong>Dữ liệu đang gắn với lượt chạy ({outcome.versionWrittenCount.toLocaleString('vi-VN')} dòng)</strong>
                  <button className="light-button" onClick={() => onOutput({
                    table: outcome.outputTable!,
                    ...(outcome.versionId ? { exact: { data_version_id: outcome.versionId } } : {}),
                  })}>Xem dữ liệu đã ghi</button>
                </div>
                <Records rows={outcome.writtenPreview as Row[]}/>
              </div>
            )}

            {(outcome.existingPreview.length > 0 || outcome.existingCount > 0) && outcome.outputTable && (
              <div className="run-preview">
                <div className="run-preview-head">
                  <strong>Dữ liệu liên quan hiện có ({outcome.existingCount.toLocaleString('vi-VN')} dòng{outcome.symbol ? ` · ${outcome.symbol}` : ''})</strong>
                  <button className="light-button" onClick={() => onOutput({
                    table: outcome.outputTable!,
                    ...(Object.keys(outcome.existingExactFilters ?? {}).length
                      ? { exact: outcome.existingExactFilters }
                      : outcome.symbol ? { search: outcome.symbol } : {}),
                  })}>Tra cứu dữ liệu liên quan</button>
                </div>
                {outcome.existingPreview.length > 0 && <Records rows={outcome.existingPreview as Row[]}/>}
              </div>
            )}
          </>
        )}
      </section>

      <details className="detail-section run-diagnostics">
        <summary>Yêu cầu nguồn và chẩn đoán</summary>
        <p>Phương thức: {activeRun.requestMethod || '—'}</p>
        <p>URL: {safeUrl(activeRun.requestUrl)}</p>
        <p>HTTP status: {activeRun.responseHttpStatus ?? '—'}</p>
        <p>Content type: {activeRun.responseContentType || '—'}</p>
        <pre>{safeObject(activeRun.requestQueryParams)}</pre>
        <pre>{safeObject(activeRun.metadata)}</pre>
      </details>
    </>}</QueryState>
  </Drawer>;
}

export function RunsPanel({ runs, jobs, sources, onSelect, compact = false, onViewAll }: { runs: UseQueryResult<IngestionRun[]>; jobs?: IngestionJob[]; sources?: DataSource[]; onSelect: (id: string) => void; compact?: boolean; onViewAll?: () => void }) {
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [descending, setDescending] = useState(true);
  const rows = useMemo(() => [...(runs.data || [])].filter(run => {
    const job = jobs?.find(item => item.id === run.ingestionJobId);
    const source = sources?.find(item => item.id === run.dataSourceId);
    return (status === 'ALL' || run.status === status) && `${run.id} ${job?.name || ''} ${job?.code || ''} ${run.ingestionJobId || ''} ${source?.name || ''}`.toLowerCase().includes(search.toLowerCase());
  }).sort((a, b) => (new Date(a.startedAt || a.createdAt).getTime() - new Date(b.startedAt || b.createdAt).getTime()) * (descending ? -1 : 1)), [runs.data, jobs, sources, status, search, descending]);
  const visible = compact ? rows.slice(0, 6) : rows;
  return <Panel title={compact ? 'Lượt chạy gần đây' : 'Lượt chạy nguồn'} note={compact ? '20 lượt mới nhất · hiển thị tối đa 6' : '20 lượt mới nhất · tìm kiếm, sắp xếp và lọc chỉ áp dụng trên 20 lượt này'} action={compact ? <button className="text-button" onClick={onViewAll}>Xem tất cả <ArrowUpRight size={14}/></button> : <button className="text-button" disabled={runs.isFetching} onClick={() => runs.refetch()}><RefreshCw size={14}/>{runs.isFetching ? 'Đang tải…' : 'Tải lại'}</button>}>
    {!compact && <div className="toolbar filters"><label>Tìm kiếm <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Job, nguồn hoặc run ID"/></label><label>Trạng thái <select value={status} onChange={event => setStatus(event.target.value)}>{statuses.map(value => <option key={value} value={value}>{value === 'ALL' ? 'Tất cả trạng thái' : value}</option>)}</select></label><button className="light-button" onClick={() => setDescending(!descending)}><ArrowDownUp size={14}/> {descending ? 'Mới nhất trước' : 'Cũ nhất trước'}</button><span className="subtle">{runs.data ? `${rows.length} / ${runs.data.length} lượt` : '—'}</span></div>}
    <QueryState query={runs} empty="Chưa có lượt chạy nào."><div className="table-scroll"><PaginatedTable><thead><tr><th>Job / Nguồn</th><th>Trạng thái</th>{!compact && <th>Kích hoạt</th>}<th>Bắt đầu</th><th>Thời lượng</th><th>Đã lấy</th>{!compact && <th>Thêm mới</th>}<th>Lỗi</th><th></th></tr></thead><tbody>{visible.map(run => { const job = jobs?.find(item => item.id === run.ingestionJobId); const source = sources?.find(item => item.id === run.dataSourceId); return <tr key={run.id} tabIndex={0} onClick={() => onSelect(run.id)} onKeyDown={event => event.key === 'Enter' && onSelect(run.id)}><td><strong>{job?.name || run.ingestionJobId || 'Không có job'}</strong><small>{source?.name || `Nguồn #${run.dataSourceId}`}</small></td><td><Badge tone={statusTone(run.status)}>{statusLabels[run.status] ?? run.status}</Badge></td>{!compact && <td>{run.triggerType}</td>}<td>{dateTime(run.startedAt)}</td><td>{duration(run.startedAt, run.finishedAt)}</td><td>{run.fetchedCount}</td>{!compact && <td>{run.insertedCount}</td>}<td>{run.errorCount}</td><td><ChevronRight size={16}/></td></tr>; })}</tbody></PaginatedTable></div>{rows.length === 0 && <div className="state-empty">Không có lượt chạy khớp bộ lọc.</div>}</QueryState>
  </Panel>;
}

export function JobRunHistory({ jobs, sources, initialJobId, onRun }: {
  jobs: UseQueryResult<IngestionJob[]>; sources?: DataSource[];
  initialJobId?: string; onRun: (id: string) => void;
}) {
  const [jobId, setJobId] = useState(initialJobId ?? '');
  const [scope, setScope] = useState<'all' | 'source' | 'processing'>('all');
  const [search, setSearch] = useState('');
  const [runQuery, setRunQuery] = useState('');
  const [appliedRunQuery, setAppliedRunQuery] = useState('');
  const [status, setStatus] = useState('');
  const { page, size, setPage, changeSize } = usePagination();
  const jobsById = useMemo(() => new Map(jobs.data?.map(job => [job.id, job])), [jobs.data]);
  const sourcesById = useMemo(() => new Map(sources?.map(source => [String(source.id), source.name])), [sources]);
  const term = search.trim().toLowerCase();
  const choices = [...(jobs.data ?? [])].filter(job => {
    if (job.id === jobId) return true;
    return (scope === 'all' || jobStage(job) === scope) && `${job.name} ${job.code}`.toLowerCase().includes(term);
  }).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const ready = scope === 'all' || !!jobId;
  const params = new URLSearchParams();
  if (jobId) params.set('ingestion_job_id', jobId);
  if (status) params.set('status', status);
  if (appliedRunQuery.trim()) params.set('search', appliedRunQuery.trim());
  const history = useAdminRows('ingestion_runs', page, size, params.toString(), { enabled: ready });
  const total = history.data?.total ?? 0;

  return <Panel title="Lịch sử job" action={<button className="text-button" disabled={!ready || history.isFetching} onClick={() => history.refetch()}>
    <RefreshCw size={14}/> Tải lại</button>}>
    <form className="ledger-filters" onSubmit={e => { e.preventDefault(); setPage(0); setAppliedRunQuery(runQuery); }}>
      <label>Nhóm job<select aria-label="Nhóm job" value={scope} onChange={event => {
        setScope(event.target.value as typeof scope); setJobId(''); setSearch(''); setPage(0);
      }}>
        <option value="all">Tất cả lượt chạy</option>
        <option value="source">Lấy dữ liệu</option>
        <option value="processing">Xử lý & ghi dữ liệu</option>
      </select></label>
      <label>Tìm job<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Tên hoặc mã job"/></label>
      <label>Job<select aria-label="Job" value={jobId} disabled={jobs.isPending} onChange={event => { setJobId(event.target.value); setPage(0); }}>
        <option value="">{jobs.isPending ? 'Đang tải job…' : scope === 'all' ? 'Tất cả job' : 'Chọn job để xem lịch sử'}</option>
        {jobId && !jobsById.has(jobId) && <option value={jobId}>{jobId}</option>}
        {choices.map(job => <option key={job.id} value={job.id}>{job.name} · {job.code}</option>)}
      </select></label>
      <label>Trạng thái<select aria-label="Trạng thái" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
        <option value="">Tất cả</option>{runStatuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}
      </select></label>
      <label>Tìm mã CK / run ID<input value={runQuery} maxLength={100} onChange={event => setRunQuery(event.target.value)} placeholder="VD: VNM hoặc UUID"/></label>
      <div className="ledger-actions">
        <button className="primary-button">Lọc</button>
      </div>
    </form>
    {jobs.isError && <p role="alert">Không tải được danh sách job. <button className="text-button" onClick={() => jobs.refetch()}>Thử lại</button></p>}
    {term && !choices.some(job => `${job.name} ${job.code}`.toLowerCase().includes(term)) && <p className="state-empty">Không có job khớp tên hoặc mã.</p>}
    {!ready ? <p className="state-empty">Chọn một job để xem các lần chạy.</p> : <QueryState query={history}>
      {history.data?.rows?.length ? <div className="table-scroll"><table className="ledger-table">
        <thead><tr><th>Job / Nguồn</th><th>Trạng thái</th><th>Bắt đầu</th><th>Đã lấy</th><th>Đã lưu</th><th>Bỏ qua</th><th>Lỗi</th><th>Chi tiết</th></tr></thead>
        <tbody>{history.data.rows.map(row => {
          const job = jobsById.get(String(row.ingestion_job_id));
          const sourceName = sourcesById.get(String(row.data_source_id)) ?? safeText(String(row.source_code ?? row.data_source_id ?? ''));
          const rowStatus = String(row.status ?? '');
          const inserted = Number(row.inserted_count ?? 0);
          const updated = Number(row.updated_count ?? 0);
          const skipped = row.skipped_count == null ? null : Number(row.skipped_count);
          const req = row.request_query_params as { symbol?: string } | undefined;
          return <tr key={String(row.id)}>
            <td>
              <button className="text-button ledger-job" onClick={() => onRun(String(row.id))}>{job?.name ?? 'Lượt chạy trực tiếp'}</button>
              <small>{job ? `${jobStage(job) === 'source' ? 'Lấy nguồn' : 'Xử lý'} · ${job.code} · ${sourceName}` : sourceName}{req?.symbol ? ` · ${req.symbol}` : ''}</small>
            </td>
            <td><Badge tone={statusTone(rowStatus)}>{statusLabels[rowStatus] ?? rowStatus}</Badge></td>
            <td>{dateTime(String(row.started_at ?? ''))}</td>
            <td>{String(row.fetched_count ?? '—')}</td>
            <td>{inserted + updated}{updated > 0 ? <small> (+{updated} cập nhật)</small> : null}</td>
            <td>{skipped != null && skipped > 0 ? <Badge tone="amber">{skipped}</Badge> : skipped ?? '—'}</td>
            <td>{String(row.error_count ?? '—')}</td>
            <td><button className="light-button" onClick={() => onRun(String(row.id))}>Mở lượt chạy</button></td>
          </tr>;
        })}</tbody>
      </table></div> : <p className="state-empty">Không có lượt chạy phù hợp.</p>}
      <Pagination page={page} size={size} total={total} onPage={setPage} onSize={changeSize} busy={history.isFetching}/>
    </QueryState>}
  </Panel>;
}
