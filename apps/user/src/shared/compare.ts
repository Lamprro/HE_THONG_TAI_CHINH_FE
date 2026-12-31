// Pure comparison rules, kept free of React so Node tests can load them.
export const MAX_SYMBOLS = 10;

/** An entry is SYMBOL or SYMBOL:EXCHANGE; the exchange is required only when a ticker is listed on several venues. */
export function splitEntry(entry: string): { symbol: string; exchange?: string } {
  const [symbol, exchange] = entry.split(':');
  return { symbol, exchange };
}

/** Split user input; nothing is dropped silently: invalid, repeated and excess symbols are reported back. */
export function parseSymbols(raw: string, existing: string[] = []) {
  const symbols = [...existing]; const invalid: string[] = []; const duplicate: string[] = []; const excess: string[] = [];
  for (const value of raw.toUpperCase().split(/[\s,;]+/).filter(Boolean)) {
    if (!/^[A-Z0-9]{1,20}(:[A-Z0-9]{1,20})?$/.test(value)) { invalid.push(value); continue; }
    const { symbol, exchange } = splitEntry(value);
    // The same ticker without an exchange may be the same listing: naming the exchange makes it precise.
    const bare = symbols.indexOf(symbol);
    if (exchange && bare >= 0) symbols[bare] = value;
    else if (symbols.includes(value) || (!exchange && symbols.some(item => splitEntry(item).symbol === symbol))) duplicate.push(value);
    else if (symbols.length >= MAX_SYMBOLS) excess.push(value);
    else symbols.push(value);
  }
  return { symbols, invalid, duplicate, excess };
}

export type ComparedValue = { value: string | null; unit: string; asOfDate: string | null; derived: boolean; sourceCode: string | null; calculationVersion?: string | null; metricState: string; valueText?: string | null; reason?: string | null; periodType?: string | null; periodEnd?: string | null };

/** Why a cell has no number, or null when it has one. A missing value is never 0. */
export function noValue(m?: ComparedValue): { label: string; reason: string } | null {
  if (m?.metricState === 'AVAILABLE' && m.value !== null) return null;
  if (m?.metricState === 'NOT_COMPUTABLE') return { label: 'Không tính được', reason: shortReason(m.reason) || 'Chưa rõ lý do' };
  if (m?.metricState === 'AVAILABLE') return { label: 'NA', reason: m.reason || m.valueText || 'Nguồn không có giá trị' };
  if (m?.metricState === 'AMBIGUOUS') return { label: 'NA', reason: m.reason || 'Có nhiều giá trị cùng ngày, chưa xác định được giá trị đúng' };
  return { label: 'NA', reason: 'Chưa có số liệu' };
}

/** The label already says "Không tính được"; keep only the cause. */
export function shortReason(reason?: string | null): string {
  const cause = (reason ?? '').replace(/^Không tính được:\s*/, '');
  return cause && cause[0].toUpperCase() + cause.slice(1);
}

/** Prefer a number, then a stated reason, then a plain missing row; earlier candidates win a tie. */
export function preferred<T extends ComparedValue>(candidates: (T | undefined)[]): T | undefined {
  const known = candidates.filter((m): m is T => Boolean(m));
  return known.find(m => !noValue(m)) ?? known.find(m => m.metricState !== 'MISSING') ?? known[0];
}

/** Values may be ranked only when date, period, unit, method and source are all known to be the same. */
export function rankable(metrics: (ComparedValue | undefined)[]): { values: number[]; mixed: string[] } {
  const ready = metrics.filter((m): m is ComparedValue => m?.metricState === 'AVAILABLE' && m.value !== null && Number.isFinite(Number(m.value)));
  const differs = (pick: (m: ComparedValue) => unknown) => new Set(ready.map(pick)).size > 1;
  const mixed: string[] = [];
  if (ready.length > 1) {
    if (differs(m => m.asOfDate) || ready.some(m => !m.asOfDate)) mixed.push('ngày');
    if (differs(m => (m.periodType ?? '') + '/' + (m.periodEnd ?? ''))) mixed.push('kỳ');
    if (differs(m => m.unit)) mixed.push('đơn vị');
    if (differs(m => m.derived + '/' + (m.derived ? m.calculationVersion ?? '' : m.sourceCode ?? ''))) mixed.push('phương pháp/nguồn');
  }
  return { values: mixed.length ? [] : ready.map(m => Number(m.value)), mixed };
}
