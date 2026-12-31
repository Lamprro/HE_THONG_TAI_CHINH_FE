import { tradingToday } from './format';

export type DailyMacroPoint = {
  id: string;
  date: string;
  value: string;
  valueText: null;
  unit: string;
  sourceCode: string;
  storedAt: string;
};

const CURRENCY_CDN = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api';
const OPEN_ER_API = 'https://open.er-api.com/v6/latest/USD';

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(6000);
  const response = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials: 'omit',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function addDays(isoDate: string, delta: number): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Fetch recent daily USD/VND observations directly from CORS-enabled public feeds
 * (fawazahmed0 currency-api on jsDelivr + open.er-api.com for today's live rate),
 * without modifying or polling the Java backend.
 */
export async function fetchDailyUsdVnd(days: number, signal?: AbortSignal): Promise<DailyMacroPoint[]> {
  const today = tradingToday();
  const dates: string[] = [];
  for (let i = days - 1; i >= 1; i--) {
    dates.push(addDays(today, -i));
  }

  const [todayResult, ...historyResults] = await Promise.allSettled([
    fetchJson(OPEN_ER_API, signal),
    ...dates.map(async d => {
      const data = await fetchJson(`${CURRENCY_CDN}@${d}/v1/currencies/usd.min.json`, signal) as {
        date?: string;
        usd?: { vnd?: number };
      };
      const rate = data?.usd?.vnd;
      if (typeof rate !== 'number' || !Number.isFinite(rate)) {
        throw new Error('Missing VND rate');
      }
      return { date: d, value: rate };
    }),
  ]);

  const byDate = new Map<string, DailyMacroPoint>();
  const nowIso = new Date().toISOString();

  for (const res of historyResults) {
    if (res.status === 'fulfilled') {
      const { date, value } = res.value;
      byDate.set(date, {
        id: `daily-${date}`,
        date,
        value: value.toFixed(2),
        valueText: null,
        unit: 'VND_PER_USD',
        sourceCode: 'CURRENCY_API (Theo ngày)',
        storedAt: nowIso,
      });
    }
  }

  if (todayResult.status === 'fulfilled') {
    const payload = todayResult.value as { rates?: { VND?: number }; time_last_update_utc?: string };
    const rate = payload?.rates?.VND;
    const updated = Date.parse(payload?.time_last_update_utc ?? '');
    // The feed publishes once a day: use its own timestamp, never label an older rate as today's.
    if (typeof rate === 'number' && Number.isFinite(rate) && Number.isFinite(updated)) {
      const published = tradingToday(new Date(updated));
      byDate.set(published, {
        id: `daily-${published}`,
        date: published,
        value: rate.toFixed(2),
        valueText: null,
        unit: 'VND_PER_USD',
        sourceCode: 'EXCHANGERATE_LIVE',
        storedAt: new Date(updated).toISOString(),
      });
    }
  }

  const rows = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) {
    throw new Error('Không lấy được chuỗi tỷ giá USD/VND theo ngày từ nguồn trực tiếp.');
  }
  return rows;
}
