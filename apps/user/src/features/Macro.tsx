import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiPage } from '../shared/api';
import { Sparkline } from '../shared/charts';
import { date, text, tradingToday, trimmed } from '../shared/format';
import { liveEnabled } from '../shared/live';
import { macroDelta, withMissingPeriods } from '../shared/macro-format';
import { fetchDailyUsdVnd } from '../shared/macro-live';
import { Note, QueryState } from '../shared/ui';
import { MacroInteractiveChart } from './MacroChart';

export type Series = { trend?: Pick<Observation, 'date' | 'value'>[]; id: string; code: string; name: string; frequency: string; unit: string; countryCode?: string; sourceCode?: string; description?: string | null };
export type Observation = { id: string; date: string; value: string | null; valueText: string | null; unit: string; sourceCode: string; storedAt: string };

const frequencyNames: Record<string, string> = { YEARLY: 'Năm', QUARTERLY: 'Quý', MONTHLY: 'Tháng', DAILY: 'Ngày' };
const viNames: Record<string, string> = {
  VN_CPI_INDEX_2010: 'Chỉ số giá tiêu dùng (2010 = 100)', VN_CPI_INFLATION_YOY: 'Lạm phát CPI (%/năm)', VN_DEPOSIT_RATE_YEAR: 'Lãi suất tiền gửi (%)',
  VN_EXPORTS_GOODS_SERVICES_USD: 'Xuất khẩu hàng hóa & dịch vụ (USD)', VN_GDP_CURRENT_USD: 'GDP danh nghĩa (USD)', VN_GDP_REAL_GROWTH_YOY: 'Tăng trưởng GDP thực (%)',
  VN_IMPORTS_GOODS_SERVICES_USD: 'Nhập khẩu hàng hóa & dịch vụ (USD)', VN_LENDING_RATE_YEAR: 'Lãi suất cho vay (%)', VN_OFFICIAL_USD_VND_YEAR_AVG: 'Tỷ giá chính thức USD/VND (TB năm)',
  VN_UNEMPLOYMENT_ILO_ESTIMATE: 'Tỷ lệ thất nghiệp (ILO, %)', VN_USD_VND_MONTH_AVG: 'Tỷ giá USD/VND (TB tháng)', VN_USD_VND_QUARTER_AVG: 'Tỷ giá USD/VND (TB quý)',
};

function useObservations(id: string, years: number, enabled: boolean) {
  const to = tradingToday();
  const from = useMemo(() => {
    if (years >= 50) return '1980-01-01';
    const fromDate = new Date(to + 'T00:00:00Z');
    fromDate.setUTCFullYear(fromDate.getUTCFullYear() - years);
    return fromDate.toISOString().slice(0, 10);
  }, [to, years]);
  return useQuery({
    queryKey: ['macro-obs', id, years, to], enabled,
    staleTime: 3_600_000,
    // Rows are oldest first: stopping at one page would silently drop the newest periods.
    queryFn: async ({ signal }) => {
      const items: Observation[] = [];
      for (let page = 0; ; page++) {
        const result = await apiPage<Observation>('macroObservations', [id], { from, to, page, size: 500 }, signal);
        items.push(...result.items);
        if (!result.hasNext || !result.items.length) return items;
      }
    }
  });
}

function short(value: string | null, unit: string): string {
  if (value === null) return '—';
  const n = Number(value);
  if (unit === 'USD' && Math.abs(n) >= 1e9) return (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tỷ USD';
  return n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}

function MacroCard({ series, selected, onSelect }: { series: Series; selected: boolean; onSelect: () => void }) {
  const values = (series.trend ?? []).filter(o => o.value !== null);
  const last = values.at(-1); const prev = withMissingPeriods(values as Observation[], series.frequency).at(-2);
  const delta = last && prev && prev.value !== null ? Number(last.value) - Number(prev.value) : null;
  const displayName = viNames[series.code] || series.name;
  return <button
    className={'macro-card ' + (selected ? 'selected' : '')}
    onClick={onSelect}
    aria-pressed={selected}
    title={`${displayName} · Giá trị gần nhất: ${short(last?.value ?? null, series.unit)} (${date(last?.date)})`}
  >
    <span className="macro-name">{displayName}</span>
    <strong>{short(last?.value ?? null, series.unit)}</strong>
    {!last ? <small className="muted">Chưa có số liệu</small> : (
      <small className={delta === null ? '' : delta > 0 ? 'positive' : delta < 0 ? 'negative' : ''}>
        {delta === null ? '—' : macroDelta(delta, series.unit)} · {date(last?.date)}
      </small>
    )}
    <Sparkline values={values.map(o => Number(o.value))} width={200} height={34} label={series.name} />
    <small>{frequencyNames[series.frequency] || series.frequency} · {series.unit}</small>
  </button>;
}

const USD_VND_CODES = new Set([
  'VN_USD_VND_QUARTER_AVG',
  'VN_USD_VND_MONTH_AVG',
  'VN_OFFICIAL_USD_VND_YEAR_AVG',
]);

const DAILY_RANGES = [
  { key: '5D', days: 5, label: '5 ngày' },
  { key: '10D', days: 10, label: '10 ngày' },
  { key: '20D', days: 20, label: '20 ngày' },
] as const;

type DailyRangeKey = (typeof DAILY_RANGES)[number]['key'];

function MacroDetail({ series }: { series: Series }) {
  const isUsdVndSeries = USD_VND_CODES.has(series.code);
  const [sourceMode, setSourceMode] = useState<'stored' | 'daily'>('stored');
  const [years, setYears] = useState(10);
  const [dailyKey, setDailyKey] = useState<DailyRangeKey>('10D');

  const dailyConfig = DAILY_RANGES.find(item => item.key === dailyKey) || DAILY_RANGES[1];
  const useDaily = isUsdVndSeries && sourceMode === 'daily';

  const panel = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!panel.current || !window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, []);

  const obs = useObservations(series.id, years, visible && !useDaily);
  const dailyObs = useQuery({
    queryKey: ['macro-daily-usdvnd', dailyConfig.days],
    enabled: visible && useDaily,
    staleTime: 300_000,
    queryFn: ({ signal }) => fetchDailyUsdVnd(dailyConfig.days, signal),
  });

  const activeQuery = useDaily ? dailyObs : obs;
  const rawItems = activeQuery.data || [];
  const values = rawItems.filter(o => o.value !== null && Number.isFinite(Number(o.value)));
  const chartSeries = useDaily ? { ...series, frequency: 'DAILY' } : series;
  const storedModeLabel = 'Theo ' + (frequencyNames[series.frequency] || series.frequency).toLowerCase();

  return <section ref={panel} className="panel">
    <div className="panel-heading">
      <div>
        <h2>{viNames[series.code] || series.name}</h2>
        <span className="muted">
          {series.name} · {series.code} · {frequencyNames[chartSeries.frequency] || chartSeries.frequency} · đơn vị {series.unit}
        </span>
      </div>
      <div className="macro-filter-controls">
        {isUsdVndSeries && liveEnabled && (
          <div className="segments" role="group" aria-label="Chế độ xem dữ liệu">
            <button
              type="button"
              className={sourceMode === 'stored' ? 'selected' : ''}
              onClick={() => setSourceMode('stored')}
            >
              {storedModeLabel}
            </button>
            <button
              type="button"
              className={sourceMode === 'daily' ? 'selected' : ''}
              onClick={() => setSourceMode('daily')}
            >
              Theo ngày (Trực tiếp)
            </button>
          </div>
        )}
        {useDaily ? (
          <div className="segments" role="group" aria-label="Khoảng ngày gần nhất">
            {DAILY_RANGES.map(item => (
              <button
                key={item.key}
                type="button"
                className={dailyKey === item.key ? 'selected' : ''}
                onClick={() => setDailyKey(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="segments" role="group" aria-label="Khoảng thời gian lịch sử">
            {[5, 10, 20, 50].map(y => (
              <button key={y} type="button" className={years === y ? 'selected' : ''} onClick={() => setYears(y)}>
                {y === 50 ? 'Tất cả' : `${y}N`}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
    <QueryState loading={activeQuery.isPending} error={activeQuery.error} empty={!values.length} retry={activeQuery.refetch}>
      <MacroInteractiveChart key={`${series.id}-${useDaily ? dailyKey : years}`} observations={values} series={chartSeries} />
      <details>
        <summary>Bảng {rawItems.length} quan sát chi tiết</summary>
        <div className="table-scroll price-history">
          <table>
            <thead>
              <tr>
                <th>Kỳ</th>
                <th className="number">Giá trị</th>
                <th>Đơn vị</th>
                <th>Nguồn</th>
                <th>Lưu lúc</th>
              </tr>
            </thead>
            <tbody>
              {[...rawItems].reverse().map(o => (
                <tr key={o.id}>
                  <td>{date(o.date)}</td>
                  <td className="number">{o.value === null ? text(o.valueText) : trimmed(o.value)}</td>
                  <td>{o.unit}</td>
                  <td>{o.sourceCode}</td>
                  <td>{date(o.storedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </QueryState>
    <Note>
      {useDaily
        ? `Chế độ Theo ngày (${dailyConfig.label} gần nhất): trình duyệt lấy trực tiếp từ nguồn tỷ giá công khai (jsDelivr Currency API & ExchangeRate-API).`
        : `Ngày là ngày kỳ kinh tế, không phải ngày phát hành số liệu. ${rawItems.length > values.length ? `${rawItems.length - values.length} kỳ thiếu số liệu, để trống và không nội suy.` : ''}`}
    </Note>
  </section>;
}

export function MacroPage() {
  const series = useQuery({ queryKey: ['macro-series'], staleTime: 3_600_000, queryFn: ({ signal }) => apiPage<Series>('macroSeries', [], { size: 100 }, signal) });
  const [selected, setSelected] = useState('');
  const current = series.data?.items.find(s => s.id === selected) || series.data?.items.find(s => s.code === 'VN_GDP_REAL_GROWTH_YOY') || series.data?.items[0];
  return <>
    <div className="page-heading"><div><p className="eyebrow">BỐI CẢNH KINH TẾ</p><h1>Kinh tế vĩ mô</h1><p>Các chuỗi vĩ mô Việt Nam đã lưu trong hệ thống: tăng trưởng, lạm phát, lãi suất, tỷ giá, thương mại.</p></div></div>
    <QueryState loading={series.isPending} error={series.error} empty={!series.data?.items.length} retry={series.refetch}>
      <div className="macro-grid">{series.data?.items.map(s => <MacroCard key={s.id} series={s} selected={current?.id === s.id} onSelect={() => setSelected(s.id)} />)}</div>
      {current && <MacroDetail key={current.id} series={current} />}
    </QueryState>
  </>;
}
