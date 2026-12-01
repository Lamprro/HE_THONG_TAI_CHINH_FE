import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, getJson, postJson, putJson } from '../../shared/api/client';
import { Badge, Drawer, Panel, QueryState } from '../../shared/components/Ui';
import { useScopeQueries } from '../data-scope/api';
import { ApiResult, Records, type Row } from './Records';

const base = '/api/admin/local-ai/market-suite';
type Version = {id:string; active:boolean; cutoff:string; tasks:string[]; snapshot_time:string; backed_up:boolean};
type Report = {eligible_tickers?:string[]; summary:{selection:Row; development:Row; retrospective:Row; origins:number; matured:number; latest_rows:number};
  contract:Row; plan:Row; selection_time:Row; folds:Row[]};
const names: Record<string,string> = {return_h1:'Tỷ suất sinh lời',drawdown_h1:'Sụt giảm tối đa',
  volatility_h1:'Biến động',quantile_h1:'Phân vị lợi suất',ensemble_h1:'Mô hình kết hợp'};
const taskName = (task:string) => names[task] ?? ('Xu hướng · '+task.split('_')[1]?.toUpperCase());
const actions = {publish:'Bật gói nghiên cứu',disable:'Tắt gói',backup:'Sao lưu',restore:'Khôi phục'};

function ForecastVisibility({ url, ticker }: { url: string; ticker: string }) {
  const cache = useQueryClient();
  const endpoint = url + '/prediction/' + ticker + '/visibility';
  const key = ['local-ai','forecast-visibility',url,ticker];
  const state = useQuery({queryKey:key, queryFn:()=>getJson<{visible:boolean}>(API_BASE,endpoint)});
  const update = useMutation({
    mutationFn:(visible:boolean)=>putJson<{visible:boolean}>(API_BASE,endpoint,{visible}),
    onSuccess:result=>cache.setQueryData(key,result),
    onSettled:()=>cache.invalidateQueries({queryKey:key}),
  });
  return <section aria-label="Hiển thị dự báo trên trang user">
    <h3>Dự báo nghiên cứu của {ticker} trên trang user</h3>
    <QueryState query={state}>{state.data && <div className="toolbar">
      <Badge tone={state.data.visible?'green':'neutral'}>{state.data.visible?'Đang hiển thị':'Đang ẩn'}</Badge>
      <button className="light-button" disabled={update.isPending} onClick={()=>update.mutate(!state.data.visible)}>
        {state.data.visible?'Ẩn dự báo khỏi trang user':'Hiện dự báo nghiên cứu trên trang user'}
      </button></div>}</QueryState>
    {update.error && <p role="alert">{update.error.message}</p>}
  </section>;
}

const percent = new Intl.NumberFormat('vi-VN', {style:'percent', maximumFractionDigits:2});
const decimal = new Intl.NumberFormat('vi-VN', {maximumFractionDigits:3});
function formatted(v:unknown, pct=false) {
  return typeof v==='number' && Number.isFinite(v) ? (pct?percent:decimal).format(v) : '—';
}
const evaluationFields: [string,string,boolean][] = [
  ['n','Mẫu đánh giá',false],['quarters','Số quý',false],['balanced_accuracy','Độ chính xác cân bằng',true],
  ['accuracy','Độ chính xác',true],['recall_up','Nhận diện chiều tăng',true],['recall_not_up','Nhận diện chiều không tăng',true],
  ['mae','Sai số tuyệt đối (MAE)',false],['rmse','Sai số RMSE',false],['bias','Độ lệch',false],
  ['coverage','Độ phủ khoảng dự báo',true],['median_mae','MAE trung vị',false],['width','Độ rộng khoảng',false],
];
function Evaluation({summary}:{summary:Report['summary']}) {
  const dev=summary.development?.selected as Row|undefined;
  const retro=summary.retrospective?.selected as Row|undefined;
  return <><p>Mô hình được chọn: <strong>{String(summary.selection.selected ?? '—')}</strong>
    {' · '}{summary.origins} mẫu · {summary.matured} mẫu có nhãn</p>
    <div className="table-scroll"><table><thead><tr><th>Chỉ số huấn luyện</th><th>Tập phát triển</th><th>Kiểm tra hồi cứu</th></tr></thead>
    <tbody>{evaluationFields.filter(([k])=>dev?.[k]!=null || retro?.[k]!=null).map(([k,name,pct])=>
      <tr key={k}><td>{name}</td><td>{formatted(dev?.[k],pct)}</td><td>{formatted(retro?.[k],pct)}</td></tr>)}</tbody></table></div></>;
}
function predictionValue(r:Row) {
  if(r.direction==='UP' || r.direction==='NOT_UP')return (r.direction==='UP'?'Tăng':'Không tăng')+' · Điểm '+formatted(r.score_up);
  if(r.return_unit==='FRACTION')return ['p10','p50','p90'].map(q=>q.toUpperCase()+' '+formatted(r['return_'+q],true)).join(' · ');
  return formatted(r.prediction,true);
}

export function SuiteResults({version,tasks}:{version:string; tasks:string[]}) {
  const [metric,chooseMetric]=useState(tasks[0] ?? '');
  const [ticker,chooseTicker]=useState('');
  const url=base+'/'+version;
  const report=useQuery({queryKey:['local-ai','suite-report',version,metric],enabled:!!metric,
    queryFn:()=>getJson<Report>(API_BASE,url+'/tasks/'+metric),staleTime:300000});
  const {securities,companies}=useScopeQueries(true);
  function company(symbol:string) {
    const security=securities.data?.find(s=>s.symbol===symbol);
    const name=companies.data?.find(c=>c.id===security?.companyId)?.legalName;
    return [symbol,name,security?.exchange].filter(Boolean).join(' · ');
  }
  const prediction=useQuery({queryKey:['local-ai','suite-prediction',version,ticker],enabled:!!ticker,
    queryFn:()=>getJson<{results:{ticker:string;predictions:Record<string,Row>}[]}>(API_BASE,url+'/prediction/'+ticker),
    staleTime:300000});
  const result=prediction.data?.results.find(r=>r.ticker===ticker);
  return <section><h3>Đánh giá lượt huấn luyện</h3>
    <div className="ledger-filters"><label>Chỉ tiêu đánh giá<select value={metric} onChange={e=>chooseMetric(e.target.value)}>
      {tasks.map(t=><option value={t} key={t}>{taskName(t)}</option>)}</select></label></div>
    <QueryState query={report}>{report.data && <>
      <Evaluation summary={report.data.summary}/>
      <h3>Chọn dự báo hiển thị cho user</h3>
      {report.data.eligible_tickers ? <div className="ledger-filters"><label>Mã và công ty ({report.data.eligible_tickers.length} mã có thể dự báo)
        <select value={ticker} onChange={e=>chooseTicker(e.target.value)}>
          <option value="">Chọn mã chứng khoán…</option>
          {report.data.eligible_tickers.map(s=><option value={s} key={s}>{company(s)}</option>)}
        </select></label></div> : <p>Chưa có danh sách mã của phiên bản này.</p>}
    </>}</QueryState>
    {ticker && <><h4>{company(ticker)}</h4>
      <QueryState query={prediction}>{result && <div className="table-scroll"><table>
        <thead><tr><th>Chỉ tiêu dự báo</th><th>Kỳ</th><th>Kết quả nghiên cứu</th></tr></thead>
        <tbody>{Object.entries(result.predictions).map(([task,r])=><tr key={task}><td>{taskName(task)}</td>
          <td>{String(r.target_period ?? '—')}</td><td>{predictionValue(r)}</td></tr>)}</tbody></table></div>}</QueryState>
      <ForecastVisibility key={version+ticker} url={url} ticker={ticker}/>
    </>}
  </section>;
}

export function MarketSuitePanel() {
  const cache = useQueryClient();
  const [version, setVersion] = useState('');
  const [task, setTask] = useState('');
  const [action, setAction] = useState<keyof typeof actions | ''>('');
  const [reason, setReason] = useState('');
  const versions = useQuery({queryKey:['local-ai','market-suite'],queryFn:()=>getJson<Version[]>(API_BASE,base),refetchInterval:15000});
  const item = versions.data?.find(v=>v.id===version) ?? versions.data?.[0];
  const url = base+'/'+item?.id;
  const report = useQuery({queryKey:['local-ai','suite-report',item?.id,task], enabled:!!item && !!task,
    queryFn:()=>getJson<Report>(API_BASE,url+'/tasks/'+task)});
  const events = useQuery({queryKey:['local-ai','suite-events',item?.id], enabled:!!item,
    queryFn:()=>getJson<Row[]>(API_BASE,url+'/events')});
  const operate = useMutation({mutationFn:()=>postJson(API_BASE,url+'/'+action,{reason:reason.trim()}),
    onSuccess:()=>{setReason(''); setAction(''); void cache.invalidateQueries({queryKey:['local-ai']});}});
  return <Panel title="Gói dự báo thị trường"><QueryState query={versions}>{item && <>
    <div className="ledger-filters"><label>Phiên bản<select value={item.id} onChange={e=>{
      setVersion(e.target.value);setTask('');setAction('');setReason('');operate.reset();
    }}>{versions.data?.map(v=><option key={v.id} value={v.id}>{v.id} · {v.cutoff}</option>)}</select></label>
    <div><Badge tone={item.active?'green':'neutral'}>{item.active?'Đang sử dụng':'Chưa bật'}</Badge></div></div>
    <p>Ngày chốt {item.cutoff} · Snapshot {item.snapshot_time} · {item.tasks.length} tác vụ nghiên cứu</p>
    <div className="toolbar">{item.tasks.map(t=><button className="light-button" key={t} onClick={()=>setTask(t)}>{taskName(t)}</button>)}</div>
    <SuiteResults key={item.id} version={item.id} tasks={item.tasks}/>
    <div className="toolbar">{(Object.keys(actions) as (keyof typeof actions)[]).filter(a=>
      a==='publish'? !item.active : a==='disable'?item.active:a==='restore'?item.backed_up && !item.active && item.id!=='market-v2-20261023':true)
      .map(a=><button className="light-button" key={a} onClick={()=>{setAction(a);setReason('');operate.reset();}}>{actions[a]}</button>)}</div>
    {action && <form className="ledger-filters" onSubmit={e=>{e.preventDefault();operate.mutate();}}>
      <label>Lý do thao tác<input required minLength={5} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <button disabled={reason.trim().length<5 || operate.isPending}>Xác nhận {actions[action].toLowerCase()}</button></form>}
    {operate.error && <p role="alert">{operate.error.message}</p>}
    <details><summary>Lịch sử phiên bản</summary><QueryState query={events}><Records rows={events.data ?? []}/></QueryState></details>
    {task && <Drawer title={taskName(task)} subtitle={item.id} onClose={()=>setTask('')}><QueryState query={report}>{report.data && <>
      <p>{report.data.summary.origins} mẫu · {report.data.summary.matured} mẫu có nhãn · {report.data.summary.latest_rows} mẫu dự báo</p>
      <Evaluation summary={report.data.summary}/>
      <details><summary>Đối chiếu ứng viên và mô hình cơ sở</summary><ApiResult value={report.data.summary}/></details>
      <details><summary>Tham số và quy tắc chia tập</summary><ApiResult value={report.data.plan}/><ApiResult value={report.data.selection_time}/></details>
      <details><summary>Đặc trưng đầu vào</summary><ApiResult value={report.data.contract}/></details>
      <details><summary>Các lượt khớp mô hình ({report.data.folds.length})</summary><Records rows={report.data.folds}/></details>
    </>}</QueryState></Drawer>}
  </>}</QueryState></Panel>;
}
