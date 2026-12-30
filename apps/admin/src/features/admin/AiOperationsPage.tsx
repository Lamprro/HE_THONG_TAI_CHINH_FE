import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { API_BASE, getJson } from '../../shared/api/client';
import { Panel, QueryState } from '../../shared/components/Ui';
import { safeObject } from '../../shared/utils/format';
import { ApiResult, Records, type Row } from './Records';
import { CommandTracker, submitCommand, useCommand } from './CommandTracker';
import type { Security } from '../data-scope/contracts';
import { LocalAiPanel } from './LocalAiPanel';
import { PromptManager } from './PromptManager';
import { AiRunHistory, forecastTask, type RunLink } from './AiRunHistory';
import { forecastExecutionReady, validQuarterHorizon } from './forecastGate';

const targets = ['NET_PROFIT_AFTER_TAX', 'PRETAX_PROFIT', 'TOTAL_ASSETS', 'OWNERS_EQUITY', 'LIABILITIES', 'STOCK_PRICE'];
type ForecastSeed = { request: Row; commandId: string };
type RecoverySeed = { run: string; article: string };

export function AiOperationsPage({ onRun, initialRun }: { onRun: (id: string) => void; initialRun?: RunLink }) {
  const [tab, setTab] = useState(initialRun ? 'history' : 'forecast');
  const [local, setLocal] = useState(false);
  const [selection, setSelection] = useState<RunLink | null>(initialRun ?? null);
  const [forecastSeed, setForecastSeed] = useState<ForecastSeed>();
  const [recoverySeed, setRecoverySeed] = useState<RecoverySeed>();
  const openRun = (run: RunLink) => { setSelection(run); setTab('history'); };
  return <div className="admin-stack">
    <div className="toolbar" aria-label="Nhóm chức năng AI">{['LLM','Local AI'].map((name,i) =>
      <button key={name} aria-pressed={local === Boolean(i)} className={local === Boolean(i) ? 'primary-button':'light-button'}
        onClick={() => setLocal(Boolean(i))}>{name}</button>)}</div>
    {local ? <LocalAiPanel/> : <>
    <div className="toolbar">{[['forecast', 'Dự báo'], ['news', 'Phân tích tin'], ['recovery', 'Khôi phục & duyệt'],
      ['history', 'Lịch sử LLM'], ['prompts', 'Prompt & cấu hình']].map(([id, title]) =>
      <button className={tab === id ? 'primary-button' : 'light-button'} key={id}
        onClick={() => { if (id !== tab) { setSelection(null); setForecastSeed(undefined); setRecoverySeed(undefined); setTab(id); } }}>{title}</button>)}</div>
    {tab === 'prompts' ? <PromptManager/> : tab === 'history' ?
      <AiRunHistory selection={selection} onSelect={setSelection}
        onResumeForecast={(request, commandId) => { setForecastSeed({ request, commandId }); setTab('forecast'); }}
        onRecovery={(run, article) => { setRecoverySeed({ run, article }); setSelection(null); setTab('recovery'); }}/> :
      <AiWorkspace key={tab} tab={tab} onRun={onRun} onAiRun={openRun}
        forecastSeed={tab === 'forecast' ? forecastSeed : undefined} recoverySeed={tab === 'recovery' ? recoverySeed : undefined}/>}
    </>}</div>;
}
function AiWorkspace({ tab, onRun, onAiRun, forecastSeed, recoverySeed }: {
  tab: string; onRun: (id: string) => void; onAiRun: (run: RunLink) => void;
  forecastSeed?: ForecastSeed; recoverySeed?: RecoverySeed;
}) {
  const savedForecast = forecastSeed?.request;
  const [security, setSecurity] = useState(String(savedForecast?.securityId ?? ''));
  const [asOf, setAsOf] = useState(String(savedForecast?.asOfDate ?? ''));
  const [horizon, setHorizon] = useState(Number(savedForecast?.horizonQuarters ?? 4));
  const [selected, setSelected] = useState(Array.isArray(savedForecast?.targets) ? savedForecast.targets.map(String) : ['STOCK_PRICE']);
  const [requireMacro, setMacro] = useState(savedForecast?.requireMacro === true);
  const forecastPeriodEnd = typeof savedForecast?.forecastPeriodEnd === 'string' ? savedForecast.forecastPeriodEnd : undefined;
  const [article, setArticle] = useState(recoverySeed?.article ?? ''); const [task, setTask] = useState('NEWS_SUMMARY'); const [run, setRun] = useState(recoverySeed?.run ?? ''); const [documents, setDocuments] = useState(''); const [reviewer, setReviewer] = useState('');
  const [reason, setReason] = useState(''); const [review, setReview] = useState<Row | null>(null); const [command, setCommand] = useState<string | null>(null); const [error, setError] = useState('');
  const forecastInput = { securityId: security, asOfDate: asOf, horizonQuarters: horizon, targets: selected, requireMacro, forecastPeriodEnd };
  const [previewCommand, setPreviewCommand] = useState(forecastSeed?.commandId ?? null);
  const [previewInput, setPreviewInput] = useState(forecastSeed ? JSON.stringify(forecastInput) : '');
  const sending = useRef(false);
  const securities = useQuery({ queryKey: ['securities'], queryFn: () => getJson<Security[]>(API_BASE, '/api/securities?activeOnly=false'), enabled: tab === 'forecast' });
  const configuration = useQuery({ queryKey: ['ai-config', tab], queryFn: () => getJson<Row>(API_BASE, tab === 'forecast' ? '/api/admin/forecasts/configuration' : tab === 'recovery' ? '/api/admin/news-recovery/configuration' : '/api/admin/llm/gemini/configuration') });
  const candidates = useQuery({ queryKey: ['ai-candidates', tab], queryFn: () => getJson<unknown[]>(API_BASE, tab === 'recovery' ? '/api/admin/news-recovery/candidates?limit=20' : '/api/admin/console/news-candidates?limit=20'), enabled: ['news', 'recovery'].includes(tab) });
  const pending = useQuery({ queryKey: ['recovery-pending'], queryFn: () => getJson<Row[]>(API_BASE, '/api/admin/news-recovery/pending?limit=50'), enabled: tab === 'recovery' });
  const forecasts = useQuery({ queryKey: ['forecast-results', security], queryFn: () => getJson<Row[]>(API_BASE, `/api/admin/forecasts/securities/${encodeURIComponent(security)}/results?limit=50`), enabled: tab === 'forecast' && !!security });
  const newsResults = useQuery({ queryKey: ['news-results', article], queryFn: () => getJson<Row[]>(API_BASE, `/api/admin/llm/news/${encodeURIComponent(article)}/results`), enabled: tab === 'news' && /^[a-f\d-]{36}$/i.test(article) });
  const preview = useQuery({ queryKey: ['news-preview', article, task], queryFn: () => getJson<Row>(API_BASE, `/api/admin/llm/news/${encodeURIComponent(article)}/preview?task=${encodeURIComponent(task)}`), enabled: false });
  const runDetail = useQuery({ queryKey: ['ai-run-detail', tab, run], queryFn: () => getJson<Row>(API_BASE, `/api/admin/${tab === 'forecast' ? 'forecasts' : tab === 'recovery' ? 'news-recovery' : 'llm'}/runs/${encodeURIComponent(run)}`), enabled: false });
  const submit = useMutation({ mutationFn: (request: Row) => submitCommand(String(request.action), request.input, String(request.reason), String(request.idempotencyKey)), retry: false, onSuccess: (result, request) => {
    const id = String(result.id);
    setCommand(id);
    if (request.action === 'FORECAST_PREVIEW') { setPreviewInput(JSON.stringify(request.input)); setPreviewCommand(id); }
    setReview(null);
  } });
  const lastPreview = useCommand(previewCommand);
  const currentCommand = useCommand(tab === 'forecast' ? command : null);
  const forecastBusy = !!command && !currentCommand.isError &&
    ['QUEUED', 'RUNNING'].includes(String(currentCommand.data?.status ?? 'QUEUED'));
  const forecastReady = lastPreview.isSuccess && lastPreview.data?.status === 'SUCCEEDED' && (lastPreview.data.result_json as Row | undefined)?.eligible === true && previewInput === JSON.stringify(forecastInput);
  const providerMissing = !configuration.isSuccess || configuration.data?.providerConfigured !== true;
  const executionReady = forecastExecutionReady(lastPreview.data, previewInput, JSON.stringify(forecastInput), lastPreview.isSuccess, configuration.data, configuration.isSuccess);
  const prepare = (action: string) => {
    try {
      if (!reason.trim()) throw new Error('Ghi rõ lý do thao tác.');
      let input: unknown;
      if (action.startsWith('FORECAST_') && !action.includes('REVALIDATE')) {
        if (!security || !asOf || !selected.length || !validQuarterHorizon(horizon)) throw new Error('Chọn mã, ngày chốt, 1–8 quý và ít nhất một chỉ tiêu.');
        if (action === 'FORECAST_EXECUTE' && !executionReady) throw new Error('Kiểm tra lại đầu vào và cấu hình nhà cung cấp trước khi chạy.');
        input = forecastInput;
      } else if (action === 'NEWS_EXECUTE') { if (!article) throw new Error('Chọn bài viết.'); input = { articleId: article, task }; }
      else if (action === 'RECOVERY_EXECUTE') {
        if (!article) throw new Error('Chọn bài viết.');
        const documentUrls = documents.split('\n').map(s => s.trim()).filter(Boolean);
        if (documentUrls.length > 3) throw new Error('Tối đa 3 URL tài liệu đính kèm.');
        if (documentUrls.some(url => { try { return !['http:', 'https:'].includes(new URL(url).protocol); } catch { return true; } })) throw new Error('Mỗi dòng tài liệu phải là một URL http(s) hợp lệ.');
        input = { articleId: article, request: { documentUrls } };
      }
      else if (['RECOVERY_APPROVE', 'RECOVERY_REJECT'].includes(action)) { if (!run || !reviewer.trim()) throw new Error('Chọn lượt recovery và nhập người duyệt.'); input = { runId: run, request: { reviewer: reviewer.trim(), reason } }; }
      else { if (!run) throw new Error('Chọn lượt chạy cần xử lý.'); input = { runId: run }; }
      setReview({ action, input, reason, idempotencyKey: crypto.randomUUID() }); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Yêu cầu không hợp lệ.'); }
  };
  const execute = async () => { if (!review || sending.current) return; if (review.action === 'FORECAST_EXECUTE' && (!executionReady || forecastBusy || JSON.stringify(review.input) !== JSON.stringify(forecastInput))) { setError('Đầu vào hoặc cấu hình đã thay đổi. Quay lại kiểm tra trước khi chạy.'); return; } sending.current = true; try { await submit.mutateAsync(review); } catch { /* Preserve request key. */ } finally { sending.current = false; } };
  return <><Panel title={tab === 'forecast' ? 'Dự báo có bằng chứng' : tab === 'news' ? 'Phân tích bài viết' : 'Khôi phục nội dung và admin duyệt'}>
    <details><summary>Cấu hình khả dụng từ backend</summary><QueryState query={configuration}><ApiResult value={configuration.data}/></QueryState></details>
    {tab === 'forecast' && <><div className="admin-form-grid"><label>Chứng khoán<select aria-label="Chứng khoán dự báo" value={security} onChange={e => setSecurity(e.target.value)}><option value="">Chọn mã…</option>{securities.data?.map(s => <option key={s.id} value={s.id}>{s.symbol} · {s.exchange}</option>)}</select></label><label>Ngày chốt dữ liệu<input aria-label="Ngày chốt dữ liệu dự báo" type="date" value={asOf} onChange={e => setAsOf(e.target.value)}/></label><label>Số quý dự báo<input aria-label="Số quý dự báo" type="number" min={1} max={8} value={horizon} onChange={e => setHorizon(Number(e.target.value))}/></label></div><div className="toolbar">{targets.map(t => <label key={t}><input type="checkbox" checked={selected.includes(t)} onChange={e => setSelected(v => e.target.checked ? [...v, t] : v.filter(x => x !== t))}/>{t}</label>)}</div><label><input type="checkbox" checked={requireMacro} onChange={e => setMacro(e.target.checked)}/>Bắt buộc có dữ liệu vĩ mô</label><div className="toolbar"><button className="light-button" disabled={!!review || forecastBusy} onClick={() => prepare('FORECAST_PREVIEW')}>Kiểm tra dữ liệu đầu vào</button><button className="light-button" disabled={!!review || forecastBusy} onClick={() => prepare('FORECAST_METRICS')}>Tính chỉ số bằng Java</button><button className="primary-button" disabled={!!review || forecastBusy || !executionReady} onClick={() => prepare('FORECAST_EXECUTE')}>Chuẩn bị chạy dự báo</button></div>{forecastPeriodEnd && <p>Kỳ dự báo: {forecastPeriodEnd}</p>}{forecastReady && !forecastBusy && <p role="status">{providerMissing ? 'Đầu vào sẵn sàng. Cần cấu hình nhà cung cấp LLM trước khi chạy.' : 'Đầu vào sẵn sàng. Bấm Chuẩn bị chạy dự báo rồi xác nhận để gọi LLM.'}</p>}</>}
    {['news', 'recovery'].includes(tab) && <><label>Bài viết cần xử lý<select aria-label="Bài viết cần xử lý" value={article} onChange={e => setArticle(e.target.value)}><option value="">Chọn ứng viên từ backend…</option>{candidates.data?.map(v => { const c = typeof v === 'string' ? { articleId: v, title: v } : v as Row; return <option key={String(c.articleId)} value={String(c.articleId)}>{String(c.title ?? c.articleId)}</option>; })}</select></label><label>Hoặc ID bài viết<input aria-label="ID bài viết" value={article} onChange={e => setArticle(e.target.value)}/></label>{candidates.error && <p role="alert">{candidates.error.message}</p>}</>}
    {tab === 'news' && <><label>Tác vụ phân tích<select aria-label="Tác vụ phân tích" value={task} onChange={e => setTask(e.target.value)}>{['NEWS_SUMMARY', 'NEWS_DETAIL', 'NEWS_FINANCIAL_FACTS', 'ALL'].map(t => <option key={t}>{t}</option>)}</select></label><div className="toolbar"><button className="light-button" disabled={!article || task === 'ALL'} onClick={() => preview.refetch()}>Xem dữ liệu và prompt</button><button className="primary-button" disabled={!!review} onClick={() => prepare('NEWS_EXECUTE')}>Chuẩn bị phân tích tin</button></div>{preview.isFetched && <QueryState query={preview}><ApiResult value={preview.data}/></QueryState>}</>}
    {tab === 'recovery' && <><label>Tài liệu đính kèm (mỗi dòng một URL, tối đa 3)<textarea aria-label="Tài liệu đính kèm" value={documents} onChange={e => setDocuments(e.target.value)}/></label><button className="primary-button" disabled={!!review} onClick={() => prepare('RECOVERY_EXECUTE')}>Chuẩn bị khôi phục nội dung</button><h3>Đề xuất đang chờ duyệt</h3><QueryState query={pending}><Records rows={pending.data ?? []} actions={row => <button className="text-button" onClick={() => setRun(String(row.runId ?? row.id))}>Chọn để đọc và duyệt</button>}/></QueryState><label>Người duyệt<input value={reviewer} maxLength={100} onChange={e => setReviewer(e.target.value)}/></label><div className="toolbar"><button className="light-button" disabled={!!review || !run} onClick={() => prepare('RECOVERY_APPROVE')}>Chuẩn bị duyệt đề xuất</button><button className="light-button" disabled={!!review || !run} onClick={() => prepare('RECOVERY_REJECT')}>Từ chối đề xuất</button><button className="primary-button" disabled={!!review || !run} onClick={() => prepare('RECOVERY_ANALYZE')}>Phân tích sau khi đã duyệt</button></div><p className="subtle">Duyệt và phân tích là hai bước riêng. Backend kiểm tra trạng thái duyệt và hash nội dung trước khi phân tích.</p></>}
    <label>Lượt chạy AI cần đọc/kiểm tra lại<input aria-label="Lượt chạy AI" value={run} onChange={e => setRun(e.target.value)}/></label><button className="light-button" disabled={!run} onClick={() => runDetail.refetch()}>Đọc run, attempts và validation</button>{['forecast', 'news'].includes(tab) && <button className="light-button" disabled={!run || !!review} onClick={() => prepare(tab === 'forecast' ? 'FORECAST_REVALIDATE' : 'NEWS_REVALIDATE')}>Tạo vòng validation mới</button>}{runDetail.isFetched && <QueryState query={runDetail}><ApiResult value={runDetail.data}/></QueryState>}<label>Lý do thao tác AI<textarea aria-label="Lý do thao tác AI" value={reason} maxLength={2000} disabled={!!review} onChange={e => setReason(e.target.value)}/></label>
    {error && <p className="state-error" role="alert">{error}</p>}
    {review && <div className="confirmation"><h3>Xác nhận thao tác AI</h3><pre>{safeObject(review)}</pre><p>Các thao tác execute/analyze có thể gọi nhà cung cấp AI và phát sinh chi phí. Preview và tính chỉ số không gọi mô hình.</p><button className="primary-button" disabled={submit.isPending || (review.action === 'FORECAST_EXECUTE' && (!executionReady || forecastBusy || JSON.stringify(review.input) !== JSON.stringify(forecastInput)))} onClick={() => void execute()}>Xác nhận thao tác AI</button><button className="light-button" disabled={submit.isPending} onClick={() => setReview(null)}>Quay lại sửa</button></div>}{submit.error && <p role="alert" className="state-error">{submit.error.message}</p>}
  </Panel>{command && <CommandTracker key={command} id={command} onRun={onRun} onCommand={setCommand} onAiRun={onAiRun}/>} {tab === 'forecast' && security && <Panel title="Kết quả dự báo đã lưu"><QueryState query={forecasts}><Records rows={forecasts.data ?? []} actions={row => <button className="text-button" onClick={() => onAiRun({ id: String(row.runId), task: forecastTask })}>Xem lượt LLM</button>}/></QueryState></Panel>}{tab === 'news' && article && <Panel title="Kết quả phân tích đã lưu"><QueryState query={newsResults}><Records rows={newsResults.data ?? []}/></QueryState></Panel>}</>;
}
