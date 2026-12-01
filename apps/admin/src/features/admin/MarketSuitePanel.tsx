import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, getJson, postJson, putJson } from '../../shared/api/client';
import { Badge, Drawer, Panel, QueryState } from '../../shared/components/Ui';
import { ApiResult, Records, type Row } from './Records';

const base = '/api/admin/local-ai/market-suite';
type Version = {id:string; active:boolean; cutoff:string; tasks:string[]; snapshot_time:string; backed_up:boolean};
type Report = {summary:{selection:Row; development:Row; retrospective:Row; origins:number; matured:number; latest_rows:number};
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

export function MarketSuitePanel() {
  const cache = useQueryClient();
  const [version, setVersion] = useState('');
  const [task, setTask] = useState('');
  const [ticker, setTicker] = useState('FPT');
  const [target, setTarget] = useState('');
  const [action, setAction] = useState<keyof typeof actions | ''>('');
  const [reason, setReason] = useState('');
  const versions = useQuery({queryKey:['local-ai','market-suite'],queryFn:()=>getJson<Version[]>(API_BASE,base),refetchInterval:15000});
  const item = versions.data?.find(v=>v.id===version) ?? versions.data?.[0];
  const url = base+'/'+item?.id;
  const report = useQuery({queryKey:['local-ai','suite-report',item?.id,task], enabled:!!item && !!task,
    queryFn:()=>getJson<Report>(API_BASE,url+'/tasks/'+task)});
  const events = useQuery({queryKey:['local-ai','suite-events',item?.id], enabled:!!item,
    queryFn:()=>getJson<Row[]>(API_BASE,url+'/events')});
  const prediction = useMutation({mutationFn:()=>getJson<Row>(API_BASE,url+'/prediction/'+ticker.trim().toUpperCase())});
  const operate = useMutation({mutationFn:()=>postJson(API_BASE,url+'/'+action,{reason:reason.trim()}),
    onSuccess:()=>{setReason(''); setAction(''); void cache.invalidateQueries({queryKey:['local-ai']});}});
  return <Panel title="Gói dự báo thị trường"><QueryState query={versions}>{item && <>
    <div className="ledger-filters"><label>Phiên bản<select value={item.id} onChange={e=>{
      setVersion(e.target.value);setTarget('');setTask('');setAction('');setReason('');prediction.reset();operate.reset();
    }}>{versions.data?.map(v=><option key={v.id} value={v.id}>{v.id} · {v.cutoff}</option>)}</select></label>
    <div><Badge tone={item.active?'green':'neutral'}>{item.active?'Đang sử dụng':'Chưa bật'}</Badge></div></div>
    <p>Ngày chốt {item.cutoff} · Snapshot {item.snapshot_time} · {item.tasks.length} tác vụ nghiên cứu</p>
    <div className="toolbar">{item.tasks.map(t=><button className="light-button" key={t} onClick={()=>setTask(t)}>{taskName(t)}</button>)}</div>
    <form className="ledger-filters" onSubmit={e=>{e.preventDefault();setVersion(item.id);setTarget(ticker);prediction.mutate();}}>
      <label>Mã chứng khoán<input required pattern="[A-Z0-9]{2,12}" value={ticker}
        onChange={e=>{setTicker(e.target.value.toUpperCase());setTarget('');prediction.reset();}}/></label>
      <button className="light-button" disabled={prediction.isPending}>Chạy thử trên snapshot</button></form>
    {target && <ForecastVisibility key={url+'/'+target} url={url} ticker={target}/>}
    {prediction.error && <p role="alert">{prediction.error.message}</p>}
    {prediction.data && <details open><summary>Kết quả dự báo</summary><ApiResult value={prediction.data}/></details>}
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
      <h3>Kết quả chọn mô hình</h3><ApiResult value={report.data.summary.selection}/>
      <h3>So sánh trên tập phát triển</h3><ApiResult value={report.data.summary.development}/>
      <h3>Đánh giá hồi cứu</h3><ApiResult value={report.data.summary.retrospective}/>
      <details><summary>Tham số và quy tắc chia tập</summary><ApiResult value={report.data.plan}/><ApiResult value={report.data.selection_time}/></details>
      <details><summary>Đặc trưng đầu vào</summary><ApiResult value={report.data.contract}/></details>
      <details><summary>Các lượt khớp mô hình ({report.data.folds.length})</summary><Records rows={report.data.folds}/></details>
    </>}</QueryState></Drawer>}
  </>}</QueryState></Panel>;
}
