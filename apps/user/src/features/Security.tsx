import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { apiData, apiPage, type Price, type Row, type Security } from '../shared/api';
import { compactVolume, date, decimal, fixed, int, safeUrl, signed, text, tradingToday, trimmed } from '../shared/format';
import { canonicalVndCandles, currentQuote, priceTone, storedQuoteNeeded } from '../shared/live-parse';
import { chartRanges, liveEnabled, liveSources, useLiveQuotes, type ChartRange, type LiveQuote } from '../shared/live';
import { getStoredQuote } from '../shared/quotes';
import { Follow, Note, Pagination, QueryState, securityLink, useTitle } from '../shared/ui';
import { CandleChart } from './CandleChart';
import { NewsPage } from './News';
import { PriceChart } from './PriceChart';
import { availabilityChip, availabilityName, OverviewPanel, type DataStatus } from './SecurityOverview';
import { FinancialMatrixPanel, LineageDialog, MetricsPanel } from './SecurityFinance';
import { AiPanel, ForeignPanel, ReferencePanel } from './SecurityExtra';


export const securityTabs = [
  ['overview', 'Tổng quan'], ['chart', 'Biểu đồ'], ['financials', 'Tài chính'], ['metrics', 'Chỉ số'], ['foreign', 'Khối ngoại'], ['news', 'Tin tức'], ['ai', 'AI & Dự báo'], ['profile', 'Hồ sơ'],
] as const;
export type SecurityTab = (typeof securityTabs)[number][0];

export function SecurityPage({ symbol, exchange, initialTab }: { symbol: string; exchange: string; initialTab?: string }) {
  const tabs = securityTabs;
  const [tab, setTabState] = useState<SecurityTab>(tabs.some(([value]) => value === initialTab) ? initialTab as SecurityTab : tabs[0][0]);
  // Keep the open tab in the URL (replaceState: no history spam, no scroll jump) so refresh/share keeps it.
  const setTab = (value: SecurityTab) => { setTabState(value); window.history.replaceState(null, '', securityLink(symbol, exchange) + (value === 'overview' ? '' : '&tab=' + value)); };
  const profile = useQuery({ queryKey: ['security', symbol, exchange], staleTime: 1_800_000, retry: false, queryFn: ({ signal }) => apiData<Security>('security', [symbol], { exchange: exchange || undefined }, signal) });
  const security = profile.data?.data;
  const live = useLiveQuotes([symbol]);
  const quote = currentQuote(live.data, symbol, exchange || security?.exchange || '', liveEnabled, live.isError, live.isPlaceholderData);
  const status = (profile.error as { status?: number } | null)?.status;
  const dataStatus = useQuery({ queryKey: ['data-status', symbol, exchange], enabled: status !== 404 && status !== 409, staleTime: 900_000, queryFn: ({ signal }) => apiData<DataStatus>('dataStatus', [symbol], { exchange: exchange || undefined }, signal) });
  const ds = dataStatus.data?.data;
  const shownExchange = exchange || security?.exchange || quote?.market || '';
  useTitle(`${symbol}${quote?.price != null ? ' ' + fixed(quote.price) + ' ' + signed(quote.changePercent, 2, '%') : ''} · ${security?.companyName || 'Cổ phiếu'}`);
  return <>
    <a className="back-link" href="#/securities"><ArrowLeft size={14} />Danh sách cổ phiếu</a>
    <div className="security-heading">
      <div className="security-title"><span className="symbol-avatar">{symbol.slice(0, 3)}</span><div><h1>{symbol} <span className="exchange">{shownExchange || 'Sàn chưa chọn'}</span></h1><p>{security?.companyName || (status === 404 ? 'Mã chưa có trong hệ thống dữ liệu' : status === 409 ? 'Mã có trên nhiều sàn, hãy chọn sàn' : profile.isError ? 'Chưa tải được hồ sơ doanh nghiệp' : 'Đang tra cứu doanh nghiệp')}{security ? ' · ' + (security.industryName || 'Ngành: chưa có dữ liệu') : ''}</p></div><Follow listing={{ symbol, exchange: shownExchange, companyName: security?.companyName }} /></div>
      <QuoteBox symbol={symbol} exchange={exchange || security?.exchange || ''} quote={quote} liveDone={!live.isPending || live.isError} hasStored={Boolean(security)} loading={live.isFetching} error={live.error} refresh={() => live.refetch()} />
    </div>
    {status === 409 ? <ExchangePicker symbol={symbol} />
      : status === 404 ? <LiveOnly symbol={symbol} quote={quote} />
      : <QueryState loading={profile.isPending} error={profile.error} retry={profile.refetch}>
      {ds && (
        <div className="status-banner" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', background: 'var(--surface-2, #1a1a24)', padding: '0.4rem 0.8rem', borderRadius: '6px', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
          <span className="muted">Dữ liệu hệ thống:</span>
          <span>Giá đến: <b>{date(ds.prices.lastTimestamp)}</b> ({decimal(ds.prices.count)} phiên)</span>
          <span>BCTC đến: <b>{date(ds.statements.lastPeriodEnd)}</b> ({decimal(ds.statements.count)} kỳ)</span>
          <span>Chỉ số đến: <b>{date(ds.metrics.lastAsOfDate)}</b></span>
          <span className={'status-chip ' + availabilityChip(ds.availability)} style={{ marginLeft: 'auto' }}>
            {availabilityName(ds.availability)}
          </span>
        </div>
      )}
      <nav className="tabs" aria-label="Thông tin cổ phiếu">{tabs.map(([value, label]) => <button key={value} className={tab === value ? 'active' : ''} aria-current={tab === value ? 'page' : undefined} onClick={() => setTab(value)}>{label}</button>)}</nav>
      {tab === 'overview' && security && <OverviewPanel security={security} coverage={dataStatus} openTab={setTab} />}
      {tab === 'chart' && <ChartPanel symbol={symbol} exchange={security?.exchange || exchange} quote={quote} />}
      {tab === 'financials' && <FinancialMatrixPanel symbol={symbol} exchange={exchange} />}
      {tab === 'metrics' && <MetricsPanel symbol={symbol} exchange={exchange} />}
      {tab === 'foreign' && <ForeignPanel symbol={symbol} exchange={exchange} />}
      {tab === 'ai' && <AiPanel symbol={symbol} exchange={exchange} />}
      {tab === 'news' && <NewsPage key={symbol + exchange} symbol={symbol} exchange={exchange} />}
      {tab === 'profile' && <><ProfilePanel security={security} /><ReferencePanel symbol={symbol} exchange={exchange} /></>}
    </QueryState>}
  </>;
}

/** Symbol not in the system DB: still useful with live price, order book and live chart. */
function LiveOnly({ symbol, quote }: { symbol: string; quote?: LiveQuote }) {
  return <>
    <p className="inline-alert info" role="status">Mã {symbol} chưa có trong hệ thống dữ liệu (hồ sơ, BCTC, tin tức). Chỉ hiển thị báo giá khi đúng sàn từ {liveSources.board}; biểu đồ cần dữ liệu xác thực theo sàn.</p>
    <ChartPanel symbol={symbol} exchange="" quote={quote} storedHistory={false} />
  </>;
}

/** 409: same ticker on several venues; never guess the exchange. */
function ExchangePicker({ symbol }: { symbol: string }) {
  const query = useQuery({ queryKey: ['securities-exact', symbol], staleTime: 1_800_000, queryFn: ({ signal }) => apiPage<Security>('securities', [], { search: symbol, size: 25 }, signal) });
  const matches = (query.data?.items || []).filter(row => row.symbol === symbol);
  return <section className="panel"><div className="panel-heading"><div><h2>Chọn sàn niêm yết</h2><span className="muted">Mã {symbol} có trên nhiều sàn trong hệ thống, hãy chọn một sàn</span></div></div>
    <QueryState loading={query.isPending} error={query.error} empty={!matches.length} retry={query.refetch}><ul className="plain-list">{matches.map(row => <li key={row.id}><a href={securityLink(row.symbol, row.exchange)}><strong>{row.symbol}</strong> · {row.exchange}</a><small>{row.companyName}</small></li>)}</ul></QueryState>
  </section>;
}

function QuoteBox({ symbol, exchange, quote, liveDone, hasStored, loading, error, refresh }: { symbol: string; exchange: string; quote?: LiveQuote; liveDone: boolean; hasStored: boolean; loading: boolean; error: Error | null; refresh: () => void }) {
  // Stored quote only when the live board cannot answer (disabled, failed, or symbol unknown to it).
  const needStored = storedQuoteNeeded(hasStored, liveEnabled, liveDone, quote);
  const stored = useQuery({ queryKey: ['quote', symbol, exchange], staleTime: 1_800_000, enabled: needStored, queryFn: ({ signal }) => getStoredQuote(symbol, exchange, signal) });
  const tone = priceTone(quote?.price ?? null, quote);
  if (quote?.price != null || quote?.reference != null) {
    const price = quote.price ?? quote.reference;
    return <div className="quote">
      <strong className={tone}>{fixed(price)} <small>nghìn VND</small></strong>
      <span className={tone}>{signed(quote.change)} ({signed(quote.changePercent, 2, '%')}){quote.price == null ? ' · Giá tham chiếu, chưa khớp lệnh' : ''}</span>
      <div className="quote-levels"><span className="reference">TC {fixed(quote.reference)}</span><span className="ceiling">Trần {fixed(quote.ceiling)}</span><span className="floor">Sàn {fixed(quote.floor)}</span><span>KL {int(quote.volume)}</span></div>
      <small>{liveSources.board} · báo giá nhận gần nhất (không có giờ khớp)<button className="icon-button" disabled={loading} onClick={refresh} aria-label="Cập nhật giá"><RefreshCw size={13} /></button></small>
    </div>;
  }
  if (!needStored) return <div className="quote"><strong>—</strong><span>{liveDone ? (error ? 'Nguồn trực tiếp lỗi: ' + error.message : 'Chưa có giá trực tiếp') : (!liveEnabled ? 'Nguồn trực tiếp đang tắt' : 'Đang lấy giá…')}</span></div>;
  return <div className="quote"><strong>{decimal(stored.data?.price)} <small>{stored.data?.price != null ? stored.data.currency || 'chưa rõ tiền tệ' : ''}</small></strong><span>Giá đã lưu · {date(stored.data?.asOf)}</span>{stored.isPending && <small>Đang đọc giá đã lưu…</small>}{stored.isError && <small role="alert">Không đọc được giá đã lưu.</small>}<small>{stored.data?.source}</small>
    {(error || !liveEnabled) && <small className="negative" role="alert">{liveEnabled ? 'Nguồn trực tiếp chưa phản hồi: ' + error?.message : 'Nguồn trực tiếp đang tắt'}</small>}{liveEnabled && <button type="button" disabled={loading} onClick={refresh}>Thử lại nguồn trực tiếp</button>}</div>;
}

function ChartPanel({ symbol, exchange, quote, storedHistory = true }: { symbol: string; exchange: string; quote?: LiveQuote; storedHistory?: boolean }) {
  const [range, setRange] = useState<ChartRange>('6M');
  // VNDirect dchart accepts a symbol only and provides no exchange identity.
  // Never fetch or relabel its candles as the selected stock listing.
  const fallback = storedHistory && Boolean(exchange);
  const days = chartRanges.find(r => r.key === range)?.days || 183;
  const to = tradingToday();
  const fromDate = new Date(to + 'T00:00:00Z'); fromDate.setUTCDate(fromDate.getUTCDate() - Math.max(days, 31));
  const stored = useQuery({
    queryKey: ['prices', symbol, exchange, fromDate.toISOString().slice(0, 10), to],
    enabled: fallback,
    staleTime: 1_800_000,
    queryFn: async ({ signal }) => {
      let page = 0;
      let allItems: Price[] = [];
      while (page < 4) {
        const res = await apiPage<Price>('prices', [symbol], { exchange, from: fromDate.toISOString().slice(0, 10), to, interval: '1d', size: 500, page }, signal);
        allItems = allItems.concat(res.items || []);
        if (!res.hasNext || !res.items || res.items.length < 500) break;
        page++;
      }
      return { items: allItems, total: allItems.length, page: 0, size: allItems.length, totalPages: 1, hasNext: false };
    },
  });
  const candles = useMemo(() => fallback ? canonicalVndCandles(stored.data?.items || []) : [], [fallback, stored.data]);
  const pending = fallback && stored.isPending;
  return <>
    <div className="chart-layout">
      <section className="panel"><div className="panel-heading"><div><h2>Biểu đồ kỹ thuật</h2><span className="muted">{fallback ? 'Giá ngày đã lưu · nghìn VND · ' + exchange + ' · chỉ dùng nến có đủ dữ liệu' : 'Chưa có chuỗi giá theo đúng sàn.'} · VNDirect không xác thực được sàn, không dùng biểu đồ trực tiếp.</span></div><div className="segments">{chartRanges.filter(item => item.key !== '1D' && item.key !== '5D').map(item => <button key={item.key} disabled={!fallback} className={range === item.key ? 'selected' : ''} onClick={() => setRange(item.key)} title={item.label}>{item.key}</button>)}</div></div>
        <QueryState loading={pending} error={fallback ? stored.error : null} empty={!candles.length} retry={stored.refetch}><CandleChart candles={candles} intraday={false} /></QueryState>
      </section>
      <OrderBook quote={quote} />
    </div>
    {storedHistory && <StoredPricePanel symbol={symbol} exchange={exchange} />}
  </>;
}

function OrderBook({ quote }: { quote?: LiveQuote }) {
  const levels = [...(quote?.asks || []).slice().reverse().map(l => ({ ...l, side: 'ask' })), ...(quote?.bids || []).map(l => ({ ...l, side: 'bid' }))];
  const maxVol = Math.max(1, ...levels.map(l => l.volume || 0));
  return <section className="panel order-book"><div className="panel-heading"><div><h2>Sổ lệnh</h2><span className="muted">3 bước giá tốt nhất · {liveSources.board}</span></div></div>
    {quote ? <>
      <div className="book">{levels.map((l, i) => <div key={i} className={'book-row ' + l.side}><span className={priceTone(l.price, quote)}>{fixed(l.price)}</span><span className="bar" style={{ width: `${(l.volume || 0) / maxVol * 100}%` }} /><span>{compactVolume(l.volume)}</span></div>)}</div>
      <dl className="stats">{[['Mở cửa', fixed(quote.open)], ['Cao / Thấp', fixed(quote.high) + ' / ' + fixed(quote.low)], ['Trung bình', fixed(quote.average)], ['Tổng KL', int(quote.volume)], ['KL NN mua', compactVolume(quote.foreignBuy)], ['KL NN bán', compactVolume(quote.foreignSell)], ['Room NN', compactVolume(quote.foreignRoom)]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {quote.notices.length > 0 && <div className="notices">{quote.notices.map(n => <p key={n}>{n}</p>)}</div>}
    </> : <div className="state"><strong>Chưa có dữ liệu sổ lệnh</strong><span>{liveEnabled ? 'Đang chờ nguồn trực tiếp.' : 'Nguồn trực tiếp đang tắt.'}</span></div>}
  </section>;
}

function StoredPricePanel({ symbol, exchange }: { symbol: string; exchange: string }) {
  const [days, setDays] = useState(180);
  const [page, setPage] = useState(0);
  const [lineagePriceId, setLineagePriceId] = useState('');
  const to = tradingToday();
  const fromDate = new Date(to + 'T00:00:00Z');
  fromDate.setUTCDate(fromDate.getUTCDate() - days);
  const from = fromDate.toISOString().slice(0, 10);
  const query = useQuery({ queryKey: ['prices', symbol, exchange, from, to, page], staleTime: 1_800_000, queryFn: ({ signal }) => apiPage<Price>('prices', [symbol], { exchange, from, to, interval: '1d', size: 500, page }, signal) });
  const storedUnit = [...new Set((query.data?.items || []).map(p => p.currency || 'chưa rõ tiền tệ'))].join(', ') || '—';
  return <section className="panel"><div className="panel-heading"><div><h2>Giá đóng cửa đã lưu trong hệ thống</h2><span className="muted">Đơn vị {storedUnit} · {date(from)} – {date(to)} · có nguồn và cơ sở giá</span></div><div className="segments">{[[30, '1T'], [90, '3T'], [180, '6T'], [365, '1N']].map(([value, label]) => <button className={days === value ? 'selected' : ''} key={value} onClick={() => { setDays(Number(value)); setPage(0); }}>{label}</button>)}</div></div>
    <QueryState loading={query.isPending} error={query.error} empty={!query.data?.items.length} retry={query.refetch}>
      <PriceChart prices={query.data?.items || []} />
      <details style={{ marginTop: '1rem' }}><summary>Bảng chi tiết ({query.data?.items.length || 0} phiên) & Nguồn gốc giá</summary>
        <div className="table-scroll price-history"><table><thead><tr><th>Phiên</th><th className="number">Mở</th><th className="number">Cao</th><th className="number">Thấp</th><th className="number">Đóng ({storedUnit})</th><th className="number">KL</th><th>Nguồn</th><th>Cơ sở</th><th>Hành động</th></tr></thead><tbody>{[...(query.data?.items || [])].reverse().map(p => <tr key={p.id}><td>{date(p.tradingDate)}</td><td className="number">{trimmed(p.open)}</td><td className="number">{trimmed(p.high)}</td><td className="number">{trimmed(p.low)}</td><td className="number">{trimmed(p.close)}</td><td className="number">{trimmed(p.volume)}</td><td>{p.sourceCode}</td><td>{p.priceBasis || '—'}</td><td><button style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem' }} onClick={() => setLineagePriceId(p.id)}>Nguồn giá</button></td></tr>)}</tbody></table></div>
      </details>
    </QueryState>
    {query.data && (page > 0 || query.data.hasNext) && <Pagination page={page} hasNext={query.data.hasNext} total={query.data.total} onChange={setPage} />}
    <Note>Chỉ có các ngày hệ thống đã lưu; ngày nghỉ và phiên thiếu không được tự điền. Dữ liệu chuẩn hóa từ backend (canonical, phiên bản ACTIVATED). Bấm "Nguồn giá" để đối chiếu raw payload, version và nhà cung cấp.</Note>
    {lineagePriceId && <LineageDialog kind="price" symbol={symbol} exchange={exchange} id={lineagePriceId} onClose={() => setLineagePriceId('')} />}
  </section>;
}

function ProfilePanel({ security }: { security?: Security }) {
  const company = security?.company;
  const website = safeUrl(company?.website);
  return <section className="panel profile"><div className="panel-heading"><h2>{security?.companyName}</h2>{security?.companyId && <a className="button" style={{ padding: '0.25rem 0.6rem', fontSize: '0.85rem' }} href={'#/company/' + encodeURIComponent(security.companyId)}>Xem hồ sơ công ty đầy đủ ↗</a>}</div><dl>{[['Ngành', security?.industryName || 'Chưa có dữ liệu'], ['Mã công ty', company?.companyCode], ['Trụ sở', company?.headquarters], ['Ngày thành lập', date(company?.foundedDate)], ['Tiền tệ', security?.currency]].map(([label, value]) => <div key={String(label)}><dt>{String(label)}</dt><dd>{text(value)}</dd></div>)}</dl><p>{text(company?.description, 'Hồ sơ doanh nghiệp chưa có phần giới thiệu.')}</p>{website && <a href={website} target="_blank" rel="noopener noreferrer">Website doanh nghiệp ↗</a>}</section>;
}

export type { Row };
