import { systemMessage } from '../../../../../shared/apiMessages';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ArrowUpRight, ChevronRight, RefreshCw, RotateCcw, Wrench } from 'lucide-react';
import { API_BASE, getJson, requestJson } from '../../../shared/api/client';
import { Pagination, usePagination } from '../../../shared/components/Pagination';
import { Badge, Drawer, Panel, QueryState } from '../../../shared/components/Ui';
import { dateTime, safeText } from '../../../shared/utils/format';
import { Records, type Row } from '../../admin/Records';
import type { WorkflowSelection } from '../../admin/WorkflowPage';
import { statusLabels, statusTone, tableStatuses, useAdminRows, versionOutput, type DataSelection } from '../../admin/dataViews';
import type { DataVersion, ValidationResult } from '../../dashboard/types/dto';
import { adminApi, useAdminMutation } from '../../operations/api';
import type { ValidationRule } from '../../operations/contracts';

const severities = ['CRITICAL', 'ERROR', 'WARNING', 'INFO'] as const;
const handlingOptions = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'IGNORED'] as const;
const domains = ['MARKET_PRICE', 'MARKET_INDEX', 'FINANCIAL_STATEMENT', 'FINANCIAL_METRIC', 'MACRO', 'NEWS_DATA', 'MARKET_FOREIGN', 'SECURITY_REFERENCE', 'LLM_OUTPUT'] as const;

const severityTone = (severity: string) => ['CRITICAL', 'HIGH', 'ERROR'].includes(severity.toUpperCase()) ? 'red' : severity.toUpperCase() === 'INFO' ? 'neutral' : 'amber';
const str = (value: unknown) => value == null ? null : String(value);
const num = (value: unknown) => value == null || value === '' ? null : Number(value);

function toValidationResult(row: Row): ValidationResult {
  return {
    id: String(row.id ?? ''),
    validationRuleId: Number(row.validation_rule_id ?? row.validationRuleId ?? 0),
    ingestionRunId: str(row.ingestion_run_id ?? row.ingestionRunId),
    status: String(row.result_status ?? row.status ?? ''),
    ruleCode: String(row.rule_code ?? row.ruleCode ?? ''),
    severity: String(row.severity ?? 'INFO'),
    handlingStatus: String(row.handling_status ?? row.handlingStatus ?? 'OPEN'),
    observedValue: str(row.observed_value ?? row.observedValue),
    expectedValue: str(row.expected_value ?? row.expectedValue),
    message: str(row.message),
    checkedAt: String(row.checked_at ?? row.checkedAt ?? ''),
    rawPayloadId: str(row.raw_payload_id ?? row.rawPayloadId),
    resolvedByUserId: str(row.resolved_by_user_id ?? row.resolvedByUserId),
    resolvedAt: str(row.resolved_at ?? row.resolvedAt),
    resolutionNote: str(row.resolution_note ?? row.resolutionNote),
    validationTarget: str(row.validation_target ?? row.validationTarget),
    symbol: str(row.symbol),
  };
}

function toDataVersion(row: Row): DataVersion {
  return {
    id: String(row.id ?? ''),
    dataDomain: str(row.data_domain ?? row.dataDomain),
    versionCode: str(row.version_code ?? row.versionCode),
    status: str(row.status),
    parentDataVersionId: str(row.parent_data_version_id ?? row.parentDataVersionId),
    ingestionRunId: str(row.ingestion_run_id ?? row.ingestionRunId),
    effectiveFrom: str(row.effective_from ?? row.effectiveFrom),
    effectiveTo: str(row.effective_to ?? row.effectiveTo),
    rowCount: num(row.row_count ?? row.rowCount),
    checksumSha256: str(row.checksum_sha256 ?? row.checksumSha256),
    notes: str(row.notes),
    createdAt: str(row.created_at ?? row.createdAt),
    activatedAt: str(row.activated_at ?? row.activatedAt),
    symbol: str(row.symbol),
    buildRunId: str(row.build_run_id ?? row.buildRunId),
    buildInserted: num(row.build_inserted ?? row.buildInserted),
    buildUpdated: num(row.build_updated ?? row.buildUpdated),
    buildSkipped: num(row.build_skipped ?? row.buildSkipped),
  };
}

function toValidationRule(row: Row): ValidationRule {
  return {
    id: Number(row.id ?? 0),
    code: String(row.code ?? ''),
    name: String(row.name ?? ''),
    dataDomain: String(row.data_domain ?? row.dataDomain ?? ''),
    severity: String(row.severity ?? 'ERROR'),
    ruleType: String(row.rule_type ?? row.ruleType ?? ''),
    ruleConfig: row.rule_config ?? row.ruleConfig ?? {},
    description: str(row.description),
    isActive: typeof row.is_active === 'boolean' ? row.is_active : typeof row.isActive === 'boolean' ? row.isActive : null,
    createdAt: String(row.created_at ?? row.createdAt ?? ''),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? ''),
    executorKey: String(row.executor_key ?? row.executorKey ?? ''),
  };
}

const refreshButton = (fetching: boolean, onRefetch: () => void) => (
  <button type="button" className="text-button" disabled={fetching} onClick={onRefetch}>
    <RefreshCw size={14}/>{fetching ? 'Đang tải…' : 'Tải lại'}
  </button>
);

function buildValidationQuery(
  runFilter: string | null | undefined,
  rawFilter: string | null | undefined,
  filters: { search: string; status: string; target: string; severity: string; handling: string },
) {
  const params = new URLSearchParams();
  if (runFilter) params.set('runId', runFilter);
  if (rawFilter) params.set('raw_payload_id', rawFilter);
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.status) params.set('status', filters.status);
  if (filters.target) params.set('validation_target', filters.target);
  if (filters.severity) params.set('severity', filters.severity);
  if (filters.handling) params.set('handling_status', filters.handling);
  return params.toString();
}

function buildVersionQuery(
  runFilter: string | null | undefined,
  filters: { search: string; domain: string; status: string },
) {
  const params = new URLSearchParams();
  if (runFilter) params.set('runId', runFilter);
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.domain) params.set('data_domain', filters.domain);
  if (filters.status) params.set('status', filters.status);
  return params.toString();
}

function buildRuleQuery(filters: { search: string; domain: string; severity: string; active: string }) {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set('search', filters.search.trim());
  if (filters.domain) params.set('data_domain', filters.domain);
  if (filters.severity) params.set('severity', filters.severity);
  if (filters.active) params.set('is_active', filters.active);
  return params.toString();
}

export function IssuesPreview({ issues, onSelect, onViewAll }: {
  issues: UseQueryResult<ValidationResult[]>; onSelect: (issue: ValidationResult) => void; onViewAll: () => void;
}) {
  return <Panel title="Lỗi validation đang mở" note="50 lỗi mới nhất · hiển thị tối đa 6" action={<button className="text-button" onClick={onViewAll}>Xem tất cả <ArrowUpRight size={14}/></button>}>
    <QueryState query={issues} empty="Không có lỗi validation đang mở.">
      <div className="record-list">
        {issues.data?.slice(0, 6).map(issue => (
          <button className="record-row" key={issue.id} onClick={() => onSelect(issue)}>
            <span className="severity-dot"/>
            <span><strong>{issue.ruleCode}</strong><small>{safeText(systemMessage(issue.message))}</small><em>{issue.status} · {(issue.rawPayloadId || '—')} · {dateTime(issue.checkedAt)}</em></span>
            <Badge tone={severityTone(issue.severity)}>{issue.severity}</Badge>
          </button>
        ))}
      </div>
    </QueryState>
  </Panel>;
}

export function ValidationDrawer({ issue, onClose, onRun, onRaw, onWorkflow }: {
  issue: ValidationResult | null; onClose: () => void; onRun: (id: string) => void; onRaw: (id: string) => void; onWorkflow?: (selection: WorkflowSelection) => void;
}) {
  const [note, setNote] = useState('');
  const client = useQueryClient();
  const reviewPath = issue ? `/api/admin/console/issues/${encodeURIComponent(issue.id)}/reviews` : '';
  const reviews = useQuery({
    queryKey: ['issue-reviews', issue?.id],
    enabled: !!issue,
    queryFn: async () => {
      try {
        const rows = await getJson<Row[] | unknown>(API_BASE, reviewPath);
        return Array.isArray(rows) ? rows : [];
      } catch {
        return [];
      }
    },
  });
  const save = useMutation({
    mutationFn: () => requestJson(API_BASE, reviewPath, 'POST', { reason: note.trim() }),
    retry: false,
    onSuccess: async () => {
      setNote('');
      await Promise.all([
        reviews.refetch(),
        client.invalidateQueries({ queryKey: ['admin-rows'] }),
        client.invalidateQueries({ queryKey: ['results'] }),
        client.invalidateQueries({ queryKey: ['open-issues'] }),
        client.invalidateQueries({ queryKey: ['run-inspection'] }),
      ]);
    },
  });

  if (!issue) return null;
  return <Drawer title={issue.ruleCode} subtitle={`Kết quả validation ${issue.id}`} onClose={onClose}>
    <div className="detail-grid">
      <div><span>Mức độ</span><Badge tone={severityTone(issue.severity)}>{issue.severity}</Badge></div>
      <div><span>Kết quả</span><Badge tone={statusTone(issue.status)}>{statusLabels[issue.status] ?? issue.status}</Badge></div>
      <div><span>Xử lý</span><b>{issue.handlingStatus}</b></div>
      <div><span>Đối tượng</span><b>{issue.validationTarget || '—'}</b></div>
      <div><span>Mã chứng khoán</span><b>{issue.symbol || '—'}</b></div>
      <div><span>Kiểm tra lúc</span><b>{dateTime(issue.checkedAt)}</b></div>
      <div><span>Luật ID</span><b>{issue.validationRuleId}</b></div>
      <div><span>Raw payload ID</span><b className="break">{(issue.rawPayloadId || '—')}</b></div>
    </div>
    <div className="detail-section"><div className="eyebrow">THÔNG BÁO</div><p>{safeText(systemMessage(issue.message))}</p></div>
    <div className="detail-section"><div className="eyebrow">GIÁ TRỊ THỰC TẾ / KỲ VỌNG</div><p>Thực tế: {safeText(issue.observedValue)}</p><p>Kỳ vọng: {safeText(issue.expectedValue)}</p></div>
    {issue.resolutionNote && <div className="detail-section"><div className="eyebrow">GHI CHÚ XỬ LÝ MỚI NHẤT</div><p>{safeText(issue.resolutionNote)}</p></div>}
    <div className="detail-section"><div className="eyebrow">BẢN GHI LIÊN QUAN</div><p>Người xử lý: {issue.resolvedByUserId || '—'}</p><p>Xử lý lúc: {dateTime(issue.resolvedAt)}</p><p className="break">Lượt chạy ID: {issue.ingestionRunId || '—'}</p></div>
    {issue.status === 'FAIL' && issue.handlingStatus === 'OPEN' && issue.ingestionRunId && onWorkflow && (
      <div className="detail-section" style={{ background: 'var(--panel-alt, #f8fafc)', padding: '0.75rem', borderRadius: '4px', border: '1px solid var(--border, #e2e8f0)' }}>
        <div className="eyebrow">KHẮC PHỤC LỖI QUA WORKFLOW</div>
        <p style={{ margin: '0.25rem 0 0.5rem', fontSize: '0.875rem' }}>Chọn hướng khắc phục cho lượt chạy <code>{issue.ingestionRunId}</code>:</p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="primary-button" title="Chạy lại với payload đã lưu trong database" onClick={() => { onClose(); onWorkflow({ mode: 'PROCESS_RUN', runId: issue.ingestionRunId!, reason: `Xử lý lại payload đã lưu cho lỗi ${issue.ruleCode} (${issue.ingestionRunId})` }); }}><Wrench size={14}/> Xử lý lại (PROCESS_RUN)</button>
          <button className="light-button" title="Lấy lại dữ liệu từ nhà cung cấp nguồn" onClick={() => { onClose(); onWorkflow({ mode: 'REPLAY_RUN', runId: issue.ingestionRunId!, reason: `Lấy lại từ nguồn cho lỗi ${issue.ruleCode} (${issue.ingestionRunId})` }); }}><RotateCcw size={14}/> Lấy lại từ nguồn (REPLAY_RUN)</button>
        </div>
      </div>
    )}
    <div className="operation-actions">
      {issue.rawPayloadId && <button className="light-button" onClick={() => onRaw(issue.rawPayloadId!)}>Xem raw payload</button>}
      {issue.ingestionRunId && <button className="light-button" onClick={() => { onClose(); onRun(issue.ingestionRunId!); }}>Xem lượt chạy <ArrowUpRight size={14}/></button>}
    </div>
    <div className="detail-section">
      <div className="eyebrow">ĐIỀU TRA VÀ GHI CHÚ XỬ LÝ</div>
      <label className="ledger-field">Ghi chú xử lý
        <textarea aria-label="Ghi chú xử lý" rows={3} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder="Nhập kết quả điều tra hoặc hướng xử lý..."/>
      </label>
      <div className="operation-actions">
        <button className="primary-button" disabled={!note.trim() || save.isPending} onClick={() => save.mutate()}>Lưu ghi chú</button>
      </div>
      {save.error && <p className="state-error" role="alert">{save.error.message}</p>}
      <QueryState query={reviews} empty="Chưa có ghi chú điều tra cho kết quả này.">
        <Records rows={reviews.data ?? []}/>
      </QueryState>
    </div>
  </Drawer>;
}

function RuleEditDrawer({ rule, onClose, onSaved }: { rule: ValidationRule; onClose: () => void; onSaved: (updated: ValidationRule) => void }) {
  const [name, setName] = useState(rule.name);
  const [severity, setSeverity] = useState(rule.severity);
  const [active, setActive] = useState(rule.isActive ?? true);
  const [description, setDescription] = useState(rule.description ?? '');
  const [configText, setConfigText] = useState(() => JSON.stringify(rule.ruleConfig ?? {}, null, 2));
  const [validationError, setValidationError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const mutation = useAdminMutation((payload: Parameters<typeof adminApi.updateRule>[1]) => adminApi.updateRule(rule.id, payload));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setValidationError('');
    setSavedNotice('');
    if (!name.trim()) {
      setValidationError('Tên luật không được để trống.');
      return;
    }
    let parsedConfig: Record<string, unknown>;
    try {
      const value = configText.trim() ? JSON.parse(configText) : {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        setValidationError('Cấu hình luật (JSON) phải là JSON object.');
        return;
      }
      parsedConfig = value as Record<string, unknown>;
    } catch {
      setValidationError('Cấu hình luật (JSON) không hợp lệ.');
      return;
    }
    try {
      const updated = await mutation.mutateAsync({
        name: name.trim(),
        severity: severity as 'CRITICAL' | 'ERROR' | 'WARNING' | 'INFO',
        description: description.trim() || null,
        active,
        ruleConfig: parsedConfig,
      });
      setSavedNotice('Đã lưu cập nhật luật validation.');
      onSaved(updated);
    } catch (error) {
      setValidationError(error instanceof Error ? error.message : 'Không thể cập nhật luật validation.');
    }
  };

  return <Drawer title={`Luật · ${rule.code}`} subtitle={`ID #${rule.id}`} onClose={onClose}>
    <div className="detail-grid">
      <div><span>Mã luật</span><b className="break">{rule.code}</b></div>
      <div><span>Domain</span><b>{rule.dataDomain}</b></div>
      <div><span>Loại</span><b>{rule.ruleType}</b></div>
      <div><span>Executor</span><b className="break">{rule.executorKey || '—'}</b></div>
      <div><span>Tạo lúc</span><b>{dateTime(rule.createdAt)}</b></div>
      <div><span>Cập nhật lúc</span><b>{dateTime(rule.updatedAt)}</b></div>
    </div>
    <form className="detail-section admin-stack" onSubmit={submit}>
      <label className="ledger-field">Tên luật<input value={name} maxLength={255} onChange={e => setName(e.target.value)}/></label>
      <label className="ledger-field">Mức độ<select aria-label="Mức độ" value={severity} onChange={e => setSeverity(e.target.value)}>
        {severities.map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>
      <label className="ledger-field">Trạng thái bật<select aria-label="Trạng thái bật" value={active ? 'true' : 'false'} onChange={e => setActive(e.target.value === 'true')}>
        <option value="true">Đang bật</option><option value="false">Đang tắt</option>
      </select></label>
      <label className="ledger-field">Mô tả<textarea rows={3} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)}/></label>
      <label className="ledger-field">Cấu hình luật (JSON)<textarea rows={7} value={configText} onChange={e => setConfigText(e.target.value)}/></label>
      {validationError && <p className="state-error" role="alert">{validationError}</p>}
      {savedNotice && <p className="subtle" role="status">{savedNotice}</p>}
      <div className="operation-actions">
        <button className="primary-button" disabled={mutation.isPending}>Lưu thay đổi</button>
      </div>
    </form>
  </Drawer>;
}

function VersionDetailDrawer({
  version,
  allVersions,
  onSelectVersion,
  onClose,
  onRun,
  onWorkflow,
  onOutput,
  onReviewed,
}: {
  version: DataVersion;
  allVersions: DataVersion[];
  onSelectVersion: (v: DataVersion) => void;
  onClose: () => void;
  onRun: (id: string) => void;
  onWorkflow?: (selection: WorkflowSelection) => void;
  onOutput?: (selection: DataSelection) => void;
  onReviewed: () => void;
}) {
  const [reason, setReason] = useState('');
  const client = useQueryClient();
  const review = useMutation({
    mutationFn: (accept: boolean) => requestJson(API_BASE,
      `/api/admin/validation/data-versions/${encodeURIComponent(version.id)}/review`, 'POST', { accept, reason: reason.trim() }),
    retry: false,
    onSuccess: async (_res, accept) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin-rows'] }),
        client.invalidateQueries({ queryKey: ['versions'] }),
        client.invalidateQueries({ queryKey: ['run-inspection'] }),
      ]);
      onReviewed();
      onClose();
      if (accept && onWorkflow) onWorkflow({ mode: 'BUILD_VERSION', versionId: version.id });
    },
  });

  const output = versionOutput(version.id, version.dataDomain, version.status);
  const inserted = version.buildInserted ?? 0;
  const updated = version.buildUpdated ?? 0;
  const skipped = version.buildSkipped;
  const writtenCount = inserted + updated;
  const skippedOnly = !!version.buildRunId && writtenCount === 0 && (skipped ?? 0) > 0;
  const parent = version.parentDataVersionId ? allVersions.find(v => v.id === version.parentDataVersionId) : undefined;

  return <Drawer title={version.versionCode || 'Phiên bản dữ liệu'} subtitle={version.id} onClose={onClose}>
    <div className="detail-grid">
      <div><span>Domain</span><b>{version.dataDomain || '—'}</b></div>
      <div><span>Mã chứng khoán</span><b>{version.symbol || '—'}</b></div>
      <div><span>Trạng thái</span><Badge tone={statusTone(version.status)}>{statusLabels[version.status ?? ''] ?? version.status ?? '—'}</Badge></div>
      <div><span>Số item phiên bản</span><b>{version.rowCount ?? '—'}</b></div>
      <div><span>Tạo lúc</span><b>{dateTime(version.createdAt)}</b></div>
      <div><span>Kích hoạt lúc</span><b>{dateTime(version.activatedAt)}</b></div>
      <div><span>Hiệu lực từ</span><b>{dateTime(version.effectiveFrom)}</b></div>
      <div><span>Hiệu lực đến</span><b>{dateTime(version.effectiveTo)}</b></div>
    </div>

    {version.buildRunId && (
      <div className="detail-section">
        <div className="eyebrow">KẾT QUẢ GHI VÀO BẢNG ĐÍCH</div>
        <div className="detail-grid">
          <div><span>Thêm mới</span><b>{inserted}</b></div>
          <div><span>Cập nhật</span><b>{updated}</b></div>
          <div><span>Bỏ qua</span><b>{skipped ?? "—"}</b></div>
          <div><span>Lượt ghi ID</span><b className="break">{version.buildRunId}</b></div>
        </div>
        {skippedOnly && <p className="subtle">Lượt ghi bỏ qua {skipped} bản ghi.</p>}
      </div>
    )}

    {version.status === 'PENDING_REVIEW' && (
      <div className="detail-section">
        <div className="eyebrow">DUYỆT LỆCH NGUỒN</div>
        <label className="ledger-field">Lý do duyệt
          <textarea aria-label="Lý do duyệt" rows={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} placeholder="Xác nhận nguồn mới hợp lệ hay giữ dữ liệu hiện tại..."/>
        </label>
        <div className="operation-actions">
          <button className="primary-button" disabled={!reason.trim() || review.isPending} onClick={() => review.mutate(true)}>Chấp nhận nguồn mới</button>
          <button className="light-button" disabled={!reason.trim() || review.isPending} onClick={() => review.mutate(false)}>Giữ dữ liệu hiện tại</button>
        </div>
        {review.error && <p className="state-error" role="alert">{review.error.message}</p>}
      </div>
    )}

    <div className="detail-section">
      <div className="eyebrow">LIÊN KẾT</div>
      <p className="break">Lượt chạy nguồn ID: {version.ingestionRunId || '—'}</p>
      <p className="break">Version cha ID: {version.parentDataVersionId || '—'}</p>
      <p className="break">SHA-256: {version.checksumSha256 || '—'}</p>
      {version.parentDataVersionId && (parent
        ? <button className="light-button" onClick={() => onSelectVersion(parent)}>Xem version cha</button>
        : <p className="subtle">Version cha nằm ở trang khác; tìm theo ID trong ô tìm kiếm bên trên.</p>)}
    </div>

    {version.notes && <div className="detail-section"><div className="eyebrow">GHI CHÚ</div><p>{safeText(systemMessage(version.notes))}</p></div>}

    <div className="operation-actions">
      {version.status === 'ACTIVE' && onWorkflow && (
        <button className="primary-button" onClick={() => { onClose(); onWorkflow({ mode: 'BUILD_VERSION', versionId: version.id }); }}>Ghi vào bảng đích</button>
      )}
      {version.ingestionRunId && (
        <button className="light-button" onClick={() => { onClose(); onRun(version.ingestionRunId!); }}>Xem lượt chạy <ArrowUpRight size={14}/></button>
      )}
      {version.buildRunId && (
        <button className="light-button" onClick={() => { onClose(); onRun(version.buildRunId!); }}>Mở lượt ghi dữ liệu</button>
      )}
      {output && onOutput && (
        skippedOnly
          ? <button className="light-button" onClick={() => { onClose(); onOutput({ table: output.table, ...(version.symbol ? { search: version.symbol } : {}) }); }}>Xem dữ liệu hiện có</button>
          : <button className="light-button" onClick={() => { onClose(); onOutput(output); }}>Xem dữ liệu đã ghi</button>
      )}
    </div>
  </Drawer>;
}

function RulesTab({ fallbackRules }: { fallbackRules?: ValidationRule[] }) {
  const { page, size, setPage, changeSize } = usePagination();
  const [search, setSearch] = useState('');
  const [domain, setDomain] = useState('');
  const [severity, setSeverity] = useState('');
  const [active, setActive] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<ValidationRule | null>(null);

  const data = useAdminRows('validation_rules', page, size, filter);
  const rawRows = Array.isArray(data.data?.rows) ? data.data.rows.map(toValidationRule) : [];
  const useFallback = !filter && page === 0 && rawRows.length === 0 && (fallbackRules?.length ?? 0) > 0;
  const rows = useFallback ? fallbackRules! : rawRows;
  const total = useFallback ? rows.length : (data.data?.total ?? 0);

  return <>
    <Panel title="Luật validation" note="Toàn bộ luật kiểm tra chất lượng dữ liệu (phân trang từ server)" action={refreshButton(data.isFetching, () => void data.refetch())}>
      <form className="ledger-filters" onSubmit={e => { e.preventDefault(); setPage(0); setFilter(buildRuleQuery({ search, domain, severity, active })); }}>
        <label>Tìm mã / tên / mô tả<input value={search} onChange={e => setSearch(e.target.value)} maxLength={100} placeholder="Mã luật hoặc mô tả"/></label>
        <label>Domain<select aria-label="Domain" value={domain} onChange={e => setDomain(e.target.value)}>
          <option value="">Tất cả domain</option>
          {domains.map(d => <option key={d} value={d}>{d}</option>)}
        </select></label>
        <label>Mức độ<select aria-label="Mức độ" value={severity} onChange={e => setSeverity(e.target.value)}>
          <option value="">Tất cả mức độ</option>
          {severities.map(s => <option key={s} value={s}>{s}</option>)}
        </select></label>
        <label>Trạng thái bật<select aria-label="Trạng thái bật" value={active} onChange={e => setActive(e.target.value)}>
          <option value="">Tất cả</option><option value="true">Đang bật</option><option value="false">Đang tắt</option>
        </select></label>
        <div className="ledger-actions">
          <button className="primary-button">Lọc lịch sử</button>
          <button type="button" className="light-button" onClick={() => { setSearch(''); setDomain(''); setSeverity(''); setActive(''); setFilter(''); setPage(0); }}>Xóa bộ lọc</button>
        </div>
      </form>
      <QueryState query={data} empty="Backend chưa có luật validation.">
        {rows.length ? <div className="table-scroll">
          <table className="ledger-table">
            <thead><tr><th>Mã / Tên</th><th>Domain</th><th>Mức độ</th><th>Loại</th><th>Đang bật</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
            <tbody>{rows.map(rule => (
              <tr key={rule.id} tabIndex={0} onClick={() => setSelected(rule)} onKeyDown={e => e.key === 'Enter' && setSelected(rule)}>
                <td><strong>{rule.code}</strong><small>{rule.name}</small></td>
                <td>{rule.dataDomain}</td>
                <td><Badge tone={severityTone(rule.severity)}>{rule.severity}</Badge></td>
                <td>{rule.ruleType}</td>
                <td>{rule.isActive == null ? '—' : rule.isActive ? 'Đang bật' : 'Đang tắt'}</td>
                <td>{dateTime(rule.updatedAt)}</td>
                <td><button type="button" className="text-button" onClick={e => { e.stopPropagation(); setSelected(rule); }}>Chỉnh sửa</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <p className="state-empty">Không có luật validation khớp bộ lọc.</p>}
        <Pagination page={page} size={size} total={total} onPage={setPage} onSize={changeSize} busy={data.isFetching}/>
      </QueryState>
    </Panel>
    {selected && <RuleEditDrawer key={`${selected.id}-${selected.updatedAt}`} rule={selected} onClose={() => setSelected(null)} onSaved={updated => { setSelected(updated); void data.refetch(); }}/>}
  </>;
}

export function DataQualityPage({ openIssues, rules, onSelect, onRun, runFilter, clearRunFilter, rawFilter, onRaw, onWorkflow, onOutput, initialTab }: {
  openIssues?: UseQueryResult<ValidationResult[]>;
  rules?: UseQueryResult<ValidationRule[]>;
  runFilter?: string | null;
  clearRunFilter: () => void;
  rawFilter?: string | null;
  onRaw: (id: string) => void;
  onWorkflow?: (selection: WorkflowSelection) => void;
  onOutput?: (selection: DataSelection) => void;
  initialTab?: 'validation' | 'versions' | 'rules';
  onSelect: (issue: ValidationResult) => void;
  onRun: (id: string) => void;
}) {
  const [tab, setTab] = useState<'validation' | 'versions' | 'rules'>(initialTab || 'validation');

  // Server-paged Validation Results state
  const valPaging = usePagination();
  const [valSearch, setValSearch] = useState('');
  const [valStatus, setValStatus] = useState('');
  const [valTarget, setValTarget] = useState('');
  const [valSeverity, setValSeverity] = useState('');
  const [valHandling, setValHandling] = useState('');
  const [valFilter, setValFilter] = useState(() => buildValidationQuery(runFilter, rawFilter, { search: '', status: '', target: '', severity: '', handling: '' }));

  // Server-paged Data Versions state
  const verPaging = usePagination();
  const [verSearch, setVerSearch] = useState('');
  const [verDomain, setVerDomain] = useState('');
  const [verStatus, setVerStatus] = useState('');
  const [verFilter, setVerFilter] = useState(() => buildVersionQuery(runFilter, { search: '', domain: '', status: '' }));
  const [selectedVersion, setSelectedVersion] = useState<DataVersion | null>(null);

  const valQuery = useAdminRows('validation_results', valPaging.page, valPaging.size, valFilter, { enabled: tab === 'validation' });
  const verQuery = useAdminRows('data_versions', verPaging.page, verPaging.size, verFilter, { enabled: tab === 'versions' });

  const validationRows = (Array.isArray(valQuery.data?.rows) ? valQuery.data.rows : []).map(toValidationResult);
  const versionRows = (Array.isArray(verQuery.data?.rows) ? verQuery.data.rows : []).map(toDataVersion);
  const linked = !!(runFilter || rawFilter);

  const applyValidationFilters = (overrides?: Partial<{ search: string; status: string; target: string; severity: string; handling: string }>) => {
    const next = { search: valSearch, status: valStatus, target: valTarget, severity: valSeverity, handling: valHandling, ...overrides };
    valPaging.setPage(0);
    setValFilter(buildValidationQuery(runFilter, rawFilter, next));
  };

  const applyVersionFilters = (overrides?: Partial<{ search: string; domain: string; status: string }>) => {
    const next = { search: verSearch, domain: verDomain, status: verStatus, ...overrides };
    verPaging.setPage(0);
    setVerFilter(buildVersionQuery(runFilter, next));
  };

  return <>
    {linked && (
      <div className="connection-strip">
        Đang lọc theo {runFilter ? `lượt chạy ${runFilter}` : ''}{rawFilter ? ` · raw payload ${rawFilter}` : ''}
        <button className="text-button" onClick={clearRunFilter}>Bỏ lọc</button>
      </div>
    )}
    <div className="tabs" role="tablist" aria-label="Chế độ xem chất lượng dữ liệu">
      <button role="tab" aria-selected={tab === 'validation'} className={tab === 'validation' ? 'active' : ''} onClick={() => setTab('validation')}>Kết quả validation</button>
      <button role="tab" aria-selected={tab === 'versions'} className={tab === 'versions' ? 'active' : ''} onClick={() => setTab('versions')}>Phiên bản dữ liệu</button>
      <button role="tab" aria-selected={tab === 'rules'} className={tab === 'rules' ? 'active' : ''} onClick={() => setTab('rules')}>Luật validation</button>
    </div>

    {tab === 'rules' && <RulesTab fallbackRules={rules?.data}/>}

    {tab === 'validation' && (
      <Panel
        title="Kết quả validation"
        note={linked ? 'Toàn bộ kết quả kiểm tra thuộc lượt chạy / payload đang lọc (mới nhất trước)' : 'Toàn bộ bản ghi kiểm tra dữ liệu trong hệ thống · mới nhất trước'}
        action={refreshButton(valQuery.isFetching, () => { void valQuery.refetch(); void openIssues?.refetch(); })}
      >
        <form className="ledger-filters" onSubmit={e => { e.preventDefault(); applyValidationFilters(); }}>
          <label>Tìm mã / ID / nội dung<input value={valSearch} onChange={e => setValSearch(e.target.value)} maxLength={100} placeholder="Mã chứng khoán, luật hoặc ID"/></label>
          <label>Trạng thái<select aria-label="Trạng thái" value={valStatus} onChange={e => setValStatus(e.target.value)}>
            <option value="">Tất cả</option>
            {tableStatuses.validation_results.map(value => <option key={value} value={value}>{statusLabels[value] ?? value}</option>)}
          </select></label>
          <label>Đối tượng validation<select aria-label="Đối tượng validation" value={valTarget} onChange={e => setValTarget(e.target.value)}>
            <option value="">Tất cả</option>
            <option value="RAW_PAYLOAD">Dữ liệu nguồn</option>
            <option value="LLM_OUTPUT">Đầu ra AI</option>
          </select></label>
          <label>Mức độ<select aria-label="Mức độ" value={valSeverity} onChange={e => setValSeverity(e.target.value)}>
            <option value="">Tất cả</option>
            {severities.map(value => <option key={value} value={value}>{value}</option>)}
          </select></label>
          <label>Xử lý<select aria-label="Xử lý" value={valHandling} onChange={e => setValHandling(e.target.value)}>
            <option value="">Tất cả</option>
            {handlingOptions.map(value => <option key={value} value={value}>{value}</option>)}
          </select></label>
          <div className="ledger-actions">
            <button className="primary-button">Lọc lịch sử</button>
            <button type="button" className="light-button" onClick={() => { setValStatus('FAIL'); setValHandling('OPEN'); applyValidationFilters({ status: 'FAIL', handling: 'OPEN' }); }}>Lỗi đang mở</button>
            <button type="button" className="light-button" onClick={() => { setValSearch(''); setValStatus(''); setValTarget(''); setValSeverity(''); setValHandling(''); applyValidationFilters({ search: '', status: '', target: '', severity: '', handling: '' }); }}>Xóa bộ lọc</button>
          </div>
        </form>
        <QueryState query={valQuery} empty="Chưa có kết quả validation.">
          {validationRows.length ? <div className="table-scroll">
            <table className="ledger-table">
              <thead><tr><th>Luật / Thông báo</th><th>Mức độ</th><th>Kết quả</th><th>Xử lý</th><th>Raw payload / Lượt chạy</th><th>Kiểm tra lúc</th><th>Thao tác</th></tr></thead>
              <tbody>{validationRows.map(item => (
                <tr key={item.id} tabIndex={0} onClick={() => onSelect(item)} onKeyDown={e => e.key === 'Enter' && onSelect(item)}>
                  <td>
                    <strong>{item.ruleCode}{item.symbol ? ` · ${item.symbol}` : ''}</strong>
                    <small className="clamp">{safeText(systemMessage(item.message))}</small>
                  </td>
                  <td><Badge tone={severityTone(item.severity)}>{item.severity}</Badge></td>
                  <td><Badge tone={statusTone(item.status)}>{statusLabels[item.status] ?? item.status}</Badge></td>
                  <td>{item.handlingStatus}</td>
                  <td>
                    {item.rawPayloadId && <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onRaw(item.rawPayloadId!); }}>Nguồn gốc</button>}
                    {item.ingestionRunId && <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onRun(item.ingestionRunId!); }}>Lượt chạy</button>}
                    {!item.rawPayloadId && !item.ingestionRunId && '—'}
                  </td>
                  <td>{dateTime(item.checkedAt)}</td>
                  <td>
                    {item.status === 'FAIL' && <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onSelect(item); }}>Ghi nhận xử lý lỗi</button>}
                    <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onSelect(item); }}>Chi tiết</button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div> : <p className="state-empty">Không có kết quả validation khớp bộ lọc.</p>}
          <Pagination page={valPaging.page} size={valPaging.size} total={valQuery.data?.total ?? 0} onPage={valPaging.setPage} onSize={valPaging.changeSize} busy={valQuery.isFetching}/>
        </QueryState>
      </Panel>
    )}

    {tab === 'versions' && (
      <Panel
        title="Phiên bản dữ liệu"
        note={linked ? 'Các phiên bản dữ liệu của lượt chạy đang lọc' : 'Toàn bộ phiên bản dữ liệu kèm số dòng thực tế được lưu & bỏ qua (Skip)'}
        action={refreshButton(verQuery.isFetching, () => void verQuery.refetch())}
      >
        <form className="ledger-filters" onSubmit={e => { e.preventDefault(); applyVersionFilters(); }}>
          <label>Tìm mã / ID / phiên bản<input value={verSearch} onChange={e => setVerSearch(e.target.value)} maxLength={100} placeholder="Mã CK, version hoặc ID"/></label>
          <label>Domain<select aria-label="Domain" value={verDomain} onChange={e => setVerDomain(e.target.value)}>
            <option value="">Tất cả domain</option>
            {domains.filter(d => d !== 'LLM_OUTPUT').map(value => <option key={value} value={value}>{value}</option>)}
          </select></label>
          <label>Trạng thái<select aria-label="Trạng thái" value={verStatus} onChange={e => setVerStatus(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {tableStatuses.data_versions.map(value => <option key={value} value={value}>{statusLabels[value] ?? value}</option>)}
          </select></label>
          <div className="ledger-actions">
            <button className="primary-button">Lọc lịch sử</button>
            <button type="button" className="light-button" onClick={() => { setVerSearch(''); setVerDomain(''); setVerStatus(''); applyVersionFilters({ search: '', domain: '', status: '' }); }}>Xóa bộ lọc</button>
          </div>
        </form>
        <QueryState query={verQuery} empty="Chưa có phiên bản dữ liệu.">
          {versionRows.length ? <div className="table-scroll">
            <table className="ledger-table">
              <thead><tr><th>Domain / Phiên bản</th><th>Trạng thái</th><th>Kết quả ghi</th><th>Tạo / Kích hoạt</th><th>Lượt chạy</th><th>Thao tác</th></tr></thead>
              <tbody>{versionRows.map(item => {
                const inserted = item.buildInserted ?? 0;
                const updated = item.buildUpdated ?? 0;
                const skipped = item.buildSkipped;
                const hasBuild = !!item.buildRunId;
                const writtenCount = inserted + updated;
                const skippedOnly = hasBuild && writtenCount === 0 && (skipped ?? 0) > 0;
                const output = versionOutput(item.id, item.dataDomain, item.status);
                return (
                  <tr key={item.id} tabIndex={0} onClick={() => setSelectedVersion(item)} onKeyDown={e => e.key === 'Enter' && setSelectedVersion(item)}>
                    <td>
                      <strong>{item.dataDomain || '—'}{item.symbol ? ` · ${item.symbol}` : ''}</strong>
                      <small>{item.versionCode || item.id}</small>
                    </td>
                    <td><Badge tone={statusTone(item.status)}>{statusLabels[item.status ?? ''] ?? item.status ?? '—'}</Badge></td>
                    <td>
                      {hasBuild
                        ? <><strong>Đã ghi {writtenCount}</strong><small>Bỏ qua {skipped ?? '—'} · Số dòng phiên bản {item.rowCount ?? '—'}</small></>
                        : <><strong>Batch {item.rowCount ?? '—'}</strong><small>{item.status === 'ACTIVATED' ? 'Chưa có log ghi riêng' : 'Chưa ghi vào bảng đích'}</small></>}
                    </td>
                    <td><span>{dateTime(item.createdAt)}</span><small>{dateTime(item.activatedAt)}</small></td>
                    <td>
                      {item.ingestionRunId && <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onRun(item.ingestionRunId!); }}>Lượt nguồn</button>}
                      {item.buildRunId && <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onRun(item.buildRunId!); }}>Lượt ghi</button>}
                      {!item.ingestionRunId && !item.buildRunId && '—'}
                    </td>
                    <td>
                      {item.status === 'PENDING_REVIEW' && <button type="button" className="text-button" onClick={e => { e.stopPropagation(); setSelectedVersion(item); }}>Duyệt lệch nguồn</button>}
                      {item.status === 'ACTIVE' && onWorkflow && <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onWorkflow({ mode: 'BUILD_VERSION', versionId: item.id }); }}>Ghi vào bảng đích</button>}
                      {output && onOutput && (skippedOnly
                        ? <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onOutput({ table: output.table, ...(item.symbol ? { search: item.symbol } : {}) }); }}>Xem dữ liệu hiện có</button>
                        : <button type="button" className="text-button" onClick={e => { e.stopPropagation(); onOutput(output); }}>Xem dữ liệu đã ghi</button>)}
                      <button type="button" className="text-button" onClick={e => { e.stopPropagation(); setSelectedVersion(item); }}>Chi tiết</button>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div> : <p className="state-empty">Không có phiên bản khớp bộ lọc.</p>}
          <Pagination page={verPaging.page} size={verPaging.size} total={verQuery.data?.total ?? 0} onPage={verPaging.setPage} onSize={verPaging.changeSize} busy={verQuery.isFetching}/>
        </QueryState>
      </Panel>
    )}

    {selectedVersion && (
      <VersionDetailDrawer
        key={selectedVersion.id}
        version={selectedVersion}
        allVersions={versionRows}
        onSelectVersion={setSelectedVersion}
        onClose={() => setSelectedVersion(null)}
        onRun={onRun}
        onWorkflow={onWorkflow}
        onOutput={onOutput}
        onReviewed={() => void verQuery.refetch()}
      />
    )}
  </>;
}
