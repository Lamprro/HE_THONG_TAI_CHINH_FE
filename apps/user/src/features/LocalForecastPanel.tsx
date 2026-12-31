import { useInfiniteQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { directionScore } from '../../../shared/directionScore';
import { apiPage } from '../shared/api';
import { date } from '../shared/format';
import { Note, QueryState } from '../shared/ui';

type Metric = { task: string; period: string; direction?: 'UP' | 'NOT_UP'; score?: string;
  fraction?: string; p10?: string; p50?: string; p90?: string };
type Forecast = { packageVersion?: string; cutoff: string; issuedAt: string; metrics: Metric[] };

const labels: Record<string, string> = {
  direction_h1: 'Xu hướng sau 1 quý', direction_h2: 'Xu hướng sau 2 quý',
  direction_h3: 'Xu hướng sau 3 quý', direction_h4: 'Xu hướng sau 4 quý',
  ensemble_h1: 'Xu hướng tổng hợp', return_h1: 'Tỷ suất sinh lời', volatility_h1: 'Biến động quy năm',
  drawdown_h1: 'Mức sụt giảm tối đa', quantile_h1: 'Phân vị lợi suất',
};
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 });
const timestamp = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
// A missing fraction stays visibly missing: never NaN or 0.
const shown = (raw: string | null | undefined, format: Intl.NumberFormat) =>
  raw === null || raw === undefined || raw === '' || !Number.isFinite(Number(raw)) ? '—' : format.format(Number(raw));
function value(metric: Metric) {
  if (metric.direction) return directionScore(metric.direction, metric.score);
  if (metric.task === 'quantile_h1') return [metric.p10, metric.p50, metric.p90].map((v, i) =>
    ['P10', 'P50', 'P90'][i] + ' ' + shown(v, percent)).join(' · ');
  return shown(metric.fraction, percent);
}

const rowKey = (row: Forecast) => [row.packageVersion, row.cutoff, row.issuedAt].join('/');

export function LocalForecastPanel({ symbol, exchange }: { symbol: string; exchange: string }) {
  const end = useRef<HTMLDivElement>(null);
  const query = useInfiniteQuery({
    queryKey: ['local-forecasts', symbol, exchange],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) => apiPage<Forecast>('localForecasts', [symbol],
      { exchange, page: pageParam, size: 10 }, signal),
    getNextPageParam: last => last.hasNext ? last.page + 1 : undefined,
  });
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = query;
  useEffect(() => {
    const target = end.current;
    if (!target || !hasNextPage || isFetching || isFetchNextPageError) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void fetchNextPage({ cancelRefetch: false });
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);

  // New publications may shift page boundaries between two reads.
  const seen = new Set<string>();
  const rows = query.data?.pages.flatMap(p => p.items).filter(row => {
    const key = rowKey(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }) ?? [];
  return <section className="panel" aria-labelledby="local-forecast-title">
    <div className="panel-heading"><h2 id="local-forecast-title"><Activity size={16} aria-hidden="true" /> Local AI</h2></div>
    <QueryState loading={query.isPending} error={query.data ? null : query.error} retry={query.refetch}>
      {rows.length ? <ul className="scenario-list">{rows.map(row =>
        <li key={rowKey(row)}><details className="local-ai-result"><summary>
          <strong>Dữ liệu đến {date(row.cutoff)}</strong> <span className="fact-kind-tag">Nghiên cứu</span>
          <span className="muted">Lập lúc {timestamp.format(new Date(row.issuedAt))} · {row.metrics.length} chỉ tiêu · Phiên bản gói {row.packageVersion || 'chưa rõ'}</span>
          {row.metrics.filter(m => m.task === 'return_h1').map(m =>
            <span key={m.task}>Lợi suất {m.period} · <strong>{value(m)}</strong></span>)}
        </summary><div className="table-scroll"><table><thead><tr><th>Chỉ tiêu</th><th>Kỳ dự báo</th><th>Kết quả</th></tr></thead>
          <tbody>{row.metrics.map(m => <tr key={m.task}><td>{labels[m.task] || m.task}</td>
            <td>{m.period.replace(/^(\d{4})Q(\d)$/, 'Q$2/$1')}</td><td>{value(m)}</td></tr>)}</tbody></table></div>
        </details></li>)}</ul> : <p className="local-ai-status">Chưa có dự báo Local AI cho {symbol}.</p>}
    </QueryState>
    {hasNextPage && <div ref={end} className="local-ai-list-end" aria-hidden="true" />}
    {query.isFetchingNextPage && <p className="local-ai-status" role="status">Đang tải thêm dự báo…</p>}
    {isFetchNextPageError && <p className="local-ai-status" role="alert">Chưa tải được các dự báo cũ hơn.{' '}
      <button type="button" onClick={() => void fetchNextPage({ cancelRefetch: false })}>Thử lại</button></p>}
    <Note>Kết quả nghiên cứu, chưa được phê duyệt để giao dịch và không cam kết lợi nhuận. Điểm là đầu ra thô của mô hình, chưa hiệu chỉnh nên không phải xác suất.</Note>
  </section>;
}
