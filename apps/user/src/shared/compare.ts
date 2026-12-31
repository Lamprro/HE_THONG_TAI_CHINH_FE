// Pure comparison rules, kept free of React so Node tests can load them.
export const MAX_SYMBOLS = 10;

/** Split user input; nothing is dropped silently: invalid, repeated and excess symbols are reported back. */
export function parseSymbols(raw: string, existing: string[] = []) {
  const symbols = [...existing]; const invalid: string[] = []; const duplicate: string[] = []; const excess: string[] = [];
  for (const value of raw.toUpperCase().split(/[\s,;]+/).filter(Boolean)) {
    if (!/^[A-Z0-9]{1,20}$/.test(value)) invalid.push(value);
    else if (symbols.includes(value)) duplicate.push(value);
    else if (symbols.length >= MAX_SYMBOLS) excess.push(value);
    else symbols.push(value);
  }
  return { symbols, invalid, duplicate, excess };
}

export type ComparedValue = { value: string | null; unit: string; asOfDate: string | null; derived: boolean; sourceCode: string | null; calculationVersion?: string | null; metricState: string };

/** Values may be ranked only when date, unit, method and source are all known to be the same. */
export function rankable(metrics: (ComparedValue | undefined)[]): { values: number[]; mixed: string[] } {
  const ready = metrics.filter((m): m is ComparedValue => m?.metricState === 'AVAILABLE' && m.value !== null && Number.isFinite(Number(m.value)));
  const differs = (pick: (m: ComparedValue) => unknown) => new Set(ready.map(pick)).size > 1;
  const mixed: string[] = [];
  if (ready.length > 1) {
    if (differs(m => m.asOfDate) || ready.some(m => !m.asOfDate)) mixed.push('ngày');
    if (differs(m => m.unit)) mixed.push('đơn vị');
    if (differs(m => m.derived + '/' + (m.derived ? m.calculationVersion ?? '' : m.sourceCode ?? ''))) mixed.push('phương pháp/nguồn');
  }
  return { values: mixed.length ? [] : ready.map(m => Number(m.value)), mixed };
}
