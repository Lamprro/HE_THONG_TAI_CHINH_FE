import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, getJson, postJson, putJson } from '../../shared/api/client';
import { PaginatedTable } from '../../shared/components/Pagination';
import { Badge, Drawer, Panel, QueryState } from '../../shared/components/Ui';
import { dateTime } from '../../shared/utils/format';
import { statusLabels, statusTone } from './dataViews';
import { ApiResult, Records, type Row } from './Records';

import { MarketSuitePanel, SuiteResults } from './MarketSuitePanel';

const base = '/api/admin/local-ai';
type Job = { id: string; kind: string; status: string; trigger: string; created_at: string; reason: string; log?: string; error?: string; finished_at?:string; result?: {version?:string; tasks?:string[]; cutoff?:string; runs?:{name:string;experiment_id:string}[]} | null };
type Model = { id: string; experiment_id?: string; method: string; frequency: string; status: string; created_at: string; backed_up?: boolean;
  artifact?: {fit_rows?: number; fit_cutoff?: string} };
type Metrics = { origin_auc?: number | null; rank_ic?: number | null };
type ModelDetails = { development: Metrics | null; retrospective: Metrics | null;
  events: {id: number; created_at: string; action: string; actor: string; reason: string}[] };
const actions = {publish:'Bật mô hình', disable:'Tắt mô hình', backup:'Sao lưu', restore:'Khôi phục bản sao'};
const eventLabels: Record<string,string> = {PUBLISH:'Bật', SUPERSEDED:'Thay bằng bản khác', DISABLE:'Tắt',
  BACKUP:'Sao lưu', RESTORE:'Khôi phục', ROLLED_BACK:'Quay về bản trước'};
type Schedule = { enabled: boolean; mode?: string; interval_minutes: number };

export function LocalAiPanel() {
  const [market, setMarket] = useState(true);
  const cache = useQueryClient();
  const options = useQuery({enabled:!market,queryKey:['local-ai','options'],queryFn:()=>getJson<{pipeline:Row[]}>(API_BASE,base+'/options')});
  const [selected, select] = useState('');
  const [model, setModel] = useState<Model | null>(null);
  const [action, setAction] = useState<keyof typeof actions | null>(null);
  const [reason, setReason] = useState('');
  const [approval, setApproval] = useState('');
  const jobs = useQuery({queryKey: ['local-ai','jobs'], queryFn: () => getJson<Job[]>(API_BASE, base+'/jobs'), refetchInterval: 5000});
  const models = useQuery({enabled:!market,queryKey: ['local-ai','models'], queryFn: () => getJson<Model[]>(API_BASE, base+'/models'), refetchInterval: 15000});
  const schedule = useQuery({queryKey: ['local-ai','auto'], queryFn: () => getJson<Schedule>(API_BASE, base+'/auto')});
  const job = useQuery({queryKey: ['local-ai','job',selected], enabled: !!selected, queryFn: () => getJson<Job>(API_BASE, base+'/jobs/'+selected),
    refetchInterval: q => ['QUEUED','RUNNING'].includes(q.state.data?.status ?? '') ? 3000 : false});
  const refresh = () => cache.invalidateQueries({queryKey:['local-ai']});
  const current = models.data?.find(m => m.id === model?.id) ?? model;
  const details = useQuery({queryKey:['local-ai','model',model?.id], enabled:!!model,
    queryFn:() => getJson<ModelDetails>(API_BASE, base+'/models/'+model!.id+'/details')});
  const train = useMutation({mutationFn: () => postJson<{job_id:string}>(API_BASE,base+(market?'/market-suite/train':'/pipeline'),{reason:reason.trim()}),
    onSuccess: data => { select(data.job_id); setReason(''); void refresh(); }});
  const toggle = useMutation({mutationFn: (enabled:boolean) => putJson<Schedule>(API_BASE,base+'/auto',{enabled}), onSuccess: refresh});
  const change = useMutation({mutationFn: () => postJson(API_BASE,base+'/models/'+model!.id+'/'+action,{reason:approval.trim()}),
    onSuccess: async () => { setAction(null); setApproval(''); await refresh(); }});
  return <>
    <div className="toolbar">{[[true,'Dự báo thị trường'],[false,'Xếp hạng cổ phiếu']].map(([value,label])=>
      <button key={String(label)} aria-pressed={market===value} className={market===value?'primary-button':'light-button'}
        onClick={()=>{setMarket(value===true);setReason('');train.reset();select('');setModel(null);}}>{label}</button>)}</div>
    {market && <MarketSuitePanel/>}
    <Panel title={market?'Huấn luyện bộ dự báo thị trường':'Huấn luyện xếp hạng'}>
      {!market && <details><summary>Cấu hình pipeline hiện tại</summary><QueryState query={options}>
        <Records rows={options.data?.pipeline ?? []}/></QueryState></details>}
      {market && <QueryState query={schedule}>{schedule.data && <div className="toolbar">
        <Badge tone={schedule.data.enabled ? 'green':'neutral'}>{schedule.data.enabled ? 'Tự train đang bật':'Tự train đang tắt'}</Badge>
        <span>{schedule.data.mode === 'monthly' ? 'Theo tháng' : 'Sau lô giá, chỉ số hoặc BCTC đã ghi'} · Kiểm tra mỗi {schedule.data.interval_minutes} phút</span>
        <button className="light-button" disabled={toggle.isPending} onClick={() => toggle.mutate(!schedule.data!.enabled)}>{schedule.data.enabled ? 'Tắt tự train':'Bật tự train'}</button>
      </div>}</QueryState>}
      <form className="ledger-filters" onSubmit={e => {e.preventDefault(); if (!train.isPending && reason.trim().length >= 5) train.mutate();}}>
        <label>Lý do chạy<input value={reason} minLength={5} maxLength={300} required onChange={e => setReason(e.target.value)}/></label>
        <button className="primary-button" disabled={train.isPending || reason.trim().length < 5}>Chạy pipeline</button>
      </form>
      {(train.error || toggle.error) && <p role="alert">{(train.error || toggle.error)?.message}</p>}
    </Panel>
    <Panel title="Lịch sử Local AI"><QueryState query={jobs} empty="Chưa có lượt chạy.">
      <div className="table-scroll"><PaginatedTable><thead><tr><th>Lượt chạy</th>{market && <th>Phạm vi</th>}<th>Kích hoạt</th><th>Trạng thái</th><th>Bắt đầu yêu cầu</th>{market && <th>Dự báo</th>}</tr></thead>
        <tbody>{jobs.data?.filter(j=>(j.kind==='market_suite')===market).map(j => <tr key={j.id}><td><button className="text-button" onClick={() => select(j.id)}>{market?'Xem lượt huấn luyện':j.kind} · {j.id}</button></td>
          {market && <td>Rổ nhiều mã<small>{j.result?.cutoff ? 'Dữ liệu đến '+j.result.cutoff : '—'}{j.result?.tasks && ' · '+j.result.tasks.length+' tác vụ'}</small></td>}
          <td>{j.trigger === 'AUTO' ? 'Tự động':'Thủ công'}</td><td><Badge tone={statusTone(j.status)}>{statusLabels[j.status] ?? j.status}</Badge></td><td>{dateTime(j.created_at)}</td>{market && <td>
            {j.result?.version ? <button className="light-button" onClick={()=>select(j.id)}>Xem chỉ số & chọn mã</button> : '—'}
          </td>}</tr>)}</tbody>
      </PaginatedTable></div></QueryState></Panel>
    {!market && <Panel title="Phiên bản mô hình"><QueryState query={models} empty="Chưa có mô hình."><div className="table-scroll"><PaginatedTable>
      <thead><tr><th>Mô hình</th><th>Kỳ</th><th>Trạng thái</th><th>Tạo lúc</th><th>Bản sao</th></tr></thead><tbody>{models.data?.map(m => <tr key={m.id}>
        <td><button className="text-button" onClick={() => {setModel(m); setAction(null); setApproval(''); change.reset();}}>{m.method}</button><small>{m.id}</small></td>
        <td>{m.frequency === 'quarter' ? 'Quý':'Tháng'}</td><td><Badge tone={m.status === 'ACTIVE' ? 'green':'neutral'}>{{TRAINED:'Đã train',ACTIVE:'Đang phục vụ',DISABLED:'Đã tắt',SUPERSEDED:'Đã thay thế',ROLLED_BACK:'Đã thu hồi'}[m.status] ?? m.status}</Badge></td>
        <td>{dateTime(m.created_at)}</td><td>{m.backed_up ? 'Đã sao lưu':'—'}</td></tr>)}</tbody>
    </PaginatedTable></div></QueryState></Panel>}
    {selected && <Drawer title="Chi tiết lượt chạy Local AI" subtitle={selected} onClose={() => select('')}><QueryState query={job}>
      {job.data && <p><Badge tone={statusTone(job.data.status)}>{statusLabels[job.data.status] ?? job.data.status}</Badge>
        {' · '}{job.data.trigger==='AUTO'?'Tự động':'Thủ công'} · {dateTime(job.data.created_at)}
        {job.data.finished_at && ' → '+dateTime(job.data.finished_at)}</p>}
      <p>{job.data?.reason==='Canonical data updated'?'Dữ liệu chuẩn vừa cập nhật':job.data?.reason}</p>
      {job.data?.error && <p role="alert">{job.data.error}</p>}
      {job.data?.kind==='market_suite' && job.data.result?.version && job.data.result.tasks?.length ? <>
        <p>Huấn luyện trên rổ nhiều mã · Dữ liệu đến {job.data.result.cutoff}</p>
        <SuiteResults key={job.data.result.version} version={job.data.result.version} tasks={job.data.result.tasks}/>
      </> : null}
      <details><summary>Nhật ký kỹ thuật</summary><pre>{job.data?.log || 'Đang chờ nhật ký.'}</pre></details>
      {((job.data?.result as {runs?:{name:string; experiment_id:string}[]})?.runs ?? []).map(run =>
        <TrainingReport key={run.experiment_id} id={run.experiment_id} title={run.name}/>)}
      {job.data?.result != null && <details><summary>Kết quả gốc</summary><ApiResult value={job.data.result}/></details>}</QueryState></Drawer>}
    {current && <Drawer title={current.method} subtitle={current.id} onClose={() => {if (!change.isPending) setModel(null);}}>
      {current.experiment_id && <TrainingReport id={current.experiment_id} title="Chi tiết huấn luyện"/>}
      <p>{current.frequency === 'quarter' ? 'Quý':'Tháng'} · Dữ liệu đến {current.artifact?.fit_cutoff ?? '—'} · {current.artifact?.fit_rows ?? '—'} dòng huấn luyện</p>
      <div className="toolbar">{(Object.keys(actions) as (keyof typeof actions)[]).filter(key => {
        if (key === 'restore') return current.backed_up && current.status !== 'ACTIVE';
        if (key === 'disable') return current.status === 'ACTIVE';
        return key !== 'publish' || current.status !== 'ACTIVE';
      }).map(key => <button className="light-button" key={key} disabled={change.isPending}
        onClick={() => {setAction(key); setApproval(''); change.reset();}}>{actions[key]}</button>)}</div>
      {action && <form className="ledger-filters" onSubmit={e => {e.preventDefault(); if (!change.isPending && approval.trim().length >= 5) change.mutate();}}>
        <label>Lý do thao tác<input value={approval} minLength={5} maxLength={300} required onChange={e => setApproval(e.target.value)}/></label>
        <button className="primary-button" disabled={approval.trim().length < 5 || change.isPending}>Xác nhận {actions[action].toLowerCase()}</button>
        {action === 'disable' && <p>Bảng xếp hạng kỳ này sẽ ngừng phục vụ cho đến khi bật một mô hình.</p>}
        {action === 'publish' && <p>Phiên bản này sẽ thay phiên bản đang phục vụ cùng kỳ.</p>}
      </form>}
      {change.error && <p role="alert">{change.error.message}</p>}
      <QueryState query={details}>{details.data && <>
        <h3>Kết quả đánh giá</h3><table><thead><tr><th>Tập đánh giá</th><th>AUC</th><th>Rank IC</th></tr></thead><tbody>
          {(['development','retrospective'] as const).map(k => <tr key={k}><td>{k === 'development' ? 'Phát triển':'Hồi cứu'}</td>
            <td>{details.data?.[k]?.origin_auc?.toFixed(3) ?? '—'}</td><td>{details.data?.[k]?.rank_ic?.toFixed(3) ?? '—'}</td></tr>)}
        </tbody></table>
        <h3>Lịch sử mô hình</h3>{details.data.events.length === 0 ? <p>Chưa có thao tác.</p> :
          <div className="table-scroll"><PaginatedTable><thead><tr><th>Thời điểm</th><th>Thao tác</th><th>Người thực hiện</th><th>Lý do</th></tr></thead>
          <tbody>{details.data.events.map(e => <tr key={e.id}><td>{dateTime(e.created_at)}</td><td>{eventLabels[e.action] ?? e.action}</td><td>{e.actor}</td><td>{e.reason}</td></tr>)}</tbody></PaginatedTable></div>}
      </>}</QueryState></Drawer>}
  </>;
}

type Experiment = {status:string; config:Row; dataset_summary:Row; folds:Row[]; grid_results:Record<string,Row[]>;
  result?: {development?:Record<string,Row>; retrospective?:Record<string,Row>; selected?:string;
    baseline?:string; challenger?:string; gate?:Row; params?:Row; features?:string[]}};

function TrainingReport({id,title}:{id:string; title:string}) {
  const [open,setOpen] = useState(false);
  const report = useQuery({queryKey:['local-ai','experiment',id], enabled:open,
    queryFn:()=>getJson<Experiment>(API_BASE,base+'/experiments/'+id)});
  const data = report.data;
  const result = data?.result;
  return <details onToggle={event=>setOpen(event.currentTarget.open)}><summary>{title}</summary>
    {open && <QueryState query={report}>{data && <>
      <p>{data.status} · Phương pháp được chọn: {result?.selected ?? '—'}</p>
      <details><summary>Dữ liệu đầu vào và đặc trưng</summary><ApiResult value={data.dataset_summary}/>
        <p>{result?.features?.join(', ')}</p></details>
      <details><summary>Cấu hình và quy tắc chia tập</summary><ApiResult value={data.config}/></details>
      <details><summary>Các lần chia tập ({data.folds.length})</summary><Records rows={data.folds}/></details>
      {(['development','retrospective'] as const).map(stage=><details key={stage}><summary>
        {stage==='development'?'So sánh trên tập phát triển':'Đánh giá hồi cứu'}</summary>
        <Records rows={Object.entries(result?.[stage] ?? {}).map(([method,metrics])=>({method,...metrics}))}/></details>)}
      <details><summary>Điều kiện chọn mô hình</summary><p>Đối chứng: {result?.baseline ?? '—'} · Ứng viên: {result?.challenger ?? '—'}</p>
        <ApiResult value={result?.gate}/></details>
      <details><summary>Tham số đã thử và tham số tốt nhất</summary><ApiResult value={result?.params}/>
        {Object.entries(data.grid_results).map(([name,rows])=><details key={name}><summary>{name} ({rows.length})</summary>
          <Records rows={rows.map(row=>({params:row.params,mean_test_score:row.mean_test_score,rank_test_score:row.rank_test_score,...row}))}/></details>)}</details>
      <details><summary>Toàn bộ kết quả thí nghiệm</summary><ApiResult value={result}/></details>
    </>}</QueryState>}
  </details>;
}
