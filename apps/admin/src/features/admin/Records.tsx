import { systemMessage } from '../../../../shared/apiMessages';
import { ListTitle, PaginatedTable } from '../../shared/components/Pagination';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { statusLabels, statusTone } from './dataViews';
import { Badge, Drawer } from '../../shared/components/Ui';
import { dateTime, safeObject, safeText } from '../../shared/utils/format';

export type Row = Record<string, unknown>;
const preferred = ['symbol', 'version_code', 'item_code', 'item_name', 'index_code', 'price_timestamp', 'source_symbol', 'title', 'name', 'code', 'operation', 'provider', 'action', 'status', 'result_status', 'handling_status', 'rule_code', 'message', 'metric_code', 'period_end', 'trading_date', 'observation_date', 'close_price', 'value', 'statement_type', 'data_domain', 'source_code', 'created_at', 'checked_at'];
const auditColumns = ['event_type', 'http_method', 'request_path', 'http_status', 'reason', 'created_at'];
const labels: Record<string,string> = { event_type: 'Thao tác', http_method: 'Phương thức', request_path: 'Chức năng', http_status: 'Mã HTTP', reason: 'Lý do', created_at: 'Thời điểm',
  status: 'Trạng thái', result_status: 'Kết quả', handling_status: 'Xử lý', data_domain: 'Nhóm dữ liệu',
  version_code: 'Phiên bản', symbol: 'Mã', source_symbol: 'Mã nguồn', source_code: 'Nguồn',
  rule_code: 'Luật', message: 'Thông báo', checked_at: 'Kiểm tra lúc', period_end: 'Kỳ kết thúc',
  trading_date: 'Ngày giao dịch', price_timestamp: 'Thời điểm giá', close_price: 'Giá đóng cửa',
  metric_code: 'Chỉ số', statement_type: 'Loại báo cáo', value: 'Giá trị', unit: 'Đơn vị',
  item_code: 'Mã chỉ tiêu', item_name: 'Chỉ tiêu', id: 'ID', row_count: 'Số dòng',
  ingestion_run_id: 'ID lượt chạy', data_version_id: 'ID phiên bản', raw_payload_id: 'ID raw',
  is_current: 'Hiện hành', is_canonical: 'Bản chuẩn',
};
const statusColumns = ['status', 'result_status', 'handling_status', 'revision_status', 'validation_status', 'handlingStatus', 'resultStatus', 'validationStatus'];
const isStatus = (column: string) => statusColumns.includes(column);

function text(key: string, value: unknown) {
  if (value === null || value === undefined) return '—';
  if (isStatus(key) && typeof value === 'string') return statusLabels[value] ?? value;
  if (typeof value === 'object') return Array.isArray(value) ? `${value.length} mục` : 'Chi tiết';
  if ((key.endsWith('_at') || key === 'price_timestamp') && typeof value === 'string') return dateTime(value);
  if (key === 'message' || key === 'error_message' || key === 'notes') return safeText(systemMessage(value));
  return safeText(String(value));
}
function display(key: string, value: unknown) {
  const label = text(key, value);
  return isStatus(key) && typeof value === 'string' ? <Badge tone={statusTone(value)}>{label}</Badge> : label;
}
export function RecordDetail({ row }: { row: Row }) {
  return <dl className="record-detail">{Object.entries(row).map(([key, value]) => <div key={key}><dt>{labels[key] ?? key.replaceAll('_', ' ')}</dt><dd>{value && typeof value === 'object' ? <details><summary>Xem nội dung</summary><pre>{safeObject(value)}</pre></details> : <span className="break">{display(key, value)}</span>}</dd></div>)}</dl>;
}
export function Records({ rows, onRun, onRaw, actions, serverPaged }: { rows: Row[]; onRun?: (id: string) => void; onRaw?: (id: string) => void; actions?: (row: Row) => ReactNode; serverPaged?: boolean }) {
  const [selected, setSelected] = useState<Row | null>(null);
  rows = rows.map(row => {
    const request = row.request_query_params;
    if (request && typeof request === 'object' && !Array.isArray(request)) {
      const source = request as Row;
      return { ...row, ...(source.symbol ? { symbol: source.symbol } : {}), ...(source.operation ? { operation: source.operation } : {}), ...(source.provider ? { provider: source.provider } : {}) };
    }
    return row;
  });
  const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const ordered = keys.includes('event_type') ? auditColumns : keys.includes('model_id')
    ? ['ticker', 'model_id', 'role', 'status', 'readiness', 'target_period', 'data_as_of', 'error_code', 'started_at']
    : keys.includes('document_id') ? ['symbol', 'period_end', 'published_on', 'report_scope', 'revision_status', 'observed_at'] : preferred;
  const columns = [...ordered.filter(k => keys.includes(k)), ...keys.filter(k => !ordered.includes(k) && !k.endsWith('_json') && !k.endsWith('_id') && k !== 'id')].slice(0, 6);
  const Table = serverPaged ? 'table' : PaginatedTable;
  return <>{rows.length ? <div className="table-scroll"><Table><thead><tr>{columns.map(c => <th key={c}>{labels[c] ?? c.replaceAll('_', ' ')}</th>)}<th>Thao tác</th></tr></thead><tbody>{rows.map((row, n) => <tr key={String(row.id ?? n)}>{columns.map((c, index) => <td className="record-cell" key={c} title={text(c, row[c])}>{index === 0 && !isStatus(c) ? <ListTitle title={text(c, row[c])} onOpen={() => setSelected(row)}/> : display(c, row[c])}</td>)}<td>{actions?.(row)}<button className="text-button" onClick={() => setSelected(row)}>Chi tiết</button>{typeof row.ingestion_run_id === 'string' && onRun && <button className="text-button" onClick={() => onRun(row.ingestion_run_id as string)}>Lượt chạy</button>}{typeof row.raw_payload_id === 'string' && onRaw && <button className="text-button" onClick={() => onRaw(row.raw_payload_id as string)}>Nguồn gốc</button>}</td></tr>)}</tbody></Table></div> : <p className="state-empty">Không có bản ghi phù hợp.</p>}
    {selected && <Drawer title="Chi tiết bản ghi" subtitle={String(selected.id ?? '')} onClose={() => setSelected(null)}><RecordDetail row={selected}/></Drawer>}
  </>;
}
export function ApiResult({ value }: { value: unknown }) {
  if (value === undefined) return <p>Không có nội dung.</p>;
  if (Array.isArray(value) && value.every(v => v && typeof v === 'object' && !Array.isArray(v))) return <Records rows={value as Row[]}/>;
  if (value && typeof value === 'object' && !Array.isArray(value)) return <RecordDetail row={value as Row}/>;
  return <pre>{safeObject(value)}</pre>;
}
