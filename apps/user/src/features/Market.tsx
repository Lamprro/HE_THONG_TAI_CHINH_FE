import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw, Search, TrendingDown, TrendingUp, Upload } from 'lucide-react';
import { apiData, apiPage, type Listing, type Market, type MarketRow, type Security } from '../shared/api';
import { BreadthBar, Sparkline } from '../shared/charts';
import { compactVnd, date, decimal, fixed, int, signed, trimmed } from '../shared/format';
import { isTradingTime, listingQuote, sessionLabel } from '../shared/live-parse';
import { liveEnabled, liveSources, useBasket, useCandles, useLiveIndices, useLiveQuotes, type Basket, type LiveIndex, type LiveQuote } from '../shared/live';
import { Follow, Note, Pagination, QueryState, securityLink, useTitle, useWatchlist } from '../shared/ui';
import { useUserAuth } from '../shared/auth';
import { PriceBoard, type BoardRow } from './PriceBoard';

export function useMarket(exchange = '', enabled = true) {
  return useQuery({ queryKey: ['market', exchange], enabled, staleTime: 900_000, queryFn: ({ signal }) => apiData<Market>('marketOverview', [], { exchange: exchange || undefined }, signal) });
}

export const listingKey = (row: Listing) => row.exchange + ':' + row.symbol;

/** Stored closing prices per listing, read only when the live board is off or failing. */
export function useStoredPrices(needed: boolean): Map<string, MarketRow> {
  const market = useMarket('', needed);
  return useMemo(() => new Map((needed ? market.data?.data.securities || [] : []).map(row => [listingKey(row), row])), [needed, market.data]);
}

/** Live price in thousand VND, else the stored close with its own currency and session. */
export function PriceCells({ quote, stored }: { quote?: LiveQuote; stored?: MarketRow }) {
  if (quote?.price == null && stored?.close != null) return <>
    <td className="number">{trimmed(stored.close)}<small>{stored.currency || 'chưa rõ tiền tệ'} · đã lưu {date(stored.tradingDate)}</small></td>
    <td className="number">{stored.changePercent === null ? '—' : signed(Number(stored.changePercent), 2, '%')}</td>
  </>;
  const tone = quote?.change == null ? '' : quote.change > 0 ? 'positive' : quote.change < 0 ? 'negative' : 'reference';
  return <><td className={'number ' + tone}>{fixed(quote?.price)}</td><td className={'number ' + tone}>{signed(quote?.changePercent, 2, '%')}</td></>;
}

const indexCards = [
  { code: 'VNINDEX', chart: 'VNINDEX', name: 'VN-Index' },
  { code: 'VN30', chart: 'VN30', name: 'VN30' },
  { code: 'HNXINDEX', chart: 'HNX', name: 'HNX-Index' },
  { code: 'UPCOM', chart: 'UPCOM', name: 'UPCoM' },
];

function IndexCard({ code, chart, name, live, stored }: { code: string; chart: string; name: string; live?: LiveIndex; stored?: { close: string | null; tradingDate: string | null } }) {
  const candles = useCandles(chart, '1D');
  const tone = live?.change == null ? '' : live.change > 0 ? 'positive' : live.change < 0 ? 'negative' : 'reference';
  return <a className="index-card" href={'#/index/' + code} aria-label={'Xem chi tiết ' + name}>
    <span className="label">{name}<small>{live?.value != null ? 'Lúc ' + (live.time || '—') : 'Đã lưu'}</small></span>
    {live?.value != null
      ? <><strong className={tone}>{fixed(live.value)}</strong><span className={'index-change ' + tone}>{signed(live.change)} ({signed(live.changePercent, 2, '%')})</span></>
      : <><strong>{decimal(stored?.close)}</strong><span className="index-change muted">Phiên {date(stored?.tradingDate)} · dữ liệu hệ thống</span></>}
    <Sparkline values={(candles.data || []).map(row => row.close)} reference={live?.reference} width={220} height={44} label={`Diễn biến ${name} trong phiên`} />
    <small>{live ? <>KL {int(live.volume)} · GT {compactVnd(live.valueMillion === null ? null : live.valueMillion * 1e6)}</> : code}</small>
    {live?.advances != null && <div className="index-breadth"><span className="positive">▲ {live.advances}</span><span className="reference">■ {live.unchanged}</span><span className="negative">▼ {live.declines}</span></div>}
  </a>;
}

export function IndexStrip({ stored }: { stored?: Market['indices'] }) {
  const live = useLiveIndices();
  return <div className="index-grid">{indexCards.map(card => <IndexCard key={card.code} {...card} live={live.data?.find(row => row.code === card.code)} stored={stored?.find(row => row.code === card.code)} />)}</div>;
}

function Movers({ quotes, rows, scope }: { quotes: Record<string, LiveQuote> | undefined; rows: BoardRow[]; scope: string }) {
  const ranked = rows.map(row => ({ row, q: listingQuote(quotes, row) })).filter(item => item.q?.changePercent != null).sort((a, b) => (b.q!.changePercent! - a.q!.changePercent!));
  if (!ranked.length) return null;
  const list = (items: typeof ranked, title: string, Icon: typeof TrendingUp) => <div className="movers-col"><h3><Icon size={15} />{title}</h3>{items.map(({ row, q }) => <a key={listingKey(row)} href={securityLink(row.symbol, row.exchange)} className="mover"><strong>{row.symbol}</strong><span>{fixed(q!.price)}</span><span className={q!.change! > 0 ? 'positive' : q!.change! < 0 ? 'negative' : 'reference'}>{signed(q!.changePercent, 2, '%')}</span></a>)}</div>;
  return <section className="panel movers">{list(ranked.slice(0, 5), 'Tăng mạnh nhất · ' + scope, TrendingUp)}{list(ranked.slice(-5).reverse(), 'Giảm mạnh nhất · ' + scope, TrendingDown)}</section>;
}

const boardTabs = [
  { key: 'SYSTEM', label: 'Mã hệ thống' }, { key: 'VN30', label: 'VN30' }, { key: 'HNX30', label: 'HNX30' },
  { key: 'HOSE', label: 'HOSE' }, { key: 'HNX', label: 'HNX' }, { key: 'UPCOM', label: 'UPCoM' },
] as const;
type BoardTab = (typeof boardTabs)[number]['key'];
const basketExchange: Record<string, string> = { VN30: 'HOSE', HNX30: 'HNX', HOSE: 'HOSE', HNX: 'HNX', UPCOM: 'UPCOM' };

export function MarketPage() {
  const [board, setBoard] = useState<BoardTab>(() => { try { return (localStorage.getItem('financial-user.board') as BoardTab) || 'SYSTEM'; } catch { return 'SYSTEM'; } });
  const [exchange, setExchange] = useState('');
  const [search, setSearch] = useState('');
  const market = useMarket(board === 'SYSTEM' ? exchange : '');
  const data = market.data?.data;
  const basket = useBasket(board === 'SYSTEM' ? null : board as Basket);
  const tracked = useMemo(() => new Map((data?.securities || []).map(row => [listingKey(row), row])), [data]);
  const rows: BoardRow[] = useMemo(() => board === 'SYSTEM'
    ? (data?.securities || []).map(row => ({ symbol: row.symbol, exchange: row.exchange, companyName: row.companyName, stored: row }))
    : (basket.data || []).map(symbol => { const listing = { symbol, exchange: basketExchange[board] }; const stored = tracked.get(listingKey(listing)); return { ...listing, companyName: stored?.companyName, stored }; }), [board, data, basket.data, tracked]);
  const quotes = useLiveQuotes(rows.map(row => row.symbol));
  const liveIndices = useLiveIndices();
  const vnindex = liveIndices.data?.find(row => row.code === 'VNINDEX');
  const filtered = rows.filter(row => (row.symbol + ' ' + (row.companyName || '')).toLowerCase().includes(search.toLowerCase()));
  const open = isTradingTime();
  const chooseBoard = (value: BoardTab) => { setBoard(value); setSearch(''); try { localStorage.setItem('financial-user.board', value); } catch { /* optional */ } };
  const boardDisabled = !liveEnabled && board !== 'SYSTEM';
  const listPending = board === 'SYSTEM' ? market.isPending : (liveEnabled ? basket.isPending : false);
  const listError = board === 'SYSTEM' ? market.error : (liveEnabled ? basket.error : null);
  const isStale = open && !quotes.manual && quotes.dataUpdatedAt > 0 && (Date.now() - quotes.dataUpdatedAt > 30_000);
  const updateTime = quotes.dataUpdatedAt > 0 ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(quotes.dataUpdatedAt)) : null;
  useTitle(vnindex?.value != null ? `VN-Index ${fixed(vnindex.value)} ${signed(vnindex.changePercent, 2, '%')}` : 'Tổng quan thị trường');
  return <>
    <div className="page-heading"><div><p className="eyebrow">GÓC NHÌN THỊ TRƯỜNG</p><h1>Tổng quan thị trường</h1><p>{liveEnabled ? 'Chỉ số, bảng giá trực tiếp và độ rộng thị trường.' : 'Chỉ số và giá đã lưu trong hệ thống; nguồn trực tiếp đang tắt.'} <span className={'session-pill ' + (open ? 'open' : '')}>{sessionLabel()}{open && liveEnabled ? quotes.manual ? ' · bấm Cập nhật để lấy giá mới' : ' · tự cập nhật giá mỗi 10 giây' : ''}</span>{updateTime && <span className="muted" style={{ marginLeft: '8px', fontSize: '0.85rem' }}>Cập nhật lúc {updateTime}</span>}{isStale && <span className="status-chip warn" style={{ marginLeft: '6px' }}>Trễ</span>}</p></div><button disabled={market.isFetching || quotes.isFetching} onClick={() => {
      if (!liveEnabled || market.isError) void market.refetch();
      if (liveEnabled) { if (rows.length) void quotes.refetch(); void liveIndices.refetch(); }
    }}><RefreshCw size={15} />Cập nhật</button></div>
    <IndexStrip stored={data?.indices} />
    {vnindex?.advances != null && <section className="panel breadth-panel"><div><h2>Độ rộng HOSE</h2><span className="muted">Nguồn {liveSources.board} · {vnindex.time}</span></div><BreadthBar up={vnindex.advances} down={vnindex.declines || 0} flat={vnindex.unchanged || 0} /><div className="breadth-legend"><span className="positive">{vnindex.advances} tăng</span><span className="reference">{vnindex.unchanged} đứng giá</span><span className="negative">{vnindex.declines} giảm</span></div></section>}
    <Movers quotes={quotes.data} rows={rows} scope={boardTabs.find(t => t.key === board)?.label || ''} />
    <section className="panel"><nav className="board-tabs" aria-label="Chọn bảng giá">{boardTabs.map(tab => <button key={tab.key} className={board === tab.key ? 'active' : ''} aria-pressed={board === tab.key} onClick={() => chooseBoard(tab.key)}>{tab.label}</button>)}</nav>
      <div className="panel-heading"><div><h2>{board === 'SYSTEM' ? 'Bảng giá các mã hệ thống theo dõi' : `Bảng giá ${boardTabs.find(t => t.key === board)?.label} · ${rows.length} mã`}</h2><span className="muted">{liveEnabled ? `Giá trực tiếp ${liveSources.board} (nghìn VND)` : 'Nguồn trực tiếp đang tắt'}{board === 'SYSTEM' ? ` · giá đã lưu phiên mới nhất ${date(data?.latestStoredTradingDate)}` : ' · danh sách rổ từ ' + liveSources.board + ', mã có dữ liệu hệ thống hiển thị tên công ty'}</span></div><div className="toolbar"><label className="search"><Search size={16} /><input aria-label="Lọc bảng giá" placeholder="Lọc mã, doanh nghiệp…" value={search} onChange={event => setSearch(event.target.value)} /></label>{board === 'SYSTEM' && <select aria-label="Sàn giao dịch" value={exchange} onChange={event => setExchange(event.target.value)}><option value="">Tất cả sàn</option><option>HOSE</option><option>HNX</option><option>UPCOM</option></select>}</div></div>
      {board === 'SYSTEM' && data && <div className="breadth"><span>Dữ liệu hệ thống:</span><span className="positive">{data.breadth.rising} tăng</span><span className="negative">{data.breadth.falling} giảm</span><span>{data.breadth.unchanged} tham chiếu</span><span className="muted">{data.breadth.missingPrice} thiếu giá · {data.breadth.olderSession} phiên cũ</span></div>}
      {quotes.error && <p className="inline-alert" role="alert">Nguồn giá trực tiếp lỗi: {(quotes.error as Error).message.replace(/\.$/, '')}.{board === 'SYSTEM' ? ' Đang hiển thị giá đã lưu.' : ''}</p>}
      <QueryState loading={listPending} error={listError} empty={!listPending && filtered.length === 0} disabledMessage={boardDisabled ? 'Nguồn trực tiếp đang tắt. Các bảng rổ trực tiếp (VN30, HNX30...) không khả dụng khi tắt nguồn trực tiếp.' : undefined} retry={board === 'SYSTEM' ? market.refetch : basket.refetch}><PriceBoard key={board} rows={filtered} quotes={quotes.data} /></QueryState>
      <Note>{liveEnabled ? `Giá khớp, dư mua/bán và khối ngoại lấy trực tiếp từ ${liveSources.board}, đơn vị giá nghìn VND, khối lượng cổ phiếu. ` : 'Nguồn trực tiếp đang tắt. '}Cột “Giá đã lưu” là dữ liệu chuẩn hóa của hệ thống, ghi rõ tiền tệ, phiên và nguồn từng mã. Bấm tiêu đề cột để sắp xếp. Màu: tím trần, xanh lam sàn, vàng tham chiếu; ô nháy khi giá thay đổi.</Note>
    </section>
  </>;
}

function WatchlistTools() {
  const { saved, replaceAll, ready } = useWatchlist();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [importing, setImporting] = useState(false);
  const exportFile = () => {
    const blob = new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = 'danh-sach-theo-doi.json'; link.click(); URL.revokeObjectURL(url);
  };
  const importFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 100_000) {
      setMessage({ text: 'File quá lớn.', error: true });
      return;
    }
    setMessage(undefined);
    setImporting(true);
    try {
      const count = await replaceAll(await file.text());
      setMessage({ text: count ? `Đã nhập ${count} mã.` : 'Đã làm trống danh sách theo dõi.' });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Không thể nhập danh sách theo dõi.', error: true });
    } finally {
      setImporting(false);
    }
  };
  return <div className="toolbar">
    <button onClick={exportFile} disabled={!ready || !saved.length}><Download size={14} />Xuất file</button>
    <label className="button"><Upload size={14} />{importing ? 'Đang nhập…' : 'Nhập file'}
      <input type="file" accept="application/json,.json" hidden disabled={importing || !ready} onChange={event => { void importFile(event.target.files?.[0]); event.target.value = ''; }} />
    </label>
    {message && <span className={message.error ? 'negative' : 'muted'} role={message.error ? 'alert' : 'status'}>{message.text}</span>}
  </div>;
}

export function WatchlistPage() {
  const { saved, mode, ttlDays, isLoading, error, retry, ready } = useWatchlist();
  const { user, openAuth } = useUserAuth();
  const quotes = useLiveQuotes(saved.map(row => row.symbol));
  const stored = useStoredPrices(saved.length > 0 && (!liveEnabled || quotes.isError));
  const rows: BoardRow[] = saved.map(row => ({ symbol: row.symbol, exchange: row.exchange, companyName: row.companyName, stored: stored.get(listingKey(row)) }));
  return <>
    <div className="page-heading">
      <div>
        <p className="eyebrow">KHÔNG GIAN CÁ NHÂN</p>
        <h1>Danh sách theo dõi</h1>
        <p>{!ready ? 'Chưa xác nhận được danh sách từ máy chủ.' : mode === 'ACCOUNT' && user
          ? `Đã đồng bộ vào tài khoản ${user.username} (lưu vĩnh viễn trên máy chủ).`
          : `Đang lưu tạm trên máy chủ qua session cookie (${ttlDays ?? 7} ngày). Đăng nhập để lưu vĩnh viễn.`}</p>
      </div>
      <div className="toolbar">
        {!user && <button type="button" className="primary" onClick={() => openAuth('login')}>Đăng nhập / Lưu vĩnh viễn</button>}
        <button disabled={!liveEnabled || quotes.isFetching || !saved.length} onClick={() => quotes.refetch()}><RefreshCw size={15} />Cập nhật</button>
      </div>
    </div>
    <section className="panel"><div className="panel-heading"><div><h2>{ready ? saved.length + ' mã đang theo dõi' : 'Danh sách chưa được xác nhận'}</h2><span className="muted">{liveEnabled ? `Nguồn ${liveSources.board} · nghìn VND` : 'Nguồn trực tiếp đang tắt · hiển thị giá đã lưu'}{quotes.manual && liveEnabled ? ' · bấm Cập nhật để lấy giá mới' : ''}</span></div><WatchlistTools /></div>
      {quotes.error && <p className="inline-alert" role="alert">Nguồn giá trực tiếp lỗi: {quotes.error.message.replace(/\.$/, '')}. Đang hiển thị giá đã lưu.</p>}
      <QueryState loading={isLoading} error={error} retry={retry} disabledMessage={!ready && !isLoading && !error ? 'Chưa xác nhận được danh sách.' : undefined}>{saved.length ? <PriceBoard rows={rows} quotes={quotes.data} /> : <div className="state"><strong>Chưa có mã nào</strong><span>Bấm ngôi sao cạnh mã cổ phiếu để thêm vào danh sách.</span><a href="#/securities">Khám phá cổ phiếu</a></div>}</QueryState>
      {ready && <Note>{mode === 'ACCOUNT'
        ? 'Danh sách được lưu vĩnh viễn theo tài khoản trên cơ sở dữ liệu máy chủ (tối đa 100 mã).'
        : `Chế độ khách: danh sách được lưu phía máy chủ bằng session cookie trong ${ttlDays ?? 7} ngày (tối đa 100 mã). Khi đăng nhập hoặc đăng ký, các mã hiện có sẽ tự động gộp vào tài khoản.`}</Note>}
    </section>
  </>;
}

export function SecuritiesPage({ initialSearch = '' }: { initialSearch?: string }) {
  const [input, setInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [exchange, setExchange] = useState('');
  const [page, setPage] = useState(0);
  const query = useQuery({ queryKey: ['securities', search, exchange, page], staleTime: 1_800_000, queryFn: ({ signal }) => apiPage<Security>('securities', [], { search, exchange: exchange || undefined, page, size: 25 }, signal) });
  const quotes = useLiveQuotes((query.data?.items || []).map(row => row.symbol));
  const stored = useStoredPrices(!liveEnabled || quotes.isError);
  return <><div className="page-heading"><div><p className="eyebrow">KHÁM PHÁ DOANH NGHIỆP</p><h1>Cổ phiếu</h1><p>Tìm hồ sơ, lịch sử giá và báo cáo theo từng mã.</p></div></div><section className="panel"><form className="panel-heading" onSubmit={event => { event.preventDefault(); setSearch(input.trim()); setPage(0); }}><label className="search"><Search size={16} /><input aria-label="Tìm mã hoặc tên công ty" value={input} onChange={event => setInput(event.target.value)} placeholder="Mã chứng khoán hoặc tên công ty" /></label><select aria-label="Lọc sàn" value={exchange} onChange={event => { setExchange(event.target.value); setPage(0); }}><option value="">Tất cả sàn</option><option>HOSE</option><option>HNX</option><option>UPCOM</option></select><button type="submit" className="primary">Tìm kiếm</button></form><QueryState loading={query.isPending} error={query.error} empty={!query.data?.items.length} retry={query.refetch}><div className="table-scroll"><table><thead><tr><th>Mã</th><th>Doanh nghiệp</th><th>Sàn</th><th>Ngành</th><th className="number">{liveEnabled && !quotes.isError ? 'Giá (nghìn VND)' : 'Giá đã lưu'}</th><th className="number">+/- %</th><th>Theo dõi</th></tr></thead><tbody>{query.data?.items.map(row => <tr key={row.id}><td><a className="ticker" href={securityLink(row.symbol, row.exchange)}>{row.symbol}</a></td><td>{row.companyName}</td><td>{row.exchange}</td><td>{row.industryName || '—'}</td><PriceCells quote={listingQuote(quotes.data, row)} stored={stored.get(listingKey(row))} /><td><Follow listing={row} /></td></tr>)}</tbody></table></div></QueryState>{query.data && <Pagination page={page} total={query.data.total} hasNext={query.data.hasNext} onChange={setPage} />}</section></>;
}

