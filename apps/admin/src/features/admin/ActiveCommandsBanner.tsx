import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight } from 'lucide-react';
import { API_BASE, getJson } from '../../shared/api/client';

export function ActiveCommandsBanner({ onSelectCommand, onOpenHistory }: {
  onSelectCommand: (id: string) => void; onOpenHistory: () => void;
}) {
  const { data } = useQuery({
    queryKey: ['active-admin-commands'],
    queryFn: () => getJson<{ content: { id: string; status: 'QUEUED' | 'RUNNING' }[]; totalElements: number }>(
      API_BASE, '/api/admin/console/commands?status=QUEUED,RUNNING&size=20',
    ),
  });

  const active = Array.isArray(data?.content) ? data : undefined;
  if (!active?.totalElements) return null;
  const command = active.totalElements === 1 ? active.content[0] : undefined;
  const title = command
    ? (command.status === 'QUEUED' ? '1 tác vụ đang chờ' : '1 tác vụ đang chạy')
    : active.totalElements.toLocaleString('vi-VN') + ' tác vụ chờ hoặc đang chạy';

  return <div className="active-commands-banner">
    <span><Activity size={15} aria-hidden="true"/>{title}</span>
    <button className="text-button" onClick={() => command ? onSelectCommand(command.id) : onOpenHistory()}>
      {command ? 'Theo dõi tác vụ' : 'Xem tác vụ nền'} <ArrowRight size={13} aria-hidden="true"/>
    </button>
  </div>;
}
