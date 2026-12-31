import { Component, Suspense, lazy, type ReactNode } from 'react';
import { ArrowUpRight, Bot, Landmark, ChartNoAxesCombined, Database, Filter, GitCompareArrows, LayoutDashboard, ListFilter, Newspaper, Star } from 'lucide-react';
import { listingKey, MarketPage, SecuritiesPage, useStoredPrices, WatchlistPage } from '../features/Market';
import { date, fixed, signed, trimmed } from '../shared/format';
import { liveEnabled, liveSources, useLiveQuotes } from '../shared/live';
import { listingQuote } from '../shared/live-parse';
import { SearchBox } from '../shared/SearchBox';
import { useUserAuth } from '../shared/auth';
import { securityLink, useRoute, useWatchlist } from '../shared/ui';

const SecurityPage = lazy(() => import('../features/Security').then(module => ({ default: module.SecurityPage })));
const NewsPage = lazy(() => import('../features/News').then(module => ({ default: module.NewsPage })));
const ArticlePage = lazy(() => import('../features/News').then(module => ({ default: module.ArticlePage })));
const ComparePage = lazy(() => import('../features/Compare').then(module => ({ default: module.ComparePage })));
const MacroPage = lazy(() => import('../features/Macro').then(module => ({ default: module.MacroPage })));
const AiCenterPage = lazy(() => import('../features/AiCenter').then(module => ({ default: module.AiCenterPage })));
const IndexPage = lazy(() => import('../features/IndexPage').then(module => ({ default: module.IndexPage })));
const ScreenerPage = lazy(() => import('../features/Screener').then(module => ({ default: module.ScreenerPage })));
const CompaniesListPage = lazy(() => import('../features/CompanyPage').then(module => ({ default: module.CompaniesListPage })));
const CompanyDetailPage = lazy(() => import('../features/CompanyPage').then(module => ({ default: module.CompanyDetailPage })));

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <div className="state" role="alert"><h2>Trang chưa hiển thị được</h2><p>Hãy tải lại để thử kết nối và đọc dữ liệu lại.</p><button onClick={() => window.location.reload()}>Tải lại trang</button></div> : this.props.children;
  }
}

function decode(value: string) { try { return decodeURIComponent(value); } catch { return ''; } }

const navigation = [
  { group: 'THỊ TRƯỜNG', items: [
    { path: '/market', label: 'Tổng quan', icon: LayoutDashboard, match: '/index/' },
    { path: '/securities', label: 'Cổ phiếu', icon: ListFilter, match: '/security/' },
    { path: '/watchlist', label: 'Theo dõi', icon: Star },
  ] },
  { group: 'PHÂN TÍCH', items: [
    { path: '/screener', label: 'Bộ lọc', icon: Filter },
    { path: '/compare', label: 'So sánh', icon: GitCompareArrows },
    { path: '/macro', label: 'Vĩ mô', icon: Landmark },
    { path: '/ai', label: 'Trung tâm AI', icon: Bot },
  ] },
  { group: 'THÔNG TIN', items: [
    { path: '/news', label: 'Tin tức', icon: Newspaper, match: '/news/' },
    { path: '/companies', label: 'Doanh nghiệp', icon: Landmark, match: '/company/' },
  ] },
];

function route(path: string, params: URLSearchParams): ReactNode {
  if (path === '/market' || path === '/' || path === '') return <MarketPage />;
  if (path === '/watchlist') return <WatchlistPage />;
  if (path === '/securities') return <SecuritiesPage key={params.get('search')} initialSearch={params.get('search') || ''} />;
  if (path.startsWith('/security/')) return <SecurityPage key={path + params.toString()} symbol={decode(path.slice(10)).toUpperCase()} exchange={params.get('exchange') || ''} initialTab={params.get('tab') || undefined} />;
  if (path.startsWith('/index/')) return <IndexPage key={path} code={decode(path.slice(7)).toUpperCase()} />;
  if (path === '/screener') return <ScreenerPage />;
  if (path === '/macro') return <MacroPage />;
  if (path === '/ai') return <AiCenterPage />;
  if (path === '/compare') return <ComparePage key={params.get('symbols')} initial={params.get('symbols') || ''} />;
  if (path === '/news') return <><div className="page-heading"><div><p className="eyebrow">THÔNG TIN & DOANH NGHIỆP</p><h1>Nhịp thị trường</h1><p>Đọc tin và theo dõi các cập nhật từ nguồn.</p></div></div><NewsPage /></>;
  if (path.startsWith('/news/')) return <ArticlePage key={path} id={decode(path.slice(6))} />;
  if (path === '/companies') return <CompaniesListPage />;
  if (path.startsWith('/company/')) return <CompanyDetailPage key={path} id={decode(path.slice(9))} />;
  return <div className="state"><h1>Không tìm thấy trang</h1><a href="#/market">Về tổng quan</a></div>;
}

function RightRail() {
  const { saved, ready, error, retry } = useWatchlist();
  const quotes = useLiveQuotes(saved.slice(0, 20).map(row => row.symbol));
  const liveShown = liveEnabled && !quotes.isError;
  const storedPrices = useStoredPrices(saved.length > 0 && !liveShown);
  return <aside className="right-rail">
    <div className="rail-heading"><Star size={17} /><h2>Theo dõi của bạn</h2><span>{saved.length}</span></div>
    {!ready ? <div className="rail-empty"><p>Danh sách chưa được xác nhận.</p>{error && <button onClick={() => void retry()}>Thử lại</button>}</div> : saved.length ? <ul>{saved.slice(0, 20).map(row => { const q = listingQuote(quotes.data, row); const stored = storedPrices.get(listingKey(row)); const tone = q?.change == null ? '' : q.change > 0 ? 'positive' : q.change < 0 ? 'negative' : 'reference'; return <li key={row.exchange + row.symbol}><a href={securityLink(row.symbol, row.exchange)}><strong>{row.symbol}</strong><small>{row.exchange}</small></a>{q?.price == null && stored?.close != null ? <span className="rail-price">{trimmed(stored.close)}<small>{stored.currency || 'chưa rõ tiền tệ'} · {date(stored.tradingDate)}</small></span> : <span className={'rail-price ' + tone}>{fixed(q?.price)}<small>{signed(q?.changePercent, 2, '%')}</small></span>}</li>; })}</ul>
      : <div className="rail-empty"><Star size={28} /><p>Thêm mã bạn quan tâm</p><span>Bấm ngôi sao cạnh mã cổ phiếu để lưu vào danh sách.</span><a href="#/securities">Khám phá cổ phiếu <ArrowUpRight size={14} /></a></div>}
    <div className="rail-note"><span className={'status-dot ' + (liveShown ? 'live' : '')} /><strong>{liveShown ? 'Giá trực tiếp' : 'Dữ liệu đã lưu'}</strong><p>{liveShown ? `Giá khớp từ ${liveSources.board}, nến từ ${liveSources.chart}. Lịch sử, BCTC và tin tức đọc từ hệ thống có nguồn.` : (liveEnabled ? 'Nguồn trực tiếp đang lỗi.' : 'Nguồn trực tiếp đang tắt.') + ' Giá hiển thị là dữ liệu đã lưu kèm nguồn và phiên.'}</p></div>
    <div className="rail-foot">Phân tích bắt đầu<br />từ dữ liệu rõ ràng.</div>
  </aside>;
}

export function App() {
  const { path, params } = useRoute();
  const { saved } = useWatchlist();
  const { user, token, loading, mergeBusy, openAuth, logout } = useUserAuth();
  const active = (item: { path: string; match?: string }) => path === item.path || Boolean(item.match && path.startsWith(item.match)) || (item.path === '/market' && (path === '/' || path === ''));
  return <div className="app-shell">
    <aside className="sidebar"><a href="#/market" className="brand"><span><ChartNoAxesCombined size={24} /></span>TÀI CHÍNH<small>USER TERMINAL</small></a>
      {navigation.map(group => <div key={group.group}><p className="nav-caption">{group.group}</p><nav aria-label={group.group}>{group.items.map(item => <a key={item.path} href={'#' + item.path} className={active(item) ? 'active' : ''} aria-current={active(item) ? 'page' : undefined}><item.icon size={18} />{item.label}{item.path === '/watchlist' && saved.length > 0 && <span className="count">{saved.length}</span>}</a>)}</nav></div>)}
      <div className="sidebar-bottom"><Database size={17} /><span>Dữ liệu có nguồn<small>Giá · Tài chính · Tin tức</small></span></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <span className="workspace-label">Thị trường Việt Nam</span>
        <SearchBox />
        {user ? (
          <div className="auth-bar">
            <span className="profile-mark" title={`Đã đăng nhập: ${user.username} (lưu danh sách theo dõi vĩnh viễn)`}>{user.username.slice(0, 2).toUpperCase()}</span>
            <span className="auth-username">{user.username}</span>
            <button type="button" onClick={() => void logout()}>Đăng xuất</button>
          </div>
        ) : token ? (
          <div className="auth-bar"><span role="status">{loading ? 'Đang xác minh phiên' : 'Chưa xác minh được phiên'}</span><button type="button" onClick={() => void logout()}>Đăng xuất</button></div>
        ) : (
          <div className="auth-bar">
            <button type="button" disabled={mergeBusy} onClick={() => openAuth('login')}>Đăng nhập</button>
            <button type="button" className="primary" disabled={mergeBusy} onClick={() => openAuth('register')}>Đăng ký</button>
          </div>
        )}
      </header>
      <div className="content-layout"><main id="main-content"><ErrorBoundary key={path}><Suspense fallback={<div className="state" role="status">Đang mở trang…</div>}>{route(path, params)}</Suspense></ErrorBoundary></main><RightRail /></div>
      <footer>© {new Date().getFullYear()} Tài Chính <span>Múi giờ dữ liệu · Asia/Ho_Chi_Minh</span></footer>
    </div>
  </div>;
}


