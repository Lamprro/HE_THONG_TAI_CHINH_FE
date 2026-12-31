import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GitCompareArrows, X } from 'lucide-react';
import { apiData, type MarketRow, type Security } from '../shared/api';
import { MAX_SYMBOLS, parseSymbols, rankable, type ComparedValue } from '../shared/compare';
import { date, fixed, signed, text, tradingToday, trimmed } from '../shared/format';
import { liveEnabled, useLiveQuotes, type LiveQuote } from '../shared/live';
import { listingQuote } from '../shared/live-parse';
import { Note, QueryState, securityLink } from '../shared/ui';
import { listingKey, useStoredPrices } from './Market';
import { useMetricCatalog } from './Screener';
import { keyMetricCodes } from './SecurityOverview';

type CompareMetric = ComparedValue & { metricCode: string; valueText: string | null };
type CompareData = { asOf: string; origin: string; definitions: { code: string; name: string; unit: string; category?: string }[]; unknownCodes: string[]; securities: (Security & { metrics: CompareMetric[] })[] };

const lowerBetter = ['PRICE_TO_EARNINGS', 'PRICE_TO_BOOK', 'PE', 'PB', 'DEBT_TO_EQUITY', 'LIABILITIES_TO_ASSETS', 'LIABILITIES_TO_EQUITY'];

/** The comparison API rejects the whole list with one 404/409: find out which symbols caused it. */
async function rejectedSymbols(symbols: string[], signal: AbortSignal): Promise<string | null> {
  const states = await Promise.all(symbols.map(symbol => apiData<Security>('security', [symbol], {}, signal)
    .then(() => 200, (error: { status?: number }) => error.status ?? 0)));
  const unknown = symbols.filter((_, i) => states[i] === 404);
  const ambiguous = symbols.filter((_, i) => states[i] === 409);
  return [unknown.length ? 'Không có trong hệ thống: ' + unknown.join(', ') + '. Hãy bỏ mã này.' : '',
    ambiguous.length ? 'Có trên nhiều sàn nên chưa so sánh được: ' + ambiguous.join(', ') + '.' : ''].filter(Boolean).join(' ') || null;
}

function inputProblems(parsed: ReturnType<typeof parseSymbols>): string {
  return [parsed.invalid.length ? 'Mã không hợp lệ: ' + parsed.invalid.join(', ') + '.' : '',
    parsed.duplicate.length ? 'Mã đã chọn: ' + [...new Set(parsed.duplicate)].join(', ') + '.' : '',
    parsed.excess.length ? `Tối đa ${MAX_SYMBOLS} mã, chưa thêm: ` + parsed.excess.join(', ') + '.' : ''].filter(Boolean).join(' ');
}

function PriceCell({ quote, stored }: { quote?: LiveQuote; stored?: MarketRow }) {
  if (quote?.price == null && stored?.close != null) return <td className="number">{trimmed(stored.close)}<small>{stored.currency || 'chưa rõ tiền tệ'} · {date(stored.tradingDate)}</small></td>;
  const tone = quote?.change == null ? '' : quote.change > 0 ? 'positive' : quote.change < 0 ? 'negative' : 'reference';
  return <td className={'number ' + tone}>{fixed(quote?.price)}<small>{signed(quote?.changePercent, 2, '%')}</small></td>;
}

export function ComparePage({ initial = '' }: { initial?: string }) {
  const [start] = useState(() => parseSymbols(initial || 'FPT,ACB,VNM'));
  const [symbols, setSymbols] = useState(start.symbols);
  const [problem, setProblem] = useState(inputProblems(start));
  const [asOf, setAsOf] = useState('');
  const [input, setInput] = useState('');
  const [origin, setOrigin] = useState('AUTO');
  const [codes, setCodes] = useState<string[]>(keyMetricCodes.slice(0, 12));
  const catalog = useMetricCatalog();
  const query = useQuery({
    queryKey: ['compare', symbols, codes, origin, asOf], enabled: symbols.length > 1 && codes.length > 0, staleTime: 900_000,
    queryFn: async ({ signal }) => {
      const load = (o: string) => apiData<CompareData>('compare', [], { symbols: symbols.join(','), codes: codes.join(','), origin: o, asOf: asOf || undefined }, signal).catch(async error => {
        const reason = [404, 409].includes(error?.status) ? await rejectedSymbols(symbols, signal) : null;
        throw reason ? new Error(reason) : error;
      });
      if (origin !== 'AUTO') return load(origin);
      // AUTO: provider value first, Java-derived value when the provider has none.
      const [provider, derived] = await Promise.all([load('PROVIDER'), load('DERIVED')]);
      const securities = provider.data.securities.map(sec => {
        const other = derived.data.securities.find(d => d.id === sec.id);
        return { ...sec, metrics: codes.map(code => { const p = sec.metrics.find(m => m.metricCode === code); const d = other?.metrics.find(m => m.metricCode === code); return p?.metricState === 'AVAILABLE' ? p : d?.metricState === 'AVAILABLE' ? d : p || d; }).filter((m): m is CompareMetric => Boolean(m)) };
      });
      const definitions = [...provider.data.definitions, ...derived.data.definitions.filter(d => !provider.data.definitions.some(p => p.code === d.code))];
      return { ...provider, data: { ...provider.data, origin: 'AUTO', definitions, unknownCodes: provider.data.unknownCodes.filter(c => derived.data.unknownCodes.includes(c)), securities } };
    },
  });
  const quotes = useLiveQuotes(symbols);
  const stored = useStoredPrices(symbols.length > 1 && (!liveEnabled || quotes.isError));
  const data = query.data?.data;
  const update = (next: string[]) => { setSymbols(next); setProblem(''); window.history.replaceState(null, '', '#/compare?symbols=' + next.join(',')); };
  const add = () => {
    if (!input.trim()) { setProblem('Nhập mã cần thêm.'); return; }
    const parsed = parseSymbols(input, symbols);
    update(parsed.symbols); setProblem(inputProblems(parsed)); setInput('');
  };
  const best = (code: string) => {
    const { values, mixed } = rankable((data?.securities || []).map(s => s.metrics.find(m => m.metricCode === code)));
    const top = values.length < 2 ? null : lowerBetter.includes(code) ? Math.min(...values) : Math.max(...values);
    return { top, mixed };
  };
  return <>
    <div className="page-heading"><div><p className="eyebrow">PHÂN TÍCH TƯƠNG QUAN</p><h1>So sánh doanh nghiệp</h1><p>Đặt từ 2 đến {MAX_SYMBOLS} mã cạnh nhau theo các chỉ số đã lưu.</p></div></div>
    <section className="panel"><div className="compare-controls">
      <div className="symbol-chips">{symbols.map(s => <span key={s} className="chip on">{s}<button className="icon-button" aria-label={'Bỏ ' + s} onClick={() => update(symbols.filter(x => x !== s))}><X size={12} /></button></span>)}</div>
      <form onSubmit={event => { event.preventDefault(); add(); }} className="toolbar"><input aria-label="Thêm mã so sánh" value={input} onChange={e => setInput(e.target.value)} placeholder="Thêm mã, vd HPG, MBB" /><button type="submit" disabled={symbols.length >= MAX_SYMBOLS}><GitCompareArrows size={14} />Thêm</button>
        <select aria-label="Nguồn chỉ số" value={origin} onChange={e => setOrigin(e.target.value)}><option value="AUTO">Tự động (ưu tiên nhà cung cấp)</option><option value="PROVIDER">Nhà cung cấp</option><option value="DERIVED">Java tính</option></select>
        <label>Tính đến ngày <input type="date" aria-label="Tính đến ngày" max={tradingToday()} value={asOf} onChange={e => setAsOf(e.target.value)} /></label></form>
    </div>
      {problem && <p className="inline-alert" role="alert">{problem}</p>}
      <details className="item-picker"><summary>Chọn chỉ số ({codes.length}/20)</summary><div className="chips">{catalog.data?.items.map(m => <button key={m.code} className={'chip ' + (codes.includes(m.code) ? 'on' : '')} onClick={() => setCodes(c => c.includes(m.code) ? c.filter(x => x !== m.code) : [...c, m.code].slice(0, 20))}>{m.name}</button>)}</div></details>
    </section>
    <section className="panel"><div className="panel-heading"><div><h2>Bảng so sánh</h2><span className="muted">Tính đến {date(data?.asOf)} · {origin === 'AUTO' ? 'nhà cung cấp, bổ sung chỉ số Java tính' : origin === 'PROVIDER' ? 'chỉ số nhà cung cấp' : 'chỉ số Java tính'} · chỉ tô viền xanh khi mọi giá trị cùng ngày, đơn vị, phương pháp và nguồn</span></div></div>
      {data?.unknownCodes.length ? <p className="inline-alert">Không có định nghĩa cho: {data.unknownCodes.join(', ')}</p> : null}
      <QueryState loading={query.isPending} error={query.error} empty={!data?.securities.length} disabledMessage={symbols.length < 2 ? 'Cần ít nhất 2 mã khác nhau để so sánh. Hãy thêm mã vào ô trên.' : codes.length === 0 ? 'Chưa chọn chỉ số nào. Hãy mở phần "Chọn chỉ số" và chọn ít nhất 1 chỉ tiêu.' : undefined} retry={query.refetch}><div className="table-scroll"><table className="compare"><thead><tr><th>Chỉ số</th>{data?.securities.map(s => <th key={s.id} className="number"><a className="ticker" href={securityLink(s.symbol, s.exchange)}>{s.symbol}</a><small>{s.exchange} · {text(s.industryName)}</small></th>)}</tr></thead>
        <tbody>
          <tr className="live-row"><td>{liveEnabled && !quotes.isError ? 'Giá trực tiếp (nghìn VND)' : 'Giá đã lưu'}</td>{data?.securities.map(s => <PriceCell key={s.id} quote={listingQuote(quotes.data, s)} stored={stored.get(listingKey(s))} />)}</tr>
          {data?.definitions.map(def => { const { top, mixed } = best(def.code); return <tr key={def.code}><td>{def.name}<small>{def.unit}</small>{mixed.length > 0 && <small>Khác {mixed.join(', ')}: không xếp hạng</small>}</td>{data.securities.map(s => { const m = s.metrics.find(x => x.metricCode === def.code); const ok = m?.metricState === 'AVAILABLE'; const v = ok && m?.value !== null ? Number(m!.value) : null; return <td key={s.id} className={'number ' + (top !== null && v === top ? 'best' : '')} title={m ? `${m.metricState} · ${m.asOfDate || ''} · ${m.derived ? 'Java' : m.sourceCode || ''}` : ''}>{ok ? (m!.value === null ? text(m!.valueText) : trimmed(Number(m!.value).toFixed(2))) : <span className="muted">NA</span>}<small>{ok ? `${date(m!.asOfDate)} · ${m!.derived ? 'Java tính' : text(m!.sourceCode)}` : m?.metricState === 'AMBIGUOUS' ? 'Nhiều giá trị cùng ngày' : 'Chưa có dữ liệu'}</small></td>; })}</tr>; })}
        </tbody></table></div></QueryState>
      <Note>Mỗi ô là giá trị canonical mới nhất của mã đó tính đến ngày đã chọn, kèm ngày và nguồn. NA là chưa có giá trị, không phải 0. Viền xanh chỉ là so sánh số học trong nhóm (P/E, P/B, nợ: thấp hơn; còn lại: cao hơn), không phải khuyến nghị.</Note>
    </section>
  </>;
}
