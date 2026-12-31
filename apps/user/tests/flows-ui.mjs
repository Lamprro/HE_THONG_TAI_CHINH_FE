// Intercepted user journeys. FE_FIXTURE_DIST: build with VITE_LIVE_FEED=off.
// FE_FIXTURE_DIST_LIVE (optional): build with the live feed on; every provider call is mocked here as well.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '../../admin/node_modules/playwright');
const api = 'http://127.0.0.1:59999';
const shots = process.env.FE_SHOTS;
const failures = [];
let label = '';
/** Each journey is independent; all are reported before the run fails. */
async function check(title, run) {
  const name = title + label;
  try { await run(); console.log('  ok ' + name); }
  catch (error) { failures.push(name + ' | ' + String(error.message).slice(0, 400)); console.log('  FAIL ' + name + ': ' + String(error.message).split('\n').slice(0, 6).join(' | ')); }
}
async function serve(root) {
  const server = createServer(async (req, res) => {
    const file = resolve(root, '.' + (req.url === '/' ? '/index.html' : req.url.split('?')[0]));
    if (!file.startsWith(root + sep)) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream');
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { origin: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(r => server.close(r)) };
}

const meta = { notes: [], generatedAt: '2026-12-01T00:00:00Z', timezone: 'Asia/Ho_Chi_Minh' };
const security = (id, symbol, exchange, companyName, industryName = null) => ({ id, symbol, exchange, companyName, industryName, currency: 'VND', companyId: 'c-' + id, company: {} });
const listings = [
  security('s1', 'FPT', 'HOSE', 'Công ty Cổ phần FPT', 'Công nghệ'),
  security('s2', 'ABC', 'HOSE', 'ABC Sài Gòn', 'Thép'),
  security('s3', 'ABC', 'HNX', 'ABC Hà Nội'),
  security('s4', 'VNM', 'HOSE', 'Sữa Việt Nam', 'Thực phẩm'),
  ...Array.from({ length: 51 }, (_, i) => security('p' + i, 'PRE' + String(i).padStart(2, '0'), 'HOSE', 'Tiền tố ' + i, 'Khác')),
];
const marketRow = (symbol, exchange, close, extra = {}) => ({ symbol, exchange, companyName: listings.find(l => l.symbol === symbol && l.exchange === exchange)?.companyName, close, changePercent: '1.5', volume: '1000', tradingDate: '2026-11-30', currency: 'VND', sourceCode: 'FIXTURE_SOURCE', onLatestStoredSession: true, ...extra });
const day = offset => new Date(Date.now() + 7 * 3_600_000 - offset * 86_400_000).toISOString().slice(0, 10);
const midnightVn = iso => new Date(iso + 'T00:00:00+07:00').toISOString();
// Trading days only: weekends and one weekday holiday are absent, one session has no close.
const isWeekday = iso => ![0, 6].includes(new Date(iso + 'T00:00:00Z').getUTCDay());
const sessions = Array.from({ length: 168 }, (_, i) => 167 - i).filter(o => isWeekday(day(o)));
const holiday = day(sessions.splice(-8, 1)[0]), missingClose = sessions.at(-3);
const prices = sessions.map(o => ({ id: 'price-' + o, close: o === missingClose ? null : String(90000 + o), open: String(89500 + o), high: String(91000 + o), low: String(89000 + o), volume: String(1000 + o), timestamp: midnightVn(day(o)), tradingDate: day(o), sourceCode: 'FIXTURE_SOURCE', currency: 'VND', priceBasis: 'UNADJUSTED' }));
const foreign = Array.from({ length: 150 }, (_, i) => ({ id: 'f' + i, tradingDate: day(170 - i), buyVolume: '1600', sellVolume: i === 149 ? null : '1000', volumeUnit: 'SHARES', buyValue: '80000000', sellValue: i === 149 ? null : '50000000', valueUnit: 'VND', sourceCode: 'FIXTURE_SOURCE' }));
// ROE has a definition but no calculator and no rows, as in the real catalogue.
const definitions = [['PRICE_TO_EARNINGS', 'P/E', 'x'], ['PRICE_TO_BOOK', 'P/B', 'x'], ['EPS_TR', 'EPS trailing', 'VND'], ['ROAE_TR_AVG5Q', 'ROAE trailing average 5 quarters', '%'], ['ROAA_TR_AVG5Q', 'ROAA trailing average 5 quarters', '%'],
  ['GROSS_MARGIN', 'Biên lợi nhuận gộp', '%'], ['NET_MARGIN', 'Biên lợi nhuận ròng', '%'], ['LIABILITIES_TO_EQUITY', 'Liabilities to equity', 'x'], ['DIVIDEND_YIELD', 'Dividend yield', '%'],
  ['REVENUE_GROWTH_YOY', 'Revenue Growth YoY', '%'], ['NET_INCOME_GROWTH_YOY', 'Net Income Growth YoY', '%'], ['ROE', 'Return on Equity', '%']].map(([code, name, unit]) => ({ code, name, unit }));
const metric = (metricCode, value, asOfDate = '2026-09-30', extra = {}) => ({ metricCode, value, valueText: null, unit: definitions.find(d => d.code === metricCode).unit, asOfDate, derived: false, sourceCode: 'FIXTURE_SOURCE', metricState: 'AVAILABLE', periodType: null, periodEnd: null, reason: null, ...extra });
const calculated = (code, value, periodType, periodEnd, reason = null) => metric(code, value, periodEnd, { derived: true, sourceCode: null, calculationVersion: 'historical-actual-ratios-v1', periodType, periodEnd, reason, valueText: reason, metricState: value === null ? 'NOT_COMPUTABLE' : 'AVAILABLE' });
const absentMetric = code => metric(code, null, null, { sourceCode: null, metricState: 'MISSING', reason: 'Chưa có số liệu' });
const compared = {
  'FPT:HOSE': [metric('PRICE_TO_EARNINGS', '10'), metric('PRICE_TO_BOOK', '2'), metric('ROAE_TR_AVG5Q', '21.5'), calculated('NET_MARGIN', '12.5', 'Q2', '2026-06-30'), calculated('GROSS_MARGIN', '30', 'Q2', '2026-06-30'), calculated('LIABILITIES_TO_EQUITY', '1.2', 'Q2', '2026-06-30'), calculated('REVENUE_GROWTH_YOY', null, 'Q2', '2026-06-30', 'Không tính được: thiếu số liệu cùng kỳ năm trước')],
  'VNM:HOSE': [metric('PRICE_TO_EARNINGS', '20'), metric('PRICE_TO_BOOK', '1', '2026-06-30'), calculated('NET_MARGIN', '9.5', 'Q2', '2026-06-30'), calculated('GROSS_MARGIN', '40', 'Q1', '2026-03-31'), calculated('LIABILITIES_TO_EQUITY', null, 'Q2', '2026-06-30', 'Không tính được: mẫu số bằng 0')],
  'ABC:HOSE': [metric('PRICE_TO_EARNINGS', '5')], 'ABC:HNX': [metric('PRICE_TO_EARNINGS', '7')],
};
const series = [
  { id: 'm1', code: 'VN_GDP_REAL_GROWTH_YOY', name: 'GDP growth', frequency: 'YEARLY', unit: '%', trend: [{ date: '2024-12-31', value: '7' }, { date: '2025-12-31', value: '7' }] },
  { id: 'm2', code: 'VN_USD_VND_MONTH_AVG', name: 'USD/VND', frequency: 'MONTHLY', unit: 'VND_PER_USD', trend: [] },
  { id: 'm3', code: 'VN_UNEMPLOYMENT_ILO_ESTIMATE', name: 'Unemployment', frequency: 'YEARLY', unit: '%', trend: [] },
  { id: 'm4', code: 'FIXTURE_CPI', name: 'CPI fixture', frequency: 'QUARTERLY', unit: 'INDEX', trend: [] },
];
const observations = {
  m1: [['2010-12-31', '3'], ['2023-12-31', '5'], ['2024-12-31', '7'], ['2025-12-31', '7']],
  m2: Array.from({ length: 555 }, (_, i) => { const d = new Date(Date.UTC(1980, i + 1, 0)); return [d.toISOString().slice(0, 10), i === 554 ? '26543' : '25000']; }),
  m3: [], m4: [['2026-03-31', '2'], ['2026-06-30', '4']],
};
const observed = (id, unit) => observations[id].map(([date, value], i) => ({ id: id + i, date, value, valueText: null, unit, sourceCode: id === 'm4' ? 'FIXTURE_CPI_SOURCE' : 'FIXTURE_MACRO', storedAt: '2026-11-01T00:00:00Z' }));
const statementRow = { id: 'st1', statementType: 'INCOME_STATEMENT', fiscalYear: 2026, periodType: 'Q3', reportScope: 'CONSOLIDATED', periodBasis: 'STANDALONE_QUARTER', currency: 'VND', unitScale: '1000', sourceCode: 'FIXTURE_SOURCE', publishedAt: null, revision: 2 };
const cell = value => ({ value, statementId: 'st1', sourceCode: 'FIXTURE_SOURCE', publishedAt: null });
const quarters = { periods: [['q2', 'Q2'], ['q3', 'Q3']].map(([id, periodType]) => ({ id, fiscalYear: 2026, periodType, periodEnd: '2026-09-30' })), missingCodes: [], series: [
  { code: 'NET_SALES', name: 'Doanh thu thuần', unit: 'VND', scope: 'CONSOLIDATED', basis: 'STANDALONE_QUARTER', currency: 'VND', unitScale: '1000', values: { q2: cell('5000000000'), q3: cell(null) } },
  { code: 'NET_SALES', name: 'Doanh thu thuần', unit: null, scope: 'CONSOLIDATED', basis: 'STANDALONE_QUARTER', currency: null, unitScale: null, values: { q3: cell('77') } }] };
const annual = { periods: [{ id: 'y1', fiscalYear: 2025, periodType: 'FY', periodEnd: '2025-12-31' }], missingCodes: [], series: [
  { code: 'NET_SALES', name: 'Doanh thu thuần', unit: 'VND', scope: 'CONSOLIDATED', basis: 'ANNUAL', currency: 'VND', unitScale: '1', values: { y1: cell('123456789') } }] };

const balance = { periods: quarters.periods, missingCodes: [], series: [{ code: 'TOTAL_ASSETS', name: 'Tổng tài sản', unit: 'VND', scope: 'CONSOLIDATED', basis: 'POINT_IN_TIME', currency: 'VND', unitScale: '1', values: { q2: cell('7000000000'), q3: cell('8000000000') } }] };
const financials = (type, period) => {
  const matrix = period === 'FY' ? annual : type === 'BALANCE_SHEET' ? balance : quarters;
  return { statementType: type, ...matrix, periods: matrix.periods.filter(p => ['QUARTER', 'FY', p.periodType].includes(period)) };
};
const references = [{ id: 'r1', observedAt: '2026-11-01T00:00:00Z', industryName: null, outstandingShares: null, listingStatus: 'LISTED', sourceCode: 'SOURCE_A' },
  ...Array.from({ length: 11 }, (_, i) => ({ id: 'r' + (i + 2), observedAt: `2026-10-${String(20 - i).padStart(2, '0')}T00:00:00Z`, industryName: 'Công nghệ', outstandingShares: String(1000 + i), listingStatus: 'LISTED', sourceCode: 'SOURCE_B' }))];
const articles = [
  { id: 'n1', title: 'Tin chỉ có liên kết', sapo: null, url: 'https://example.com/a', publishedAt: '2026-11-30T17:30:00Z', sourceName: 'Fixture News', hasContent: false, contentText: null, companies: [{ companyId: 'c-s1', symbol: 'FPT', exchange: 'HOSE', companyName: 'Công ty Cổ phần FPT', associationType: 'SOURCE_JOB' }] },
  { id: 'n2', title: 'Tin có toàn văn', sapo: 'Tóm tắt của nguồn', url: 'https://example.com/b', publishedAt: '2026-11-29T03:00:00Z', sourceName: 'Fixture News', hasContent: true, contentText: 'Nội dung bài fixture', companies: [] }];
const initial = { down: false, slowMacro: false, availability: 'UNAVAILABLE', meStatus: 200, mergeStatus: 409, mergeMessage: '', loginCalls: 0 };
const state = { ...initial };
const seen = { writes: [], gets: [], providers: [] };
let guest = [];
function pageOf(url, items) {
  const size = Number(url.searchParams.get('size') || 20), page = Number(url.searchParams.get('page') || 0);
  return { items: items.slice(page * size, page * size + size), page, size, total: items.length, hasNext: (page + 1) * size < items.length, meta };
}
async function handler(route, origin, feed) {
  const request = route.request(), url = new URL(request.url()), method = request.method();
  if (url.origin === origin) return route.continue();
  const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS' };
  const reply = (json, status = 200) => route.fulfill({ status, json, headers }).catch(() => {});
  if (url.origin !== api) { seen.providers.push(url.href); return feed ? feed(url, reply, route) : route.abort(); }
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
  const path = url.pathname.replace('/api/v1', ''), q = url.searchParams, data = value => reply({ data: value, meta });
  if (method === 'GET') seen.gets.push(path + url.search);
  else seen.writes.push(method + ' ' + path);
  if (path === '/api/auth/login') {
    state.loginCalls++;
    await new Promise(r => setTimeout(r, 300));
    return reply({ accessToken: 'fixture.jwt', user: { authenticated: true, username: 'fixture-user', email: null, authorities: ['ROLE_USER'] } });
  }
  if (path === '/api/auth/me') return state.meStatus === 200 ? reply({ authenticated: true, username: 'fixture-user', email: null, authorities: ['ROLE_USER'] }) : reply({ message: 'x' }, state.meStatus);
  if (path === '/watchlist/merge') return state.mergeStatus === 200 ? reply({ mode: 'ACCOUNT', ttlDays: null, items: guest }) : reply({ message: state.mergeMessage }, state.mergeStatus);
  if (path === '/watchlist') { const account = Boolean(request.headers().authorization); return reply({ mode: account ? 'ACCOUNT' : 'GUEST', ttlDays: account ? null : 7, items: guest }); }
  if (state.down) return reply({ message: 'down' }, 503);
  if (path === '/market/overview') return data({ latestStoredTradingDate: '2026-11-30', breadth: { rising: 1, falling: 0, unchanged: 0, missingPrice: 0, olderSession: 0 },
    indices: [{ code: 'VNINDEX', name: 'VN-Index', close: '1234.5', tradingDate: '2026-11-30' }],
    securities: [marketRow('FPT', 'HOSE', '92000'), marketRow('ABC', 'HOSE', '40000'), marketRow('ABC', 'HNX', '15000'), marketRow('VNM', 'HOSE', null, { changePercent: null, tradingDate: null, sourceCode: null })] });
  if (path === '/market/filters') return data({ exchanges: [{ exchange: 'HOSE', count: '3' }], industries: [], metricOrigins: [] });
  if (path === '/market/screener') {
    if (q.get('search') === 'NONE') return reply(pageOf(url, []));
    const code = q.get('metric');
    if (code === 'ROAE_TR_AVG5Q') return reply(pageOf(url, listings.filter(l => l.exchange === 'HOSE' && l.symbol.startsWith('PRE')).slice(0, 30).map((l, i) => ({ ...l, ...metric(code, String(50 - i)), candidateCount: '1' }))));
    const rows = [metric(code, '0'), absentMetric(code), calculated(code, null, 'Q2', '2026-06-30', 'Không tính được: mẫu số bằng 0')];
    return reply(pageOf(url, ['FPT', 'VNM', 'PRE00'].map((symbol, i) => ({ ...listings.find(l => l.symbol === symbol), ...rows[i], candidateCount: i === 1 ? null : '1' }))));
  }
  if (path === '/metrics') return reply(pageOf(url, definitions));
  if (path === '/securities/compare') {
    const found = q.get('symbols').split(',').map(entry => { const [symbol, exchange = q.get('exchange')] = entry.split(':'); return listings.filter(l => l.symbol === symbol && (!exchange || l.exchange === exchange)); });
    if (found.some(rows => !rows.length)) return reply({ message: 'Security not found' }, 404);
    if (found.some(rows => rows.length > 1)) return reply({ message: 'Security is ambiguous; specify exchange' }, 409);
    const codes = q.get('codes').split(','), derived = q.get('origin') === 'DERIVED';
    const row = (listing, code) => (compared[listing.symbol + ':' + listing.exchange] || []).find(m => m.metricCode === code && m.derived === derived) || absentMetric(code);
    const known = definitions.filter(d => codes.includes(d.code));
    return data({ asOf: q.get('asOf') || day(0), origin: q.get('origin'), unknownCodes: codes.filter(c => !known.some(d => d.code === c)), definitions: known, securities: found.map(([l]) => ({ ...l, metrics: known.map(d => row(l, d.code)) })) });
  }
  if (path === '/securities') { const term = (q.get('search') || '').toUpperCase(); return reply(pageOf(url, listings.filter(l => (!term || l.symbol.includes(term) || l.companyName.toUpperCase().includes(term)) && (!q.get('exchange') || l.exchange === q.get('exchange'))))); }
  if (path.startsWith('/indices/') && path.endsWith('/members')) return reply(pageOf(url, [{ symbol: 'ABC', exchange: 'HNX', companyName: 'ABC Hà Nội', effectiveFrom: '2026-08-03' }, { symbol: 'FPT', exchange: 'HOSE', companyName: 'Công ty Cổ phần FPT', effectiveFrom: '2026-08-03' }]));
  if (path.startsWith('/indices/')) return reply(pageOf(url, prices.map(p => ({ ...p, open: '1200', high: '1300', low: '1100', close: '1234.5' }))));
  if (path === '/macro/series') return reply(pageOf(url, series));
  if (path.startsWith('/macro/series/')) {
    const id = path.split('/')[3];
    if (state.slowMacro && id === 'm2') await new Promise(r => setTimeout(r, 900));
    return reply(pageOf(url, observed(id, series.find(s => s.id === id).unit).filter(o => o.date >= q.get('from') && o.date <= q.get('to'))));
  }
  if (path === '/news') return reply(pageOf(url, articles.filter(a => !q.get('symbol') || a.companies.some(c => c.symbol === q.get('symbol') && c.exchange === q.get('exchange')))));
  if (path === '/news/n1' || path === '/news/n2') return data(articles.find(a => path.endsWith(a.id)));
  if (path === '/news/n1/analysis') return data([]);
  if (path === '/news/n2/analysis') return data([{ task: 'NEWS_SUMMARY', qualityStatus: 'VALID', createdAt: '2026-11-30T17:30:00Z', data: { overview: 'Tổng quan fixture', sections: [] } }]);
  if (path === '/companies') return reply(pageOf(url, []));
  const [, , symbol, section, id, tail] = path.split('/');
  if (path.startsWith('/securities/')) {
    const matches = listings.filter(l => l.symbol === symbol && (!q.get('exchange') || l.exchange === q.get('exchange')));
    if (!matches.length) return reply({ message: 'Security not found' }, 404);
    if (matches.length > 1) return reply({ message: 'Security is ambiguous; specify exchange' }, 409);
    if (!section) return data(matches[0]);
    if (section === 'quote') { const row = [['FPT', 'HOSE', '92000'], ['ABC', 'HNX', '15000'], ['ABC', 'HOSE', '40000']].find(r => r[0] === symbol && r[1] === matches[0].exchange); return data({ security: matches[0], daily: row ? { ...prices.at(-1), close: row[2] } : null, snapshot: null }); }
    if (section === 'prices') return tail ? data({ priceId: id, sourceUrl: null, versionStatus: 'ACTIVATED' }) : reply(pageOf(url, prices.filter(p => p.tradingDate >= q.get('from') && p.tradingDate <= q.get('to'))));
    if (section === 'foreign-trades') return reply(pageOf(url, foreign.filter(f => f.tradingDate >= q.get('from'))));
    if (section === 'reference-observations') return reply(pageOf(url, references));
    if (section === 'data-status') return data({ security: matches[0], prices: { count: '0' }, statements: { count: '0' }, metrics: { count: '0' }, news: { count: '0' }, availability: state.availability, limitations: [], pointInTimeCertified: false });
    if (section === 'statement-items') return reply(pageOf(url, [q.get('type') === 'BALANCE_SHEET' ? { code: 'TOTAL_ASSETS', name: 'Tổng tài sản', unit: 'VND' } : { code: 'NET_SALES', name: 'Doanh thu thuần', unit: 'VND' }]));
    if (section === 'financials') return data(financials(q.get('type'), q.get('period') || 'QUARTER'));
    if (section === 'periods') return data([{ id: 'q3', fiscalYear: 2026, periodType: 'Q3', reportCount: 1 }]);
    if (section === 'statements') return tail ? data({ statementId: id, versionStatus: 'ACTIVATED', revision: 2 }) : id ? data({ ...statementRow, items: [{ code: 'NET_SALES', name: 'Doanh thu thuần', value: null, unit: null }, { code: 'ZERO_ITEM', name: 'Chỉ tiêu bằng không', value: '0', unit: 'VND' }] }) : reply(pageOf(url, [statementRow]));
    if (section === 'metrics') return reply(pageOf(url, [calculated('LIABILITIES_TO_EQUITY', null, 'Q2', '2026-06-30', 'Không tính được: mẫu số bằng 0'), metric('PRICE_TO_EARNINGS', '16.5', '2026-12-14')].map((m, i) => ({ ...m, id: 'x' + i, code: m.metricCode, name: definitions.find(d => d.code === m.metricCode).name, qualityStatus: 'WARNING' }))));
    if (section === 'forecasts') return data([]);
    if (section === 'local-ai-forecasts') return reply(pageOf(url, symbol === 'FPT' ? [{ packageVersion: 'market-suite-v2', cutoff: '2026-09-30', issuedAt: '2026-10-05T02:00:00Z', metrics: [{ task: 'direction_h1', period: '2026Q4', direction: 'NOT_UP', score: '0.0' }, { task: 'direction_h2', period: '2027Q1', direction: 'UP' }, { task: 'direction_h4', period: '2027Q3', direction: 'UP', score: '0.6569767441860465' }, { task: 'return_h1', period: '2026Q4', fraction: null }, { task: 'new_task', period: '2026Q4', fraction: '0.02' }] }] : []));
  }
  return reply({ message: 'Unhandled fixture ' + path }, 404);
}

const overflow = page => page.evaluate(() => {
    // Content may be clipped or scrolled inside a container, so check the boxes and not only the document width.
    const scrolls = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (p.tagName !== 'MAIN' && /auto|scroll/.test(getComputedStyle(p).overflowX) && p.clientWidth <= innerWidth) return true; return false; };
    const outside = [...document.querySelectorAll('main *')].find(el => el.checkVisibility() && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('svg') && !scrolls(el));
    return outside ? ' ' + outside.tagName + '.' + outside.className : document.documentElement.scrollWidth > innerWidth ? ' document' : '';
  });
async function open(browser, server, viewport, feed) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /unique "key"|same key/.test(m.text())) errors.push(m.text()); });
  await ctx.route('**/*', route => handler(route, server.origin, feed));
  const go = async hash => { await page.goto('about:blank'); await page.goto(server.origin + '/#' + hash); await page.locator('main').waitFor(); };
  const text = selector => page.locator(selector).innerText();
  return { ctx, page, errors, go, text };
}

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const stored = await serve(resolve(process.env.FE_FIXTURE_DIST || 'dist'));
try {
  console.log('Stored-data build (live feed off)');
  for (const width of [1280, 360]) {
    console.log(`Journeys at ${width}px`);
    label = ` @${width}`; Object.assign(state, initial); guest = [];
    const { page, errors, go, text, ctx } = await open(browser, stored, { width, height: 900 });
    const main = page.locator('main');
    const panel = title => page.locator('section.panel').filter({ has: page.getByRole('heading', { name: title }) });

    await check('U01 search: name, exact ticker, paging without loss, empty', async () => {
      await go('/market');
      const box = page.getByRole('combobox', { name: 'Tìm kiếm toàn cục' });
      await box.fill('Công ty Cổ phần FPT');
      await page.getByRole('option').filter({ hasText: 'FPT' }).waitFor();
      assert.match(await page.getByRole('option').first().innerText(), /FPT\s*HOSE\s*Công ty Cổ phần FPT/);
      assert.ok(await box.getAttribute('aria-activedescendant'));
      await box.press('Enter');
      await page.waitForURL(/security\/FPT\?exchange=HOSE/);
      await go('/securities?search=PRE');
      const found = [];
      for (let n = 1; n <= 3; n++) {
        await page.getByText(`Trang ${n} · 51 bản ghi`).waitFor();
        await main.locator('tbody tr').first().waitFor();
        found.push(...await main.locator('tbody a.ticker').allInnerTexts());
        if (n < 3) await page.getByRole('button', { name: 'Trang sau' }).click();
      }
      assert.equal(found.length, 51); assert.equal(new Set(found).size, 51);
      await go('/securities?search=ZZ-NOT-FOUND');
      await page.getByText('Chưa có dữ liệu trong phạm vi đã chọn').waitFor();
      await page.getByLabel('Tìm mã hoặc tên công ty').fill('');
      await main.getByRole('button', { name: 'Tìm kiếm' }).click();
      await page.getByText('Trang 1 · 55 bản ghi').waitFor();
    });

    await check('U02 same ticker on two exchanges: Enter never guesses, each profile keeps its identity', async () => {
      await go('/market');
      const box = page.getByRole('combobox', { name: 'Tìm kiếm toàn cục' });
      await box.fill('ABC');
      await page.getByRole('option').nth(1).waitFor();
      await box.press('Enter');
      await page.waitForURL(/securities\?search=ABC/);
      await go('/security/ABC');
      await page.getByRole('heading', { name: 'Chọn sàn niêm yết' }).waitFor();
      await page.getByRole('link', { name: /ABC · HNX/ }).click();
      await page.locator('.security-title h1').filter({ hasText: 'ABC' }).waitFor();
      await page.getByText('15.000 VND').waitFor();
      assert.match(await text('.security-title'), /Ngành: chưa có dữ liệu/);
      assert.match(await text('.security-title h1'), /ABC\s+HNX/);
      await go('/security/ABC?exchange=HOSE');
      await page.getByText('40.000 VND').waitFor();
      assert.match(await text('.security-title'), /ABC\s+HOSE[\s\S]*ABC Sài Gòn · Thép/);
      assert.match(await text('.quote'), /Giá đã lưu · \d+\/\d+\/\d{4}[\s\S]*FIXTURE_SOURCE/);
    });

    await check('U02 unknown symbol says not found; unavailable data is not called complete', async () => {
      await go('/security/ZZZ?exchange=HOSE');
      await page.getByText('Mã ZZZ chưa có trong hệ thống dữ liệu').waitFor();
      await go('/security/FPT?exchange=HOSE');
      await page.locator('.status-banner .status-chip').waitFor();
      assert.equal(await text('.status-banner .status-chip'), 'Chưa có dữ liệu');
      await page.getByRole('button', { name: 'Hồ sơ' }).click();
      await page.locator('.profile').getByText('Công nghệ').waitFor();
    });

    await check('X05 reference observations: source and date per row, missing says so, sources not merged, paging', async () => {
      await go('/security/FPT?exchange=HOSE&tab=profile');
      const rows = panel('Lịch sử niêm yết').locator('tbody tr');
      await rows.nth(9).waitFor();
      assert.deepEqual(await rows.nth(0).locator('td').allInnerTexts(), ['1/11/2026', 'LISTED', 'Chưa có', 'Chưa có', 'Chưa có', 'Chưa có', 'SOURCE_A']);
      assert.deepEqual(await rows.nth(1).locator('td').allInnerTexts(), ['20/10/2026', 'LISTED', 'Chưa có', 'Chưa có', '1.000', 'Công nghệ', 'SOURCE_B']);
      const dates = await rows.locator('td:first-child').allInnerTexts();
      await panel('Lịch sử niêm yết').getByRole('button', { name: 'Trang sau' }).click();
      await page.getByText('Trang 2 · 12 bản ghi').waitFor();
      await page.waitForFunction(() => [...document.querySelectorAll('tbody tr')].length === 2);
      dates.push(...await rows.locator('td:first-child').allInnerTexts());
      assert.equal(new Set(dates).size, 12);
      assert.ok(seen.gets.some(g => g.startsWith('/securities/FPT/reference-observations') && g.includes('exchange=HOSE') && g.includes('page=1')));
    });

    await check('U03 statements: period kinds not mixed, scale/unknown unit stated, null is not 0, lineage opens', async () => {
      await go('/security/FPT?exchange=HOSE&tab=financials');
      const matrix = page.locator('table.matrix');
      await matrix.waitFor();
      assert.deepEqual(await matrix.locator('thead th').allInnerTexts(), ['Chỉ tiêu', 'Q2/2026', 'Q3/2026']);
      assert.match(await matrix.innerText(), /VND · hệ số ×1\.000/);
      assert.match(await matrix.innerText(), /chưa rõ đơn vị · chưa rõ hệ số/);
      assert.equal((await matrix.innerText()).includes('5,00 tỷ'), false, 'scaled value must not be shown as plain VND');
      await page.getByLabel('Kỳ ma trận').selectOption('FY');
      await page.getByRole('columnheader', { name: 'FY/2025' }).waitFor();
      assert.deepEqual(await matrix.locator('thead th').allInnerTexts(), ['Chỉ tiêu', 'FY/2025']);
      await page.getByRole('button', { name: 'Xem chỉ tiêu' }).click();
      const row = page.getByRole('row').filter({ hasText: 'Chưa rõ đơn vị' });
      assert.match(await row.innerText(), /—/);
      assert.match(await page.getByRole('row').filter({ hasText: 'Chỉ tiêu bằng không' }).innerText(), /\t0\tVND/);
      await page.getByText(/nguồn FIXTURE_SOURCE · công bố chưa rõ ngày · bản số 2/).waitFor();
      await page.getByRole('button', { name: 'Nguồn báo cáo' }).click();
      await page.getByRole('dialog', { name: 'Nguồn dữ liệu' }).getByText('ACTIVATED').waitFor();
    });

    await check('U03 statement type and one period: only that selection, with unit, source and version', async () => {
      await go('/security/FPT?exchange=HOSE&tab=financials');
      const matrix = page.locator('table.matrix');
      await matrix.waitFor();
      await page.getByLabel('Loại báo cáo ma trận').selectOption('BALANCE_SHEET');
      await matrix.getByText('Tổng tài sản').waitFor();
      assert.equal(await matrix.getByText('Doanh thu thuần').count(), 0);
      await page.getByLabel('Kỳ ma trận').selectOption('Q2');
      await matrix.getByRole('columnheader', { name: 'Q3/2026' }).waitFor({ state: 'detached' });
      assert.deepEqual(await matrix.locator('thead th').allInnerTexts(), ['Chỉ tiêu', 'Q2/2026']);
      assert.match(await matrix.innerText(), /VND · Hợp nhất · tại thời điểm\s+7,00 tỷ/);
      assert.ok(seen.gets.some(g => /\/financials\?/.test(g) && g.includes('type=BALANCE_SHEET') && g.includes('period=Q2')));
      await matrix.locator('.cell-link').click();
      const lineage = page.getByRole('dialog', { name: 'Nguồn dữ liệu' });
      await lineage.getByText('ACTIVATED').waitFor();
      assert.match(await lineage.innerText(), /revision\s+2/i);
    });

    await check('U04 null ratio carries its reason, not 0/NaN; provider date shown without a period', async () => {
      await go('/security/FPT?exchange=HOSE&tab=metrics');
      const failed = main.locator('tbody tr').filter({ hasText: 'LIABILITIES_TO_EQUITY' });
      await failed.waitFor();
      assert.match(await failed.innerText(), /Không tính được\s+Mẫu số bằng 0[\s\S]*30\/6\/2026\s+Q2/);
      assert.match(await main.locator('tbody tr').filter({ hasText: 'PRICE_TO_EARNINGS' }).innerText(), /16,5[\s\S]*14\/12\/2026\s+Nguồn không nêu kỳ[\s\S]*FIXTURE_SOURCE/);
      await go('/security/FPT?exchange=HOSE');
      const tile = name => page.locator('.metric-tile').filter({ hasText: name });
      await tile('Revenue Growth YoY').waitFor();
      assert.match(await tile('Revenue Growth YoY').innerText(), /Không tính được\s+Thiếu số liệu cùng kỳ năm trước\s+Q2 · 30\/6\/2026 · Java tính/);
      assert.match(await tile('ROAE trailing average 5 quarters').innerText(), /21,5\s*%\s+30\/9\/2026 · FIXTURE_SOURCE/);
      assert.match(await main.innerText(), /Chưa có số liệu: .*Dividend yield/);
      const asked = seen.gets.filter(g => g.startsWith('/securities/compare')).at(-1);
      for (const code of ['EPS', 'BVPS', 'ROE', 'ROA', 'DEBT_TO_EQUITY', 'PE', 'PB']) assert.equal(new URL(api + asked).searchParams.get('codes').split(',').includes(code), false, code + ' has no data');
      assert.doesNotMatch(await main.innerText(), /NaN|Infinity|undefined/);
      await page.locator('.bar-col').first().waitFor();
      assert.equal(await page.locator('.bar-col').filter({ hasText: 'Q3/26' }).first().locator('.bar').count(), 0, 'a missing quarter has no bar');
    });

    await check('U05 stored price: whole range ascending, VND label, missing close stated', async () => {
      await go('/security/FPT?exchange=HOSE&tab=chart');
      const box = panel('Giá đóng cửa đã lưu trong hệ thống');
      await box.getByText(`Bảng chi tiết (${prices.length} phiên)`).click();
      assert.match(await box.locator('.panel-heading').innerText(), /Đơn vị VND/);
      const rows = box.locator('details').last().locator('tbody tr');
      assert.equal(await rows.count(), prices.length);
      const dates = (await rows.locator('td:first-child').allInnerTexts()).map(d => d.split('/').reverse().map(v => v.padStart(2, '0')).join('-'));
      assert.deepEqual(dates, [...dates].sort().reverse()); assert.equal(new Set(dates).size, prices.length);
      assert.deepEqual(dates, prices.map(p => p.tradingDate).reverse(), 'only stored sessions: no weekend, no holiday');
      assert.equal(dates.includes(holiday) || dates.some(d => !isWeekday(d)), false);
      assert.equal(await rows.filter({ hasText: '—' }).count(), 1);
      const vn = n => String(n).replace(/\B(?=(\d{3})+$)/g, '.'), last = prices.at(-1);
      assert.deepEqual((await rows.first().locator('td').allInnerTexts()).slice(1, 8), [last.open, last.high, last.low, last.close, last.volume].map(vn).concat('FIXTURE_SOURCE', 'UNADJUSTED'));
      await box.getByRole('button', { name: '1T' }).click();
      const recent = prices.filter(p => p.tradingDate >= day(30)).length;
      await box.getByText(`Bảng chi tiết (${recent} phiên)`).waitFor();
      assert.equal(await rows.count(), recent);
      await go('/index/VNINDEX');
      await panel('Biểu đồ VN-Index').locator('canvas, svg.chart, svg').first().waitFor();
      await page.getByText('Xem lịch sử điểm').click();
      const points = panel('Lịch sử điểm đã lưu').locator('tbody tr');
      await points.first().waitFor();
      assert.deepEqual((await points.locator('td:first-child').allInnerTexts()).map(d => d.split('/').reverse().map(v => v.padStart(2, '0')).join('-')), prices.map(p => p.tradingDate).reverse());
      assert.deepEqual((await points.first().locator('td').allInnerTexts()).slice(1), ['1.200', '1.300', '1.100', '1.234,5', vn(last.volume), 'FIXTURE_SOURCE']);
      assert.match(await panel('Lịch sử điểm đã lưu').innerText(), /đơn vị điểm/);
    });

    await check('X04 foreign flow: whole range, missing side excluded and stated', async () => {
      await go('/security/FPT?exchange=HOSE&tab=foreign');
      const box = panel('Giao dịch khối ngoại');
      await box.getByRole('button', { name: '6T' }).click();
      await box.getByText('ròng 149 phiên đủ hai chiều: 89,4 k CP').waitFor();
      await box.getByText('1 phiên thiếu mua hoặc bán, không cộng').waitFor();
      await box.locator('summary').click();
      const rows = box.locator('tbody tr');
      assert.equal(await rows.count(), 150);
      assert.deepEqual(await box.locator('thead th').allInnerTexts(), ['Phiên', 'KL mua (CP)', 'KL bán (CP)', 'KL ròng (CP)', 'GT mua (VND)', 'GT bán (VND)', 'GT ròng (VND)', 'Nguồn']);
      assert.deepEqual((await rows.first().locator('td').allInnerTexts()).slice(1, 7), ['1.600', '—', '—', '80.000.000', '—', '—']);
      assert.equal(await rows.nth(1).locator('td').nth(6).innerText(), '30.000.000');
      assert.equal(await rows.nth(1).locator('td').nth(3).innerText(), '600');
      assert.equal(await rows.first().locator('td').nth(3).getAttribute('class'), 'number ');
    });

    await check('U08 research forecast: no NaN, unknown task named, no profit promise', async () => {
      await go('/security/FPT?exchange=HOSE&tab=ai');
      await page.locator('.local-ai-result summary').click();
      const body = await panel('Local AI').innerText();
      assert.doesNotMatch(body, /NaN|undefined/);
      assert.match(body, /Phiên bản gói market-suite-v2/);
      assert.match(body, /Xu hướng sau 1 quý\s+Q4\/2026\s+Không tăng · Theo quy tắc có\/không, không có điểm/);
      assert.match(body, /Xu hướng sau 2 quý\s+Q1\/2027\s+Tăng · Chưa có điểm/); assert.match(body, /Tăng · Điểm 0,657/);
      assert.match(body, /new_task/); assert.match(body, /Nghiên cứu/); assert.match(body, /không cam kết lợi nhuận/);
      await go('/security/VNM?exchange=HOSE&tab=ai');
      await page.getByText('Chưa có dự báo Local AI cho VNM.').waitFor();
    });

    await check('U09 compare: ranks only equal periods, NA for missing, as-of date, input errors named', async () => {
      await go('/compare?symbols=FPT,VNM');
      const table = page.locator('table.compare');
      await table.waitFor();
      const line = name => table.locator('tbody tr').filter({ hasText: name });
      assert.equal(await line('P/E').locator('.best').count(), 1);
      assert.equal(await line('P/B').locator('.best').count(), 0);
      assert.match(await line('P/B').innerText(), /Khác ngày: không xếp hạng/);
      assert.match(await line('Biên lợi nhuận ròng').innerText(), /%[\s\S]*12,5\s+Q2 · 30\/6\/2026 · Java tính\s+9,5\s+Q2 · 30\/6\/2026 · Java tính/);
      assert.equal(await line('Biên lợi nhuận ròng').locator('.best').innerText().then(v => v.startsWith('12,5')), true);
      assert.match(await line('Biên lợi nhuận gộp').innerText(), /Khác ngày, kỳ: không xếp hạng/);
      assert.match(await line('ROAE').innerText(), /21,5\s+30\/9\/2026 · FIXTURE_SOURCE\s+NA\s+Chưa có số liệu/);
      assert.match(await line('Liabilities to equity').innerText(), /1,2\s[\s\S]*Không tính được\s+Mẫu số bằng 0\s+Q2 · 30\/6\/2026 · Java tính/);
      for (const name of ['Biên lợi nhuận gộp', 'ROAE', 'Liabilities to equity']) assert.equal(await line(name).locator('.best').count(), 0);
      assert.equal(await line('Return on Equity').count(), 0, 'a metric without data is not a default');
      assert.deepEqual((await table.locator('thead th').allInnerTexts()).slice(1).map(v => v.split(/\s/)[0]), ['FPT', 'VNM']);
      assert.match(await line('Giá đã lưu').innerText(), /92\.000[\s\S]*VND · 30\/11\/2026/);
      await page.getByLabel('Tính đến ngày').fill('2026-10-01');
      await page.waitForFunction(() => document.querySelector('main').innerText.includes('Tính đến 1/10/2026'));
      assert.ok(seen.gets.some(g => g.includes('/securities/compare') && g.includes('asOf=2026-10-01')));
      const add = page.getByLabel('Thêm mã so sánh');
      await add.fill('fpt, A-1'); await add.press('Enter');
      assert.match(await page.locator('.compare-controls + .inline-alert').innerText(), /không hợp lệ: A-1.*đã chọn: FPT/);
      await add.fill('ZZZ'); await add.press('Enter');
      await page.getByText('Không có trong hệ thống: ZZZ').waitFor();
      await page.getByRole('button', { name: 'Bỏ ZZZ' }).click();
      await table.waitFor();
      const before = seen.gets.length;
      await page.getByRole('button', { name: 'Bỏ VNM' }).click();
      await page.getByText('Cần ít nhất 2 mã khác nhau').waitFor();
      assert.equal(seen.gets.slice(before).filter(g => g.includes('/compare')).length, 0);
      await go('/compare?symbols=FPT,ABC');
      await page.getByText('Có trên nhiều sàn: ABC. Hãy nhập kèm sàn, ví dụ ABC:HOSE.').waitFor();
      await add.fill('abc:hose, ABC:HNX'); await add.press('Enter');
      await table.waitFor();
      assert.deepEqual((await table.locator('thead th').allInnerTexts()).slice(1).map(v => v.split(/\s+/).slice(0, 2).join(':')), ['FPT:HOSE', 'ABC:HOSE', 'ABC:HNX']);
      assert.match(await line('P/E').innerText(), /10\s[\s\S]*5\s[\s\S]*7\s/);
      assert.match(await line('Giá đã lưu').innerText(), /92\.000[\s\S]*40\.000[\s\S]*15\.000/);
      await page.reload(); await table.waitFor();
      assert.equal(await table.locator('thead th').count(), 4, 'the shared link keeps each exchange');
    });

    await check('X01 screener: 0 differs from missing, reversed range refused, reset, stored price', async () => {
      await go('/screener');
      const rows = main.locator('tbody tr');
      await rows.nth(1).waitFor();
      assert.match(await rows.nth(0).innerText(), /92\.000[\s\S]*VND · đã lưu 30\/11\/2026/);
      assert.match(await rows.nth(0).innerText(), /\t0(,0+)?\s+x/); assert.match(await rows.nth(1).innerText(), /Chưa có số liệu/);
      assert.match(await rows.nth(2).innerText(), /Không tính được\s+Mẫu số bằng 0\s+Q2 · 30\/6\/2026\s+Java tính/);
      await page.getByLabel('Từ', { exact: true }).fill('9'); await page.getByLabel('Đến', { exact: true }).fill('3');
      const before = seen.gets.length;
      await main.getByRole('button', { name: 'Lọc', exact: true }).click();
      await page.getByText('phải nhỏ hơn hoặc bằng').waitFor();
      assert.equal(seen.gets.slice(before).filter(g => g.includes('/screener')).length, 0);
      await main.getByRole('button', { name: 'Đặt lại' }).click();
      await rows.nth(1).waitFor();
      assert.equal(await page.getByLabel('Từ', { exact: true }).inputValue(), '');
    });

    await check('X01 screener: every filter is sent, API order and unit kept, pages without repeats, reset writes nothing', async () => {
      await go('/screener');
      const rows = main.locator('tbody tr');
      await rows.first().waitFor();
      const writes = seen.writes.length;
      await page.getByLabel('Sàn').selectOption('HOSE');
      await main.locator('label').filter({ hasText: /^Chỉ số/ }).locator('select').selectOption('ROAE_TR_AVG5Q');
      await page.getByLabel('Từ', { exact: true }).fill('10');
      await page.getByLabel('Sắp xếp').selectOption('METRIC_DESC');
      await main.getByRole('button', { name: 'Lọc', exact: true }).click();
      await page.getByText('Trang 1 · 30 bản ghi').waitFor();
      const sent = new URL(api + seen.gets.filter(g => g.startsWith('/market/screener')).at(-1)).searchParams;
      assert.deepEqual(['exchange', 'metric', 'min', 'max', 'sort', 'page'].map(k => sent.get(k)), ['HOSE', 'ROAE_TR_AVG5Q', '10', null, 'METRIC_DESC', '0']);
      const read = async () => { const list = []; for (const row of await rows.all()) { const cells = await row.locator('td').allInnerTexts(); list.push(cells[1] + '=' + cells[7].replace(/\s+/g, ' ')); } return list; };
      const shown = await read();
      await page.getByRole('button', { name: 'Trang sau' }).click();
      await page.getByText('Trang 2 · 30 bản ghi').waitFor();
      await page.waitForFunction(() => document.querySelectorAll('main tbody tr').length === 5);
      shown.push(...await read());
      assert.deepEqual(shown, Array.from({ length: 30 }, (_, i) => `PRE${String(i).padStart(2, '0')}=${50 - i} %`));
      await main.getByRole('button', { name: 'Đặt lại' }).click();
      await page.getByText('Trang 1 · 3 bản ghi').waitFor();
      assert.equal(await page.getByLabel('Sàn').inputValue(), '');
      assert.equal(seen.writes.length, writes);
      assert.equal(await main.getByRole('button', { name: /^ROE cao/ }).count(), 0, 'ROAE is not relabelled as ROE');
    });

    await check('X02 macro: switching series never shows old data; newest period kept; no external call when off', async () => {
      await go('/macro');
      const pick = async n => { await page.locator('.macro-card').nth(n).click(); await page.locator('.macro-filter-controls').scrollIntoViewIfNeeded(); };
      const title = page.locator('.macro-filter-controls').locator('xpath=ancestor::section').locator('h2');
      await page.locator('.macro-filter-controls').scrollIntoViewIfNeeded(); // The detail chart loads when it is seen.
      await page.getByText('Năm 2025').first().waitFor();
      assert.match(await page.locator('.macro-chart-legend').innerText(), /Biến động:\s*0,0%/);
      state.slowMacro = true;
      await pick(1);
      assert.match(await title.innerText(), /USD\/VND/);
      assert.equal(await page.locator('.macro-stats-grid').count(), 0, 'old chart must disappear while the new series loads');
      await page.locator('.macro-stats-grid').waitFor();
      state.slowMacro = false;
      await page.getByRole('button', { name: 'Tất cả' }).click();
      await page.waitForFunction(() => document.querySelector('.macro-stats-grid')?.innerText.includes('555 kỳ quan sát'));
      assert.match(await page.locator('.macro-stats-grid').innerText(), /26\.543 VND_PER_USD/);
      assert.equal(await page.getByRole('button', { name: /Trực tiếp/ }).count(), 0);
      const detail = page.locator('section.panel').filter({ has: page.locator('.macro-filter-controls') });
      const table = async size => { const box = detail.locator('details'); await box.getByText(`Bảng ${size} quan sát`).waitFor(); if (await box.getAttribute('open') === null) await box.locator('summary').click(); return (await box.locator('tbody tr').allInnerTexts()).map(v => v.split('\t').slice(0, 4)); };
      await pick(0);
      await page.getByRole('button', { name: '10N' }).click();
      assert.deepEqual(await table(3), [['31/12/2025', '7', '%', 'FIXTURE_MACRO'], ['31/12/2024', '7', '%', 'FIXTURE_MACRO'], ['31/12/2023', '5', '%', 'FIXTURE_MACRO']]);
      await page.getByRole('button', { name: 'Tất cả' }).click();
      assert.equal((await table(4)).at(-1)[0], '31/12/2010');
      await pick(3);
      assert.match(await title.innerText(), /CPI fixture/);
      assert.deepEqual(await table(2), [['30/6/2026', '4', 'INDEX', 'FIXTURE_CPI_SOURCE'], ['31/3/2026', '2', 'INDEX', 'FIXTURE_CPI_SOURCE']]);
      assert.match(await page.locator('.macro-stats-grid').innerText(), /4 INDEX/);
      await pick(2);
      await page.getByText('Chưa có dữ liệu trong phạm vi đã chọn').waitFor();
      assert.equal(await page.locator('.macro-stats-grid').count(), 0);
    });

    await check('X03 index: stored close with session, members keep exchange and effective date', async () => {
      await go('/index/VNINDEX');
      await page.getByText('Đã lưu · phiên 30/11/2026').waitFor();
      assert.match(await text('.quote'), /1\.234,5 điểm/);
      await page.getByText(/hiệu lực từ 3\/8\/2026/).waitFor();
      const abc = main.locator('table.board tbody tr').filter({ hasText: 'ABC' });
      assert.match(await abc.innerText(), /15\.000 VND/);
      assert.match(await abc.locator('a.ticker').getAttribute('href'), /exchange=HNX/);
      assert.deepEqual((await main.locator('table.board tbody a.ticker').allInnerTexts()).sort(), ['ABC', 'FPT'], 'exactly the returned members');
      await abc.locator('a.ticker').click();
      await page.locator('.security-title h1').filter({ hasText: 'ABC' }).waitFor();
      assert.match(await text('.security-title h1'), /ABC\s+HNX/);
    });

    await check('X06 watchlist without live feed keeps stored price, unit and session', async () => {
      guest = [{ symbol: 'ABC', exchange: 'HNX', companyName: 'ABC Hà Nội' }];
      await go('/watchlist');
      await main.locator('table.board tbody tr').first().waitFor();
      await page.getByText('15.000 VND').waitFor();
      await page.getByText('Nguồn trực tiếp đang tắt · hiển thị giá đã lưu').waitFor();
      guest = [];
    });

    await check('U06 news stays with its company; source, time and link are exact; link-only has no summary', async () => {
      await go('/security/FPT?exchange=HOSE&tab=news');
      const card = main.locator('.news-card');
      await card.first().waitFor();
      assert.equal(await card.count(), 1);
      assert.match(await card.innerText(), /Fixture News\s+1\/12\/2026\s+Tin chỉ có liên kết\s+Bài viết chỉ có liên kết/i);
      assert.ok(seen.gets.some(g => g.startsWith('/news?') && g.includes('symbol=FPT') && g.includes('exchange=HOSE')));
      await card.locator('h3 a').click();
      await page.getByText('Nguồn hiện chỉ có liên kết bài viết').waitFor();
      assert.equal(await main.getByRole('heading', { level: 1 }).innerText(), 'Tin chỉ có liên kết');
      const link = page.getByRole('link', { name: /Đọc tại nguồn/ });
      assert.equal(await link.getAttribute('href'), 'https://example.com/a');
      await page.getByText('Chưa có phân tích được công bố cho bài này').waitFor();
      assert.equal(await page.locator('.article-lead').count(), 0);
      assert.match(await panel('Mã liên quan').innerText(), /FPT · HOSE/);
      await go('/security/VNM?exchange=HOSE&tab=news');
      await main.locator('.state').getByText('Chưa có dữ liệu trong phạm vi đã chọn').waitFor();
      assert.equal(await card.count(), 0);
    });

    await check('X14 loading/error/empty are different and retry recovers', async () => {
      for (const hash of ['/securities', '/screener', '/macro', '/news', '/compare?symbols=FPT,VNM']) {
        state.down = true;
        await go(hash);
        await main.locator('.state.error').first().waitFor();
        state.down = false;
        await main.locator('.state.error').first().getByRole('button', { name: 'Thử lại' }).click();
        await main.locator('.state.error').first().waitFor({ state: 'detached' });
      }
      await go('/news');
      await page.getByText('Bài viết chỉ có liên kết').waitFor();
      await go('/news/n1');
      await page.getByText('Nguồn hiện chỉ có liên kết bài viết').waitFor();
      assert.match(await text('.article .eyebrow'), /1\/12\/2026/i);
    });

    await check('X14 dialogs: focus enters, stays, Escape closes and focus returns', async () => {
      const trap = async (opener, dialog) => {
        await opener.focus(); await page.keyboard.press('Enter'); await dialog.waitFor();
        const inside = () => dialog.evaluate(el => el.contains(document.activeElement));
        assert.ok(await inside(), 'focus enters');
        for (let i = 0; i < 12; i++) { await page.keyboard.press(i % 3 ? 'Tab' : 'Shift+Tab'); assert.ok(await inside(), 'focus stays'); }
        await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
        assert.ok(await opener.evaluate(el => el === document.activeElement), 'focus returns');
      };
      await go('/news/n2');
      await trap(page.getByRole('button', { name: /Mở toàn văn/ }), page.getByRole('dialog'));
      await trap(page.locator('.auth-bar').getByRole('button', { name: 'Đăng nhập' }), page.getByRole('dialog'));
      await go('/security/FPT?exchange=HOSE&tab=metrics');
      await trap(page.getByRole('button', { name: 'Nguồn', exact: true }).first(), page.getByRole('dialog'));
    });

    await check('X14/OBS opening and refreshing pages sends no write', async () => {
      seen.writes.length = 0; seen.providers.length = 0;
      for (const hash of ['/market', '/security/FPT?exchange=HOSE&tab=ai', '/news/n1', '/ai', '/watchlist']) { await go(hash); await page.waitForLoadState('networkidle'); await page.reload(); await page.waitForLoadState('networkidle'); }
      assert.deepEqual(seen.writes, []);
      assert.deepEqual(seen.providers.filter(u => !/fonts\./.test(u)), []);
    });

    await check('U11/X17/X16 login once on double submit; merge 409 states what was kept; expired session is announced', async () => {
      guest = [{ symbol: 'FPT', exchange: 'HOSE' }];
      state.mergeMessage = 'Merge not applied; account and guest lists are unchanged. Free space in the watchlist and retry.';
      await go('/market');
      await page.locator('.auth-bar').getByRole('button', { name: 'Đăng nhập' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Tên đăng nhập').fill('fixture-user'); await dialog.getByLabel('Mật khẩu').fill('fixture-pass');
      await dialog.locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
      await page.getByText('Chưa gộp: danh sách tài khoản và danh sách khách đều giữ nguyên').waitFor();
      assert.equal(state.loginCalls, 1);
      state.mergeMessage = 'Account items saved; guest watchlist cleanup was not confirmed. Retry the merge.';
      await page.getByRole('button', { name: 'Thử đồng bộ lại' }).click();
      await page.getByText('Đã lưu các mã vào tài khoản nhưng chưa xác nhận dọn danh sách khách').waitFor();
      state.mergeStatus = 200;
      await page.getByRole('button', { name: 'Thử đồng bộ lại' }).click();
      await page.locator('.account-notice').waitFor({ state: 'hidden' });
      state.meStatus = 401;
      await page.reload();
      await page.getByText('Phiên đăng nhập không còn hợp lệ hoặc đã hết hạn').waitFor();
      await page.getByRole('button', { name: 'Đăng nhập lại' }).click();
      await page.getByRole('dialog').waitFor();
      await page.keyboard.press('Escape');
      state.meStatus = 200; guest = [];
    });
    await check('no page error', async () => assert.deepEqual(errors, []));
    await ctx.close();
  }
  label = '';

  guest = [{ symbol: 'FPT', exchange: 'HOSE' }, { symbol: 'ABC', exchange: 'HNX' }];
  state.availability = 'PARTIAL';
  const routes = { market: '/market', securities: '/securities', watchlist: '/watchlist', screener: '/screener', compare: '/compare?symbols=FPT,VNM,ABC:HNX', macro: '/macro', ai: '/ai', news: '/news', article: '/news/n2', 'article-link': '/news/n1', companies: '/companies', index: '/index/VNINDEX', ...Object.fromEntries(['overview', 'chart', 'financials', 'metrics', 'foreign', 'ai', 'profile'].map(tab => ['security-' + tab, '/security/FPT?exchange=HOSE&tab=' + tab])) };
  for (const width of [360, 1280]) {
    const view = await open(browser, stored, { width, height: 800 });
    await check(`NFR-UI no horizontal overflow at ${width}px`, async () => {
      const wide = [];
      if (width === 360) { await view.go('/market'); assert.ok((await view.page.locator('.sidebar').boundingBox()).height < 80, 'compact mobile navigation'); }
      for (const [name, hash] of Object.entries(routes)) {
        await view.go(hash); await view.page.waitForLoadState('networkidle');
        const extra = await overflow(view.page);
        if (extra) wide.push(name + extra);
        if (shots) await view.page.screenshot({ path: `${shots}/user-${name}-${width}.png`, fullPage: true });
      }
      await view.page.locator('.auth-bar').getByRole('button', { name: 'Đăng ký' }).click();
      await view.page.getByRole('dialog').waitFor();
      const box = await view.page.locator('.auth-modal').boundingBox();
      if (box.x < 0 || box.x + box.width > width) wide.push('auth dialog');
      if (shots) await view.page.screenshot({ path: `${shots}/user-auth-${width}.png` });
      assert.deepEqual(wide, []);
    });
    await view.ctx.close();
  }
} finally { await stored.close(); }

if (process.env.FE_FIXTURE_DIST_LIVE) {
  console.log('Live build (every provider mocked)');
  const server = await serve(resolve(process.env.FE_FIXTURE_DIST_LIVE));
  let fail = false;
  const feed = (url, reply, route) => {
    if (/fonts\./.test(url.hostname)) return route.abort();
    if (fail) return reply({}, 500);
    if (url.pathname.startsWith('/getliststockdata/')) return reply(url.pathname.split('/').pop().split(',').filter(s => ['FPT', 'ABC'].includes(s)).map(sym => ({ sym, marketId: 'STO', r: sym === 'FPT' ? 90 : 39, c: 99, f: 80, lastPrice: sym === 'FPT' ? 93.5 : 41.2, openPrice: 0, highPrice: 0, lowPrice: 0, avePrice: 0, lot: 10 })));
    if (url.pathname.startsWith('/getlistindexdetail/')) return reply([{ mc: '10', cIndex: 1300, oIndex: 1290, vol: 10, value: 5, ot: '1|1|1|10|5|2', time: '10:00:00' }]);
    if (url.pathname.startsWith('/getlistckindex/')) return reply(['FPT', 'ABC']);
    if (url.pathname.startsWith('/dchart/')) return reply({ s: 'no_data' });
    return route.abort();
  };
  try {
    guest = [{ symbol: 'ABC', exchange: 'HNX', companyName: 'ABC Hà Nội' }, { symbol: 'FPT', exchange: 'HOSE' }];
    const { page, go, errors, ctx } = await open(browser, server, { width: 1280, height: 900 }, feed);
    const row = symbol => page.locator('main table.board tbody tr').filter({ hasText: symbol });
    await check('X06 live price in thousand VND is attached only to the matching exchange; feed zeros are blank', async () => {
      await go('/watchlist');
      await row('FPT').getByText('93,50').waitFor();
      const cells = await row('FPT').locator('td').allInnerTexts();
      assert.equal(cells.includes('0,00'), false);
      assert.equal((await row('ABC').innerText()).includes('41,20'), false, 'HOSE quote on an HNX listing');
      await go('/index/VNINDEX');
      await page.getByText('1.300,00').waitFor();
      assert.equal((await row('ABC').innerText()).includes('41,20'), false);
    });
    await check('X06 feed failure falls back to stored price with VND, session and stale wording', async () => {
      await go('/watchlist');
      await row('FPT').getByText('93,50').waitFor();
      fail = true;
      await page.getByRole('button', { name: 'Cập nhật' }).click();
      await page.getByText(/Nguồn giá trực tiếp lỗi: .*Đang hiển thị giá đã lưu/).waitFor();
      await row('FPT').getByText('92.000 VND').waitFor();
      assert.equal(await page.getByText('93,50').count(), 0, 'old live price must not stay as current');
      await go('/security/FPT?exchange=HOSE');
      await page.locator('.quote').getByText(/92\.000 VND/).waitFor();
      assert.match(await page.locator('.quote').innerText(), /Giá đã lưu · [\s\S]*Nguồn trực tiếp chưa phản hồi/);
      await go('/index/VNINDEX');
      await page.getByText('Đã lưu · phiên 30/11/2026').waitFor();
      fail = false;
    });
    await check('no page error on live build', async () => assert.deepEqual(errors, []));
    await ctx.close();
  } finally { await server.close(); }
} else console.log('Live build: SKIPPED (set FE_FIXTURE_DIST_LIVE)');
await browser.close();
if (failures.length) { console.error(`USER FLOWS FAIL (${failures.length}): ` + failures.join('; ')); process.exit(1); }
console.log('USER FLOWS PASS. All API and provider requests intercepted.');
