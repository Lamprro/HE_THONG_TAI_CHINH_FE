import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { API_BASE, getJson } from '../../shared/api/client';
import { onAdminCommandChanged, onAdminCommandStreamReconnected } from './useAdminCommandEvents';
import { Pagination, usePagination } from '../../shared/components/Pagination';
import { Panel, QueryState } from '../../shared/components/Ui';
import type { RunLink } from './AiRunHistory';
import { CommandTracker } from './CommandTracker';
import { Records, type Row } from './Records';
import { statusLabels, tableStatuses, useHistoryPage, type HistoryPage } from './dataViews';

export function OperationsHistory({ onRun, onRaw, onAiRun }: {
  onRun: (id: string) => void;
  onRaw: (id: string) => void;
  onAiRun: (run: RunLink) => void;
}) {
  const { page, size, setPage, changeSize } = usePagination();
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [command, setCommand] = useState<string | null>(null);
  const data = useHistoryPage<Row>('/api/admin/console/commands', page, size, filter);
  const statuses = tableStatuses.admin_commands;
  const cache = useQueryClient();
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const key = ['admin-rows', '/api/admin/console/commands', page, size, filter];
    const pending = new Map<string, AbortController>();
    const stopReconnect = onAdminCommandStreamReconnected(() => setHasChanges(true));
    const stop = onAdminCommandChanged(id => {
      const current = cache.getQueryData<HistoryPage<Row>>(key);
      if (!current?.content.some(row => row.id === id) || cache.isFetching({ queryKey: key, exact: true })) {
        setHasChanges(true);
        return;
      }
      pending.get(id)?.abort();
      const controller = new AbortController();
      pending.set(id, controller);
      const params = new URLSearchParams(filter);
      params.set('id', id);
      params.set('size', '1');
      void getJson<HistoryPage<Row>>(API_BASE, '/api/admin/console/commands?' + params, controller.signal)
        .then(({ content: [updated] }) => {
          if (controller.signal.aborted) return;
          cache.setQueryData<typeof current>(key, old => old && {
            ...old,
            content: old.content.flatMap(row => row.id !== id ? [row] : updated ? [{ ...row, ...updated }] : []),
            totalElements: !updated && old.content.some(row => row.id === id) ? old.totalElements - 1 : old.totalElements,
          });
          if (!updated) setHasChanges(true);
        })
        .catch(() => { if (!controller.signal.aborted) setHasChanges(true); })
        .finally(() => { if (pending.get(id) === controller) pending.delete(id); });
    });
    return () => {
      stop();
      stopReconnect();
      pending.forEach(controller => controller.abort());
    };
  }, [cache, page, size, filter]);

  return <div className="admin-stack">
    <Panel title="Tác vụ nền" action={<button type="button" className="light-button" disabled={data.isFetching} onClick={() => { setHasChanges(false); void data.refetch(); }}>Tải lại tác vụ nền</button>}>
      <form className="ledger-filters" onSubmit={e => {
        e.preventDefault();
        setPage(0);
        setFilter(`search=${encodeURIComponent(query)}${status ? `&status=${encodeURIComponent(status)}` : ''}`);
      }}>
        <label>Tìm mã / ID / nội dung<input value={query} onChange={e => setQuery(e.target.value)} maxLength={100}/></label>
        <label>Trạng thái<select aria-label="Trạng thái" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">Tất cả</option>
          {statuses.map(value => <option key={value} value={value}>{statusLabels[value] ?? value}</option>)}
        </select></label>
        <div className="ledger-actions">
          <button className="primary-button">Lọc lịch sử</button>
          <button type="button" className="light-button" onClick={() => { setQuery(''); setStatus(''); setFilter(''); setPage(0); }}>Xóa bộ lọc</button>
        </div>
      </form>
      {hasChanges && <p className="subtle" role="status">Danh sách có thay đổi. Tải lại để cập nhật các dòng còn lại.</p>}
      <QueryState query={data}>
        <Records
          serverPaged
          rows={Array.isArray(data.data?.content) ? data.data.content : []}
          onRun={onRun}
          onRaw={onRaw}
          actions={row => <button className="text-button" onClick={() => setCommand(String(row.id))}>Theo dõi / xử lý</button>}
        />
        <Pagination page={page} size={size} total={data.data?.totalElements ?? 0} onPage={setPage} onSize={changeSize} busy={data.isFetching}/>
      </QueryState>
    </Panel>
    {command && <CommandTracker key={command} id={command} onRun={onRun} onCommand={setCommand} onAiRun={onAiRun}/>}
  </div>;
}
