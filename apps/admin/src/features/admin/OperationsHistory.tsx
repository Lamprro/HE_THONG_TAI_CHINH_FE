import { useState } from 'react';
import { Pagination, usePagination } from '../../shared/components/Pagination';
import { Panel, QueryState } from '../../shared/components/Ui';
import type { RunLink } from './AiRunHistory';
import { CommandTracker } from './CommandTracker';
import { Records } from './Records';
import { statusLabels, tableStatuses, useAdminRows } from './dataViews';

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
  const data = useAdminRows('admin_commands', page, size, filter, { refetchInterval: 5000 });
  const statuses = tableStatuses.admin_commands;

  return <div className="admin-stack">
    <Panel title="Tác vụ nền">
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
      <QueryState query={data}>
        <Records
          serverPaged
          rows={Array.isArray(data.data?.rows) ? data.data.rows : []}
          onRun={onRun}
          onRaw={onRaw}
          actions={row => <button className="text-button" onClick={() => setCommand(String(row.id))}>Theo dõi / xử lý</button>}
        />
        <Pagination page={page} size={size} total={data.data?.total ?? 0} onPage={setPage} onSize={changeSize} busy={data.isFetching}/>
      </QueryState>
    </Panel>
    {command && <CommandTracker key={command} id={command} onRun={onRun} onCommand={setCommand} onAiRun={onAiRun}/>}
  </div>;
}
