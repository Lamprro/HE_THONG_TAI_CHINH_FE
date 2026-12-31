import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bot } from 'lucide-react';
import { apiData, apiPage, type Row } from '../shared/api';
import { compactVolume, date, decimal, direction, text, tradingToday } from '../shared/format';
import { FinancialScenarioCard } from './FinancialScenarioCard';
import { LocalForecastPanel } from './LocalForecastPanel';
import { Note, Pagination, QueryState } from '../shared/ui';

type Foreign = { id: string; tradingDate: string; buyVolume: string | null; sellVolume: string | null; volumeUnit: string; buyValue?: string | null; sellValue?: string | null; sourceCode: string };

const whole = (value: unknown) => decimal(value === null || value === undefined ? null : String(Math.round(Number(value))));

export function ForeignPanel({ symbol, exchange }: { symbol: string; exchange: string }) {
  const [days, setDays] = useState(90);
  const to = tradingToday();
  const fromDate = new Date(to + 'T00:00:00Z'); fromDate.setUTCDate(fromDate.getUTCDate() - days);
  const from = fromDate.toISOString().slice(0, 10);
  const query = useQuery({ queryKey: ['foreign', symbol, exchange, from, to], staleTime: 1_800_000,
    // The net total must cover the whole chosen range, so read every page (at most 365 days) before summing.
    queryFn: async ({ signal }) => {
      const found = new Map<string, Foreign>();
      for (let page = 0; ; page++) {
        const result = await apiPage<Foreign>('foreignTrades', [symbol], { exchange, from, to, page, size: 100 }, signal);
        result.items.forEach(item => found.set(item.id, item));
        if (!result.hasNext || !result.items.length) return [...found.values()].sort((a, b) => a.tradingDate.localeCompare(b.tradingDate));
      }
    } });
  const rows = query.data || [];
  const nets = rows.map(r => (r.buyVolume === null || r.sellVolume === null) ? null : Number(r.buyVolume) - Number(r.sellVolume));
  const max = Math.max(1, ...nets.map(n => Math.abs(n ?? 0)));
  const known = nets.filter((n): n is number => n !== null);
  const total = known.length ? known.reduce((sum, n) => sum + n, 0) : null;
  const missing = rows.length - known.length;
  return <section className="panel"><div className="panel-heading"><div><h2>Giao dịch khối ngoại</h2><span className="muted">Khối lượng mua/bán đã lưu (CP) · ròng {known.length} phiên đủ hai chiều: <b className={direction(total)}>{compactVolume(total)}{total !== null && ' CP'}</b>{missing > 0 && ` · ${missing} phiên thiếu mua hoặc bán, không cộng`}</span></div><div className="segments">{[[30, '1T'], [90, '3T'], [180, '6T'], [365, '1N']].map(([v, l]) => <button key={v} className={days === v ? 'selected' : ''} onClick={() => setDays(Number(v))}>{l}</button>)}</div></div>
    <QueryState loading={query.isPending} error={query.error} empty={!rows.length} retry={query.refetch}>
      <div className="net-bars" role="img" aria-label="Khối lượng ròng khối ngoại theo phiên">{nets.map((n, i) => <span key={rows[i].id} title={`${date(rows[i].tradingDate)}: ${n === null ? 'thiếu dữ liệu' : compactVolume(n) + ' CP'}`} className={(n ?? 0) >= 0 ? 'up' : 'down'} style={{ height: `${Math.abs(n ?? 0) / max * 50}%` }} />)}</div>
      <details><summary>Bảng chi tiết {rows.length} phiên</summary><div className="table-scroll price-history"><table><thead><tr><th>Phiên</th><th className="number">KL mua (CP)</th><th className="number">KL bán (CP)</th><th className="number">KL ròng (CP)</th><th className="number">GT mua (VND)</th><th className="number">GT bán (VND)</th><th className="number">GT ròng (VND)</th><th>Nguồn</th></tr></thead><tbody>{[...rows].reverse().map((r, i) => { const n = nets[rows.length - 1 - i]; const value = r.buyValue == null || r.sellValue == null ? null : Number(r.buyValue) - Number(r.sellValue); return <tr key={r.id}><td>{date(r.tradingDate)}</td><td className="number">{whole(r.buyVolume)}</td><td className="number">{whole(r.sellVolume)}</td><td className={'number ' + direction(n)}>{whole(n)}</td><td className="number">{whole(r.buyValue)}</td><td className="number">{whole(r.sellValue)}</td><td className={'number ' + direction(value)}>{whole(value)}</td><td>{r.sourceCode}</td></tr>; })}</tbody></table></div></details>
    </QueryState>
    <Note>Dữ liệu canonical đã lưu; thiếu khối lượng hoặc giá trị giữ trống, không thay bằng 0. Giá trị VND do nguồn CafeF công bố. Khối ngoại trong phiên hiện tại xem ở Sổ lệnh (nguồn trực tiếp).</Note>
  </section>;
}

export function AiPanel({ symbol, exchange }: { symbol: string; exchange: string }) {
  const forecasts = useQuery({ queryKey: ['forecasts', symbol, exchange], staleTime: 900_000, queryFn: ({ signal }) => apiData<Row[]>('forecasts', [symbol], { exchange, limit: 5 }, signal) });
  const rows = [...(forecasts.data?.data ?? [])].sort((a, b) =>
    text(b.asOfDate, '').localeCompare(text(a.asOfDate, '')),
  );
  return <><section className="panel" aria-labelledby="financial-scenarios-title">
    <div className="panel-heading">
      <h2 id="financial-scenarios-title"><Bot size={16} aria-hidden="true" /> Kịch bản tài chính AI (LLM)</h2>
    </div>
    <QueryState loading={forecasts.isPending} error={forecasts.error} retry={forecasts.refetch}>
      {rows.length ? <ul className="scenario-list" role="list">
        {rows.map(row => <li key={[row.asOfDate, row.forecastPeriodEnd, row.targetScope].join(':')}>
          <FinancialScenarioCard row={row} />
        </li>)}
      </ul> : <div className="state"><strong>Chưa có kịch bản đủ điều kiện công bố</strong></div>}
    </QueryState>
    <Note>Các kịch bản mang tính tham khảo. Giá trong kịch bản chưa được hiệu chỉnh thành giá mục tiêu.</Note>
  </section><LocalForecastPanel key={exchange + '/' + symbol} symbol={symbol} exchange={exchange} /></>;
}

type Reference = { id: string; observedAt: string; sourceEffectiveAt: string | null; industryName: string | null; outstandingShares: string | null; currentVenueListingDate: string | null; delistedDate: string | null; listingStatus: string | null; sourceCode: string };

const none = 'Chưa có';

export function ReferencePanel({ symbol, exchange }: { symbol: string; exchange: string }) {
  const [page, setPage] = useState(0);
  const query = useQuery({ queryKey: ['reference', symbol, exchange, page], staleTime: 3_600_000, queryFn: ({ signal }) => apiPage<Reference>('referenceObservations', [symbol], { exchange, page, size: 10 }, signal) });
  return <section className="panel"><div className="panel-heading"><div><h2>Lịch sử niêm yết</h2><span className="muted">Các lần quan sát dữ liệu tham chiếu từ nguồn, mới nhất trước</span></div></div>
    <QueryState loading={query.isPending} error={query.error} empty={!query.data?.items.length} retry={query.refetch}><div className="table-scroll"><table><thead><tr><th>Quan sát</th><th>Trạng thái</th><th>Ngày niêm yết sàn hiện tại</th><th>Hủy niêm yết</th><th className="number">CP lưu hành</th><th>Ngành</th><th>Nguồn</th></tr></thead><tbody>{query.data?.items.map(r => <tr key={r.id}><td>{date(r.observedAt)}</td><td>{text(r.listingStatus, none)}</td><td>{r.currentVenueListingDate ? date(r.currentVenueListingDate) : none}</td><td>{r.delistedDate ? date(r.delistedDate) : none}</td><td className="number">{r.outstandingShares === null ? none : decimal(r.outstandingShares)}</td><td>{text(r.industryName, none)}</td><td>{r.sourceCode}</td></tr>)}</tbody></table></div></QueryState>
    {query.data && (page > 0 || query.data.hasNext) && <Pagination page={page} total={query.data.total} hasNext={query.data.hasNext} onChange={setPage} />}
  </section>;
}
