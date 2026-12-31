import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SYMBOLS, noValue, parseSymbols, preferred, rankable, shortReason } from '../src/shared/compare.ts';
import { periodLabel, tradingToday, unitLabel } from '../src/shared/format.ts';
import { listingQuote, parseVpsIndex, parseVpsQuote } from '../src/shared/live-parse.ts';
import { computeMacroStats, macroDelta, withMissingPeriods } from '../src/shared/macro-format.ts';
import { mergeSuggestions } from '../src/shared/search.ts';

test('comparison input reports invalid, repeated and excess symbols instead of dropping them', () => {
  assert.deepEqual(parseSymbols('fpt, FPT; a-1 vnm'), { symbols: ['FPT', 'VNM'], invalid: ['A-1'], duplicate: ['FPT'], excess: [] });
  const many = Array.from({ length: MAX_SYMBOLS + 1 }, (_, i) => 'S' + i);
  assert.deepEqual(parseSymbols(many.join(',')).excess, ['S' + MAX_SYMBOLS]);
});

test('comparison entries may name an exchange; one listing is never counted twice', () => {
  assert.deepEqual(parseSymbols('abc:hose, ABC:HNX').symbols, ['ABC:HOSE', 'ABC:HNX']);
  assert.deepEqual(parseSymbols('ABC:HNX', ['FPT', 'ABC']).symbols, ['FPT', 'ABC:HNX']);
  assert.deepEqual(parseSymbols('ABC', ['ABC:HNX']), { symbols: ['ABC:HNX'], invalid: [], duplicate: ['ABC'], excess: [] });
  assert.deepEqual(parseSymbols('ABC: :HNX A:B:C').invalid, ['ABC:', ':HNX', 'A:B:C']);
});

test('a metric without a number states why, and a stated reason beats a plain missing row', () => {
  const missing = { value: null, unit: 'x', asOfDate: null, derived: false, sourceCode: null, metricState: 'MISSING', reason: 'Chưa có số liệu' };
  const failed = { ...missing, derived: true, metricState: 'NOT_COMPUTABLE', reason: 'Không tính được: mẫu số bằng 0' };
  const zero = { ...missing, value: '0', metricState: 'AVAILABLE', reason: null };
  assert.deepEqual(noValue(failed), { label: 'Không tính được', reason: 'Mẫu số bằng 0' });
  assert.deepEqual(noValue(missing), { label: 'NA', reason: 'Chưa có số liệu' });
  assert.deepEqual(noValue(undefined), { label: 'NA', reason: 'Chưa có số liệu' });
  assert.match(noValue({ ...missing, metricState: 'AMBIGUOUS', reason: null }).reason, /nhiều giá trị cùng ngày/);
  assert.equal(noValue(zero), null);
  assert.equal(preferred([missing, failed]), failed);
  assert.equal(preferred([failed, zero]), zero);
  assert.equal(shortReason(null), '');
});

test('the period is shown when known, otherwise the as-of date', () => {
  assert.equal(periodLabel({ periodType: 'Q2', periodEnd: '2026-06-30', asOfDate: '2026-06-30' }), 'Q2 · 30/6/2026');
  assert.equal(periodLabel({ periodType: null, periodEnd: null, asOfDate: '2026-12-14' }), '14/12/2026');
});

test('metrics are ranked only when date, unit, method and source are the same', () => {
  const base = { value: '1', unit: 'x', asOfDate: '2026-09-30', derived: false, sourceCode: 'A', metricState: 'AVAILABLE' };
  assert.deepEqual(rankable([base, { ...base, value: '2' }]), { values: [1, 2], mixed: [] });
  assert.deepEqual(rankable([base, { ...base, asOfDate: '2026-06-30' }]), { values: [], mixed: ['ngày'] });
  assert.deepEqual(rankable([{ ...base, periodType: 'Q2', periodEnd: '2026-06-30' }, { ...base, periodType: 'FY', periodEnd: '2026-06-30' }]).mixed, ['kỳ']);
  assert.deepEqual(rankable([base, { ...base, unit: '%' }]).mixed, ['đơn vị']);
  assert.deepEqual(rankable([base, { ...base, sourceCode: 'B' }]).mixed, ['phương pháp/nguồn']);
  assert.deepEqual(rankable([base, { ...base, derived: true, calculationVersion: 'v1' }]).mixed, ['phương pháp/nguồn']);
  assert.deepEqual(rankable([base, undefined, { ...base, value: null, metricState: 'MISSING' }]).values, [1]);
});

test('unit and scale are stated, unknown is never guessed', () => {
  assert.equal(unitLabel('VND', '1'), 'VND');
  assert.equal(unitLabel('VND', '1000'), 'VND · hệ số ×1.000');
  assert.equal(unitLabel(null, null), 'chưa rõ đơn vị · chưa rõ hệ số');
});

test('a feed zero is a missing price, and a quote stays on its own exchange', () => {
  const quote = parseVpsQuote({ sym: 'ABC', marketId: 'STO', r: 0, c: 0, f: 0, lastPrice: 41.2, openPrice: 0, highPrice: 0, lowPrice: 0, avePrice: 0, lot: 0 });
  assert.deepEqual([quote.reference, quote.ceiling, quote.floor, quote.open, quote.high, quote.low, quote.average], Array(7).fill(null));
  assert.equal(listingQuote({ ABC: quote }, { symbol: 'ABC', exchange: 'HOSE' }), quote);
  assert.equal(listingQuote({ ABC: quote }, { symbol: 'ABC', exchange: 'HNX' }), undefined);
  assert.equal(parseVpsIndex({ mc: '10', cIndex: 1300, oIndex: 0, ot: '' }).reference, null);
});

test('macro change keeps its unit and gives no direction to an unchanged value', () => {
  assert.equal(macroDelta(0, '%'), '0,0%');
  assert.match(macroDelta(-0.5, '%'), /^▼ -0,5%$/);
  assert.match(macroDelta(120, 'VND_PER_USD'), /^▲ \+120 VND_PER_USD$/);
});

test('a missing macro period stays visible and is never compared across', () => {
  const rows = withMissingPeriods([{ date: '2022-12-31', value: '10' }, { date: '2023-12-31', value: '0' }, { date: '2025-12-31', value: '30' }], 'YEARLY');
  assert.deepEqual(rows.map(row => [row.date.slice(0, 4), row.value]), [['2022', '10'], ['2023', '0'], ['2024', null], ['2025', '30']]);
  const stats = computeMacroStats(rows);
  assert.deepEqual([stats.delta, stats.min.date, stats.avg], [null, '2023-12-31', 40 / 3]);
  const quarters = withMissingPeriods([{ date: '2025-09-30', value: '1' }, { date: '2026-03-31', value: '2' }], 'QUARTERLY');
  assert.deepEqual(quarters.map(row => row.date.slice(0, 7)), ['2025-09', '2025-12', '2026-03']);
});

test('search keeps the same ticker on two exchanges; the business day follows Vietnam', () => {
  const found = mergeSuggestions('ABC', [{ symbol: 'ABC', exchange: 'HOSE' }], { HNX: ['ABC'], HOSE: ['ABC'] });
  assert.deepEqual(found.map(row => row.exchange), ['HOSE', 'HNX']);
  assert.equal(tradingToday(new Date('2026-11-30T17:00:00Z')), '2026-12-01');
});
