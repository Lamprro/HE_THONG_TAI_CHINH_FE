import { apiMessage } from '../../../shared/apiMessages';
import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Star } from 'lucide-react';
import { accountFetch, useUserAuth } from './auth';
import { parseWatchlist, validateWatchlistResponse, type SavedListing, type WatchlistPayload } from './watchlist';

export function securityLink(symbol: string, exchange: string): string {
  return '#/security/' + encodeURIComponent(symbol) + '?exchange=' + encodeURIComponent(exchange);
}

export function useRoute() {
  const [hash, setHash] = useState(window.location.hash || '#/market');
  useEffect(() => {
    const update = () => { setHash(window.location.hash || '#/market'); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const [path, query] = hash.slice(1).split('?');
  return { path, params: new URLSearchParams(query) };
}

/** Browser tab title; restores the app name on unmount. */
export function useTitle(title: string) {
  useEffect(() => { document.title = title + ' · Tài Chính'; return () => { document.title = 'Tài Chính • Thị trường'; }; }, [title]);
}

let watchlistMutationQueue: Promise<unknown> = Promise.resolve();
let pendingWatchlistMutations = 0;

export function useWatchlist() {
  const { token, user, clearSession, mergeBusy, isCurrentSession } = useUserAuth();
  const sessionReady = (!token || !!user) && !mergeBusy;
  const queryClient = useQueryClient();
  const [storageError, setStorageError] = useState('');
  const queryKey = ['watchlist', token ?? 'guest'] as const;

  const requestWatchlist = async (path: string, init: RequestInit = {}): Promise<WatchlistPayload> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const response = await accountFetch(`/api/v1/watchlist${path}`, {
      ...init,
      credentials: 'include',
      headers,
    });
    if (response.status === 401 && token) {
      clearSession(token);
    }
    if (!response.ok) {
      let msg = 'Không thể cập nhật danh sách theo dõi trên máy chủ.';
      try {
        const err = await response.json() as { message?: string };
        msg = apiMessage(err, response.status, msg);
      } catch { /* keep fallback */ }
      throw new Error(msg);
    }
    let data: unknown;
    try { data = await response.json(); } catch { throw new Error('Phản hồi danh sách theo dõi không phải JSON hợp lệ. Hãy tải lại.'); }
    if (!isCurrentSession(token)) throw new Error('Phiên đã thay đổi. Hãy tải lại danh sách.');
    return validateWatchlistResponse(data, token ? 'ACCOUNT' : 'GUEST');
  };

  const query = useQuery({
    queryKey,
    staleTime: 30_000,
    enabled: sessionReady,
    queryFn: ({ signal }) => requestWatchlist('', { signal }),
  });

  const ready = sessionReady && query.isSuccess;
  const mutation = useMutation({
    mutationFn: (action: { kind: 'add'; item: SavedListing } | { kind: 'remove'; item: SavedListing } | { kind: 'import'; items: SavedListing[] }) => {
      const run = () => {
        if (!isCurrentSession(token)) throw new Error('Phiên đã thay đổi. Hãy thao tác lại với phiên hiện tại.');
        if (action.kind === 'remove') {
          const params = new URLSearchParams({ symbol: action.item.symbol, exchange: action.item.exchange });
          return requestWatchlist(`/items?${params.toString()}`, { method: 'DELETE' });
        }
        if (action.kind === 'add') {
          return requestWatchlist('/items', { method: 'POST', body: JSON.stringify(action.item) });
        }
        return requestWatchlist('/import', { method: 'POST', body: JSON.stringify({ items: action.items }) });
      };
      const queued = watchlistMutationQueue.then(run, run);
      watchlistMutationQueue = queued.catch(() => undefined);
      return queued;
    },
    onMutate: async action => {
      pendingWatchlistMutations += 1;
      await queryClient.cancelQueries({ queryKey });
      if (action.kind === 'import') return;
      const previous = queryClient.getQueryData<WatchlistPayload>(queryKey);
      const currentItems = previous?.items ?? [];
      let nextItems = currentItems;
      if (action.kind === 'add') {
        const exists = currentItems.some(r => r.symbol === action.item.symbol && r.exchange === action.item.exchange);
        nextItems = exists ? currentItems : [...currentItems, action.item];
      } else {
        nextItems = currentItems.filter(r => !(r.symbol === action.item.symbol && r.exchange === action.item.exchange));
      }
      queryClient.setQueryData<WatchlistPayload>(queryKey, {
        mode: previous?.mode ?? (token ? 'ACCOUNT' : 'GUEST'),
        ttlDays: previous?.ttlDays ?? (token ? null : 7),
        items: nextItems,
      });
      return { previous };
    },
    onSuccess: data => {
      setStorageError('');
      pendingWatchlistMutations = Math.max(0, pendingWatchlistMutations - 1);
      if (pendingWatchlistMutations === 0 && isCurrentSession(token)) {
        queryClient.setQueryData(queryKey, data);
      }
    },
    onError: (error, _action, context) => {
      pendingWatchlistMutations = Math.max(0, pendingWatchlistMutations - 1);
      if (pendingWatchlistMutations === 0 && isCurrentSession(token)) {
        if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
        void queryClient.invalidateQueries({ queryKey });
      }
      setStorageError(error instanceof Error ? error.message : 'Không thể lưu danh sách theo dõi.');
    },
  });

  const saved = sessionReady && !query.isError ? query.data?.items ?? [] : [];
  const mode = query.data?.mode ?? (token ? 'ACCOUNT' : 'GUEST');
  const ttlDays = query.data?.ttlDays ?? (mode === 'GUEST' ? 7 : null);

  function toggle(listing: SavedListing) {
    if (!ready) { setStorageError('Đang xác minh hoặc đồng bộ phiên; thử lại sau.'); return; }
    const exists = saved.some(row => row.symbol === listing.symbol && row.exchange === listing.exchange);
    if (!exists && saved.length >= 100) {
      setStorageError('Danh sách đã có 100 mã. Hãy bỏ một mã trước khi thêm.');
      return;
    }
    mutation.mutate({ kind: exists ? 'remove' : 'add', item: listing });
  }

  /** Replace the whole list (import). Input goes through the same validation as stored data. */
  async function replaceAll(raw: string): Promise<number> {
    if (!ready) throw new Error('Đang xác minh hoặc đồng bộ phiên; thử lại sau.');
    const next = parseWatchlist(raw);
    if (!next) throw new Error('File không có mã hợp lệ.');
    const result = await mutation.mutateAsync({ kind: 'import', items: next });
    return result.items.length;
  }

  return { saved, mode, ttlDays, isLoading: query.isPending, toggle, replaceAll, storageError, ready, error: query.error, retry: query.refetch };
}

export function Follow({ listing }: { listing: SavedListing }) {
  const { saved, toggle, storageError, ready } = useWatchlist();
  const selected = saved.some(row => row.symbol === listing.symbol && row.exchange === listing.exchange);
  // Watchlist keys are symbol + exchange; without an exchange the entry would be rejected on read.
  if (!listing.exchange) return <button className="icon-button" disabled aria-label={'Chưa xác định sàn của ' + listing.symbol} title="Chưa xác định sàn"><Star size={16} /></button>;
  return <><button className={'icon-button ' + (selected ? 'starred' : '')} aria-label={(selected ? 'Bỏ theo dõi ' : 'Theo dõi ') + listing.symbol} aria-pressed={selected} disabled={!ready} onClick={() => toggle(listing)}><Star size={16} fill={selected ? 'currentColor' : 'none'} /></button>{storageError && <span role="alert" className="negative">{storageError}</span>}</>;
}

/** Vietnamese message for API client errors (kind/status come from user-api.mjs). */
export function errorMessage(error: unknown): string {
  const e = error as { kind?: string; status?: number; message?: string; code?: string; field?: string; category?: string } | null;
  if (!e) return 'Kiểm tra kết nối tới dịch vụ dữ liệu.';
  if (e.kind === 'NETWORK') return 'Không kết nối được máy chủ dữ liệu. Kiểm tra backend đang chạy và cấu hình CORS.';
  if (e.kind === 'TIMEOUT') return 'Máy chủ phản hồi quá lâu. Thử lại sau ít phút.';
  if (e.kind === 'INVALID_RESPONSE') return 'Máy chủ trả dữ liệu không đúng định dạng.';
  if (e.status === 404) return 'Không tìm thấy dữ liệu trong hệ thống cho lựa chọn này.';
  if (e.kind === 'HTTP' && e.status) return apiMessage(e, e.status);
  if (e.kind === 'DB_TIMEOUT') return 'Truy vấn dữ liệu quá lâu. Vui lòng thử lại hoặc giảm số bản ghi.';
  if (e.status && e.status >= 500) return 'Máy chủ dữ liệu đang lỗi (HTTP ' + e.status + ').';
  return e.message && /[À-ỹ]/.test(e.message) ? e.message : 'Đã có lỗi khi tải dữ liệu.';
}

export function QueryState({ loading, error, empty, retry, disabledMessage, children }: { loading: boolean; error: unknown; empty?: boolean; retry?: () => unknown; disabledMessage?: string; children: ReactNode }) {
  if (disabledMessage) return <div className="state info" role="status"><span>{disabledMessage}</span></div>;
  if (loading) return <div className="state" role="status"><span className="spinner" />Đang tải dữ liệu…</div>;
  if (error) return <div className="state error" role="alert"><AlertCircle size={24} /><strong>Chưa tải được dữ liệu</strong><span>{errorMessage(error)}</span>{retry && <button onClick={() => retry()}><RefreshCw size={14} />Thử lại</button>}</div>;
  if (empty) return <div className="state"><strong>Chưa có dữ liệu trong phạm vi đã chọn</strong><span>Thử đổi mã, sàn hoặc kỳ tra cứu.</span></div>;
  return <>{children}</>;
}

export function Pagination({ page, hasNext, total, onChange }: { page: number; hasNext: boolean; total?: number; onChange: (page: number) => void }) {
  return <div className="pagination"><span>Trang {page + 1}{total !== undefined ? ` · ${total} bản ghi` : ''}</span><button aria-label="Trang trước" disabled={page === 0} onClick={() => onChange(page - 1)}><ChevronLeft size={16} /></button><button aria-label="Trang sau" disabled={!hasNext} onClick={() => onChange(page + 1)}><ChevronRight size={16} /></button></div>;
}

export function Note({ children }: { children: ReactNode }) { return <p className="note">{children}</p>; }

