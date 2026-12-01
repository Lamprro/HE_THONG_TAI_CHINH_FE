import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, getJson, postJson, putJson } from '../../shared/api/client';
import { PaginatedTable } from '../../shared/components/Pagination';
import { Badge, Drawer, Panel, QueryState } from '../../shared/components/Ui';
import { dateTime } from '../../shared/utils/format';
import { statusLabels, statusTone } from './dataViews';

const base = '/api/admin/local-ai';
type Job = { id: string; kind: string; status: string; trigger: string; created_at: string; reason: string; log?: string; error?: string; result?: unknown };
type Model = { id: string; method: string; frequency: string; status: string; created_at: string };
type Schedule = { enabled: boolean; mode?: string; interval_minutes: number };

export function LocalAiPanel() {
  const cache = useQueryClient();
  const [selected, select] = useState('');
  const [publish, setPublish] = useState<Model | null>(null);
  const [reason, setReason] = useState('');
  const [approval, setApproval] = useState('');
  const jobs = useQuery({queryKey: ['local-ai','jobs'], queryFn: () => getJson<Job[]>(API_BASE, base+'/jobs'), refetchInterval: 5000});
  const models = useQuery({queryKey: ['local-ai','models'], queryFn: () => getJson<Model[]>(API_BASE, base+'/models'), refetchInterval: 15000});
  const schedule = useQuery({queryKey: ['local-ai','auto'], queryFn: () => getJson<Schedule>(API_BASE, base+'/auto')});
  const job = useQuery({queryKey: ['local-ai','job',selected], enabled: !!selected, queryFn: () => getJson<Job>(API_BASE, base+'/jobs/'+selected),
    refetchInterval: q => ['QUEUED','RUNNING'].includes(q.state.data?.status ?? '') ? 3000 : false});
  const refresh = () => cache.invalidateQueries({queryKey:['local-ai']});
  const train = useMutation({mutationFn: () => postJson<{job_id:string}>(API_BASE,base+'/pipeline',{reason:reason.trim()}),
    onSuccess: data => { select(data.job_id); setReason(''); void refresh(); }});
  const toggle = useMutation({mutationFn: (enabled:boolean) => putJson<Schedule>(API_BASE,base+'/auto',{enabled}), onSuccess: refresh});
  const release = useMutation({mutationFn: (model:Model) => postJson(API_BASE,base+'/models/'+model.id+'/publish',{reason:approval.trim()}),
    onSuccess: () => { setPublish(null); setApproval(''); void refresh(); }});
  return <>
    <Panel title="Huấn luyện Local AI">
      <QueryState query={schedule}>{schedule.data && <div className="toolbar">
        <Badge tone={schedule.data.enabled ? 'green':'neutral'}>{schedule.data.enabled ? 'Tự train đang bật':'Tự train đang tắt'}</Badge>
        <span>{schedule.data.mode === 'monthly' ? 'Theo tháng' : 'Sau lô giá, chỉ số hoặc BCTC đã ghi'} · Kiểm tra mỗi {schedule.data.interval_minutes} phút</span>
        <button className="light-button" disabled={toggle.isPending} onClick={() => toggle.mutate(!schedule.data!.enabled)}>{schedule.data.enabled ? 'Tắt tự train':'Bật tự train'}</button>
      </div>}</QueryState>
      <form className="ledger-filters" onSubmit={e => {e.preventDefault(); if (!train.isPending && reason.trim().length >= 5) train.mutate();}}>
        <label>Lý do chạy<input value={reason} minLength={5} maxLength={300} required onChange={e => setReason(e.target.value)}/></label>
        <button className="primary-button" disabled={train.isPending || reason.trim().length < 5}>Chạy pipeline</button>
      </form>
      {(train.error || toggle.error) && <p role="alert">{(train.error || toggle.error)?.message}</p>}
    </Panel>
    <Panel title="Lịch sử Local AI"><QueryState query={jobs} empty="Chưa có lượt chạy.">
      <div className="table-scroll"><PaginatedTable><thead><tr><th>Lượt chạy</th><th>Kích hoạt</th><th>Trạng thái</th><th>Bắt đầu yêu cầu</th></tr></thead>
        <tbody>{jobs.data?.map(j => <tr key={j.id}><td><button className="text-button" onClick={() => select(j.id)}>{j.kind} · {j.id}</button></td>
          <td>{j.trigger === 'AUTO' ? 'Tự động':'Thủ công'}</td><td><Badge tone={statusTone(j.status)}>{statusLabels[j.status] ?? j.status}</Badge></td><td>{dateTime(j.created_at)}</td></tr>)}</tbody>
      </PaginatedTable></div></QueryState></Panel>
    <Panel title="Phiên bản mô hình"><QueryState query={models} empty="Chưa có mô hình."><div className="table-scroll"><PaginatedTable>
      <thead><tr><th>Mô hình</th><th>Kỳ</th><th>Trạng thái</th><th>Tạo lúc</th><th></th></tr></thead><tbody>{models.data?.map(m => <tr key={m.id}><td>{m.method}<small>{m.id}</small></td>
        <td>{m.frequency === 'quarter' ? 'Quý':'Tháng'}</td><td><Badge tone={m.status === 'ACTIVE' ? 'green':'neutral'}>{{TRAINED:'Đã train',ACTIVE:'Đang phục vụ',SUPERSEDED:'Đã thay thế',ROLLED_BACK:'Đã thu hồi'}[m.status] ?? m.status}</Badge></td>
        <td>{dateTime(m.created_at)}</td><td>{m.status === 'TRAINED' && <button className="text-button" onClick={() => {setApproval('');setPublish(m);}}>Phát hành</button>}</td></tr>)}</tbody>
    </PaginatedTable></div></QueryState></Panel>
    {selected && <Drawer title="Chi tiết lượt chạy Local AI" subtitle={selected} onClose={() => select('')}><QueryState query={job}>
      <p>{job.data?.reason}</p>{job.data?.error && <p role="alert">{job.data.error}</p>}<h3>Nhật ký</h3><pre>{job.data?.log || 'Đang chờ nhật ký.'}</pre>
      {job.data?.result != null && <details><summary>Kết quả</summary><pre>{JSON.stringify(job.data.result,null,2)}</pre></details>}</QueryState></Drawer>}
    {publish && <Drawer title="Phát hành mô hình" subtitle={publish.method+' · '+publish.id} onClose={() => setPublish(null)}>
      <p>Phiên bản này sẽ phục vụ bảng xếp hạng theo {publish.frequency === 'quarter' ? 'quý':'tháng'}.</p>
      <label>Lý do phát hành<input value={approval} maxLength={300} onChange={e => setApproval(e.target.value)}/></label>
      <button className="primary-button" disabled={approval.trim().length < 5 || release.isPending} onClick={() => release.mutate(publish)}>Xác nhận phát hành</button>
      {release.error && <p role="alert">{release.error.message}</p>}</Drawer>}
  </>;
}
