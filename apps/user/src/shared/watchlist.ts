export type SavedListing = { symbol: string; exchange: string; companyName?: string };
export const WATCH_KEY = 'financial-user.watchlist.v1';

export function parseWatchlist(raw: string): SavedListing[] | null {
  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return null;
    const found = new Set<string>();
    const listings = values.filter((value): value is SavedListing => {
      if (!value || typeof value !== 'object') return false;
      const row = value as SavedListing;
      if (typeof row.symbol !== 'string' || !/^[A-Z0-9._-]{1,20}$/.test(row.symbol) || typeof row.exchange !== 'string' || !/^[A-Z0-9_-]{1,30}$/.test(row.exchange)) return false;
      const key = row.exchange + ':' + row.symbol;
      if (found.has(key)) return false;
      found.add(key);
      return true;
    }).slice(0, 100).map(row => ({ symbol: row.symbol, exchange: row.exchange, companyName: typeof row.companyName === 'string' ? row.companyName.slice(0, 300) : undefined }));
    return listings.length || values.length === 0 ? listings : null;
  } catch { return null; }
}

export type WatchlistMode = 'ACCOUNT' | 'GUEST';
export type WatchlistPayload = { mode: WatchlistMode; ttlDays: number | null; items: SavedListing[] };

/** API snapshots are all-or-nothing, unlike tolerant user file import. */
export function validateWatchlistResponse(value: unknown, expected: WatchlistMode): WatchlistPayload {
  const invalid = () => new Error('Phản hồi danh sách theo dõi không đúng phiên hoặc hợp đồng. Hãy tải lại.');
  if (!value || typeof value !== 'object') throw invalid();
  const payload = value as Record<string, unknown>;
  if (payload.mode !== expected || payload.ttlDays !== (expected === 'ACCOUNT' ? null : 7) ||
      !Array.isArray(payload.items) || payload.items.length > 100) throw invalid();
  const keys = new Set<string>();
  const items = payload.items.map((item: unknown): SavedListing => {
    if (!item || typeof item !== 'object') throw invalid();
    const row = item as Record<string, unknown>;
    if (typeof row.symbol !== 'string' || !/^[A-Z0-9._-]{1,20}$/.test(row.symbol) ||
        typeof row.exchange !== 'string' || !/^[A-Z0-9_-]{1,30}$/.test(row.exchange) ||
        (row.companyName != null && typeof row.companyName !== 'string')) throw invalid();
    const key = row.exchange + ':' + row.symbol;
    if (keys.has(key)) throw invalid();
    keys.add(key);
    return { symbol: row.symbol, exchange: row.exchange, companyName: typeof row.companyName === 'string' ? row.companyName : undefined };
  });
  return { mode: expected, ttlDays: expected === 'ACCOUNT' ? null : 7, items };
}
