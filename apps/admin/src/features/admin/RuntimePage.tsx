import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_BASE, getJson, requestJson } from '../../shared/api/client';
import type { AdminRuntime, AdminScheduler } from '../../shared/api/admin-contract';
import { Badge, Drawer, Panel, QueryState } from '../../shared/components/Ui';
import { ApiResult } from './Records';
import { dateTime } from '../../shared/utils/format';

const schedulerLabels: Record<string, string> = {
  ingestion: 'Lấy dữ liệu theo lịch',
  macro: 'Cập nhật dữ liệu vĩ mô',
  validation: 'Kiểm tra dữ liệu chờ',
  'security-job-reconciliation': 'Đồng bộ job theo mã',
  llm: 'Phân tích tin bằng AI',
  'news-recovery': 'Khôi phục nội dung tin',
};

const paidSchedulers = ['llm', 'news-recovery'];

const runtimeKey = ['admin-runtime'];

function schedulerInterval(ms: number) {
  if (ms % 86400000 === 0) return `${ms / 86400000} ngày`;
  if (ms % 3600000 === 0) return `${ms / 3600000} giờ`;
  if (ms % 60000 === 0) return `${ms / 60000} phút`;
  if (ms % 1000 === 0) return `${ms / 1000} giây`;
  return `${ms} ms`;
}

function RuntimeIntegration({ title, endpoint }: { title: string; endpoint: string }) {
  const query = useQuery({
    queryKey: ['runtime-card', endpoint],
    queryFn: () => getJson(API_BASE, '/api/external-financial-data/' + endpoint),
    staleTime: 30000,
  });
  return <section><h3>{title}</h3><QueryState query={query}><ApiResult value={query.data}/></QueryState></section>;
}

export function RuntimePage({ javaLoading, javaUp }: { javaLoading: boolean; javaUp: boolean }) {
  const [details, setDetails] = useState(false);
  const [change, setChange] = useState<{ name: string; enabled: boolean } | null>(null);
  const saving = useRef(false);
  const cache = useQueryClient();
  const runtime = useQuery({
    queryKey: runtimeKey, queryFn: () => getJson<AdminRuntime>(API_BASE, '/api/admin/console/runtime'),
  });
  const updateSchedule = useMutation({
    mutationFn: ({ name, enabled }: { name: string; enabled: boolean }) =>
      requestJson<AdminScheduler>(API_BASE, `/api/admin/console/runtime/schedulers/${encodeURIComponent(name)}`, 'PATCH', { enabled }),
    onMutate: () => cache.cancelQueries({ queryKey: runtimeKey }),
    onSuccess: (scheduler, { name }) => {
      cache.setQueryData<AdminRuntime>(runtimeKey, current =>
        current && { ...current, schedulers: { ...current.schedulers, [name]: scheduler } },
      );
    },
    // Success or failure, show what the server really holds before closing the confirmation.
    onSettled: async () => {
      await cache.invalidateQueries({ queryKey: runtimeKey });
      saving.current = false;
      setChange(null);
    },
  });
  const confirmChange = () => {
    if (!change || saving.current) return;
    saving.current = true;
    updateSchedule.mutate(change);
  };
  const python = useQuery({
    queryKey: ['runtime-card', 'health'],
    queryFn: () => getJson<{ status?: string }>(API_BASE, '/api/external-financial-data/health'),
    staleTime: 30000,
  });
  const status = runtime.data;
  const pythonStatus = python.isError ? 'Không kết nối được'
    : python.isPending ? 'Đang kiểm tra' : python.data?.status === 'ok' ? 'Đã kết nối' : 'Chưa xác định';
  const schedulers = Object.entries(status?.schedulers ?? {});
  const enabled = schedulers.filter(([, scheduler]) => scheduler.enabled).length;

  return <div className="admin-stack">
    <Panel title="Kết nối dịch vụ" className="runtime-panel"
      note={runtime.dataUpdatedAt ? `Kiểm tra lúc ${dateTime(new Date(runtime.dataUpdatedAt).toISOString())}${runtime.isError ? ' · lần kiểm tra mới nhất bị lỗi' : ''}` : 'Chưa có lần kiểm tra thành công'}
      action={<button type="button" className="light-button" disabled={runtime.isFetching || python.isFetching} onClick={() => { void runtime.refetch(); void python.refetch(); }}>Kiểm tra lại</button>}>
      <dl className="runtime-grid">
        <div><dt>Java</dt><dd><Badge tone={javaLoading ? 'neutral' : javaUp ? 'green' : 'red'}>
          {javaLoading ? 'Đang kiểm tra' : javaUp ? 'Đã kết nối' : 'Không kết nối được'}</Badge></dd></div>
        <div><dt>PostgreSQL</dt><dd><Badge tone={runtime.isError ? 'neutral' : status?.database === 'UP' ? 'green' : status?.database === 'DOWN' ? 'red' : 'neutral'}>
          {runtime.isError ? 'Chưa xác định' : status?.database === 'UP' ? 'Đã kết nối' : status?.database === 'DOWN' ? 'Không kết nối được' : runtime.isPending ? 'Đang kiểm tra' : 'Chưa xác định'}</Badge></dd></div>
        <div><dt>Python</dt><dd><Badge tone={python.isError ? 'red' : python.data?.status === 'ok' ? 'green' : 'neutral'}>{pythonStatus}</Badge></dd></div>
      </dl>
      {python.isError && <p className="runtime-error" role="alert">{python.error.message} <button className="text-button" onClick={() => python.refetch()}>Thử lại Python</button></p>}
      <details className="runtime-details" onToggle={event => setDetails(event.currentTarget.open)}>
        <summary>Nhà cung cấp và dữ liệu Python hỗ trợ</summary>
        {details && <div className="runtime-integrations">
          <RuntimeIntegration title="Nhà cung cấp" endpoint="providers"/>
          <RuntimeIntegration title="Dữ liệu hỗ trợ" endpoint="capabilities"/>
        </div>}
      </details>
    </Panel>
    <Panel title="Lịch tự động" className="runtime-panel"
      action={status && <Badge>{status.timezone.replace('Asia/Ho_Chi_Minh', 'Giờ Việt Nam')}</Badge>}>
      <QueryState query={runtime}>{status && <>
        <div className="runtime-schedule-header">
          <span>Xử lý lệnh quản trị</span>
          <Badge tone={status.adminWorkers.commandsEnabled ? 'green' : 'neutral'}>{status.adminWorkers.commandsEnabled ? 'Bật' : 'Tắt'}</Badge>
        </div>
        {schedulers.length > 0 ? <>
          <h3>Lịch nền · {enabled}/{schedulers.length} bật</h3>
          <dl className="runtime-grid runtime-schedulers">{schedulers.map(([name, scheduler]) => {
            const label = schedulerLabels[name] ?? name;
            return <div key={name}>
              <dt>{label}{scheduler.intervalMs !== undefined && <small>Chu kỳ {schedulerInterval(scheduler.intervalMs)}</small>}</dt>
              <dd>
                <Badge tone={scheduler.enabled ? 'green' : 'neutral'}>{scheduler.enabled ? 'Đang bật' : 'Đang tắt'}</Badge>
                {scheduler.intervalMs !== undefined && <button
                  type="button" className="light-button"
                  aria-label={`${scheduler.enabled ? 'Tắt' : 'Bật'} ${label.toLowerCase()}`}
                  onClick={() => { updateSchedule.reset(); setChange({ name, enabled: !scheduler.enabled }); }}
                >{scheduler.enabled ? 'Tắt' : 'Bật'}</button>}
              </dd>
            </div>;
          })}</dl>
          {updateSchedule.error && !change && <p className="runtime-error" role="alert">Chưa xác nhận được thay đổi lịch: {updateSchedule.error.message}</p>}
        </> : <p className="subtle">Chưa có cấu hình lịch nền.</p>}
      </>}</QueryState>
    </Panel>
    {change && <Drawer title={`${change.enabled ? 'Bật' : 'Tắt'} lịch: ${schedulerLabels[change.name] ?? change.name}`} subtitle={change.name} onClose={() => { if (!saving.current) setChange(null); }}>
      <div className="detail-section">
        <p>{change.enabled ? 'Lịch sẽ tự chạy theo chu kỳ đã cấu hình cho đến khi bạn tắt.' : 'Lịch sẽ không tự chạy thêm lượt mới cho đến khi bạn bật lại.'} Các lịch khác giữ nguyên.</p>
        {change.enabled && paidSchedulers.includes(change.name) && <p className="state-error" role="alert">Lịch này có thể gọi nhà cung cấp AI trả phí ở mỗi chu kỳ và phát sinh chi phí.</p>}
        <div className="toolbar">
          <button type="button" className="primary-button" disabled={updateSchedule.isPending} onClick={confirmChange}>{updateSchedule.isPending ? 'Đang lưu…' : change.enabled ? 'Xác nhận bật' : 'Xác nhận tắt'}</button>
          <button type="button" className="light-button" disabled={updateSchedule.isPending} onClick={() => setChange(null)}>Hủy</button>
        </div>
      </div>
    </Drawer>}
  </div>;
}
