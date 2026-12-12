import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, getJson, postJson, putJson } from '../../shared/api/client';
import { Pagination, usePagination } from '../../shared/components/Pagination';
import { Badge, Drawer, Panel, QueryState } from '../../shared/components/Ui';
import { dateTime } from '../../shared/utils/format';
import { statusLabels, statusTone } from './dataViews';
import { MarketSuitePanel, PublishedForecasts } from './MarketSuitePanel';

const base = '/api/admin/local-ai';
type Mode = 'canonical' | 'monthly';
type Schedule = { enabled: boolean; mode?: Mode };
type Job = {id:string; created_at:string; finished_at?:string; trigger:string; status:string; reason:string;
  error?:string; log?:string; result?:{version?:string; cutoff?:string; tasks?:string[]}};
const tabs = ['Huấn luyện', 'Đánh giá mô hình', 'Dự báo theo mã', 'Hiển thị cho người dùng'] as const;

export function LocalAiPanel() {
  const [tab, setTab] = useState<typeof tabs[number]>('Huấn luyện');
  const [selected, select] = useState('');
  const [version, setVersion] = useState('');
  const [reason, setReason] = useState('');
  const cache = useQueryClient();
  const pages=usePagination();
  const jobs = useQuery({queryKey:['local-ai','suite-jobs',pages.page,pages.size], enabled:tab==='Huấn luyện',
    queryFn:()=>getJson<{items:Job[];total:number}>(API_BASE,base+'/market-suite/training-history?page='+pages.page+'&size='+pages.size)});
  const job = useQuery({queryKey:['local-ai','job',selected], enabled:!!selected, queryFn:()=>getJson<Job>(API_BASE,base+'/jobs/'+selected) });
  const schedule = useQuery({queryKey:['local-ai','auto'], queryFn:()=>getJson<Schedule>(API_BASE,base+'/auto')});
  const change = useMutation({mutationFn:(value:Schedule)=>putJson<Schedule>(API_BASE,base+'/auto',value),
    onSuccess:value=>cache.setQueryData(['local-ai','auto'],value)});
  const train = useMutation({mutationFn:()=>postJson<{job_id:string}>(API_BASE,base+'/market-suite/train',{reason:reason.trim()}),
    onSuccess:data=>{select(data.job_id);setReason('');void cache.invalidateQueries({queryKey:['local-ai']});}});
  const cancel = useMutation({
    mutationFn:(id:string)=>postJson(API_BASE,base+'/jobs/'+id+'/cancel',{}),
    onSuccess:()=>cache.invalidateQueries({queryKey:['local-ai','job']}),
  });
  const current = job.data;
  const currentVersion = current?.result?.version;
  const firstTask = current?.result?.tasks?.[0];
  const scope = useQuery({queryKey:['local-ai','suite-report',currentVersion,firstTask],enabled:!!selected && !!currentVersion && !!firstTask,
    queryFn:()=>getJson<{eligible_tickers:string[]}>(API_BASE,base+'/market-suite/'+currentVersion+'/tasks/'+firstTask)});
  return <>
    <div className="toolbar">{tabs.map(label=><button key={label} aria-pressed={label===tab}
      className={label===tab?'primary-button':'light-button'} onClick={()=>setTab(label)}>{label}</button>)}</div>
    {tab==='Huấn luyện' ? <>
      <Panel title="Huấn luyện bộ dự báo thị trường">
        <QueryState query={schedule}>{schedule.data && <div className="ledger-filters">
          <label>Lịch huấn luyện<select value={schedule.data.mode ?? 'canonical'} disabled={change.isPending}
            onChange={e=>change.mutate({enabled:schedule.data!.enabled,mode:e.target.value as Mode})}>
            <option value="canonical">Sau lô dữ liệu mới</option><option value="monthly">Theo tháng</option></select></label>
          <button className="light-button" disabled={change.isPending}
            onClick={()=>change.mutate({enabled:!schedule.data!.enabled,mode:schedule.data!.mode ?? 'canonical'})}>
            {schedule.data.enabled?'Tắt tự train':'Bật tự train'}</button>
        </div>}</QueryState>
        <form className="ledger-filters" onSubmit={e=>{e.preventDefault();if(!train.isPending && reason.trim().length>=5)train.mutate();}}>
          <label>Lý do chạy<input value={reason} minLength={5} maxLength={300} required onChange={e=>setReason(e.target.value)}/></label>
          <button className="primary-button" disabled={train.isPending || reason.trim().length<5}>Chạy huấn luyện</button>
        </form>{(change.error || train.error) && <p role="alert">{(change.error || train.error)?.message}</p>}
      </Panel>
      <Panel title="Lịch sử huấn luyện dự báo" action={<button type="button" className="light-button" disabled={jobs.isFetching} onClick={() => void jobs.refetch()}>Tải lại</button>}><QueryState query={jobs} empty="Chưa có lượt huấn luyện.">
        <div className="table-scroll"><table><thead><tr><th>Bắt đầu</th><th>Phạm vi</th><th>Kích hoạt</th><th>Trạng thái</th><th>Ngày chốt</th></tr></thead>
        <tbody>{jobs.data?.items.map(j=><tr key={j.id}><td><button className="text-button" onClick={()=>select(j.id)}>{dateTime(j.created_at)}</button></td>
          <td>Rổ cổ phiếu thị trường</td><td>{j.trigger==='AUTO'?'Tự động':'Thủ công'}</td>
          <td><Badge tone={statusTone(j.status)}>{statusLabels[j.status] ?? j.status}</Badge></td><td>{j.result?.cutoff ?? '—'}</td></tr>)}</tbody>
        </table></div>
        {jobs.data?.total===0 && <p>Chưa có lượt huấn luyện.</p>}
        {jobs.data && <Pagination {...pages} total={jobs.data.total} onPage={pages.setPage} onSize={pages.changeSize}/>}</QueryState></Panel>
    </> : tab==='Hiển thị cho người dùng' ? <PublishedForecasts onChoose={()=>setTab('Dự báo theo mã')}/> : <MarketSuitePanel screen={tab==='Đánh giá mô hình'?'evaluation':'prediction'} version={version} setVersion={setVersion}/>}
    {selected && <Drawer title="Chi tiết lượt huấn luyện" subtitle={current ? dateTime(current.created_at) : ''} onClose={()=>select('')}>
      <button type="button" className="light-button" disabled={job.isFetching} onClick={() => void job.refetch()}>Cập nhật tiến độ</button>
      <QueryState query={job}>{current && <>
        <p><Badge tone={statusTone(current.status)}>{statusLabels[current.status] ?? current.status}</Badge>
          {' · '}{current.trigger==='AUTO'?'Tự động':'Thủ công'}{current.finished_at && ' · Kết thúc '+dateTime(current.finished_at)}</p>
        <p>{current.reason==='Canonical data updated'?'Lô dữ liệu chuẩn mới':current.reason?.startsWith('Auto retrain after month end')?'Đến lịch tháng':current.reason}</p>
        {['QUEUED','RUNNING'].includes(current.status) && <button className="light-button"
          disabled={cancel.isPending || (cancel.isSuccess && cancel.variables===current.id)} onClick={()=>cancel.mutate(current.id)}>
          {cancel.isSuccess && cancel.variables===current.id?'Đã yêu cầu dừng':'Dừng lượt huấn luyện'}</button>}
        {cancel.error && cancel.variables===current.id && <p role="alert">{cancel.error.message}</p>}
        {current.error && <p role="alert">{current.error}</p>}
        {currentVersion && <><p>Dữ liệu đến {current.result?.cutoff}</p>
          <QueryState query={scope}>{scope.data?.eligible_tickers && <p>Mã có thể dự báo ({scope.data.eligible_tickers.length}): {scope.data.eligible_tickers.join(', ')}</p>}</QueryState>
          <button className="light-button" onClick={()=>{setVersion(currentVersion);select('');setTab('Đánh giá mô hình');}}>Xem đánh giá lượt này</button></>}
        <details><summary>Nhật ký kỹ thuật</summary><pre>{current.log || 'Đang chờ nhật ký.'}</pre></details>
      </>}</QueryState></Drawer>}
  </>;
}
