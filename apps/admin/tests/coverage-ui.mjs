// Data coverage, service status, layout and "opening a page changes nothing". Every API request is intercepted.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(process.env.FE_FIXTURE_DIST || 'dist');
const shots = process.env.FE_SHOTS;
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + (req.url === '/' ? '/index.html' : req.url.split('?')[0]));
  if (!file.startsWith(root + sep)) return res.writeHead(403).end();
  try { const body = await readFile(file); res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream'); res.end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(8000);
const errors = [], writes = [];
const gapListings = [];
let statementsDown = true, gapsDown = true, runtimeDown = false, expired = false;
page.on('pageerror', e => errors.push(e.message));

// Latest weekday in Vietnam, the same reference the page uses.
const today = new Date(Date.now() + 7 * 3_600_000);
while ([0, 6].includes(today.getUTCDay())) today.setUTCDate(today.getUTCDate() - 1);
const latest = today.toISOString().slice(0, 10);
const storedAt = day => new Date(day + 'T00:00:00+07:00').toISOString();

await page.route('**/api/**', async route => {
  const request = route.request(), url = new URL(request.url()), path = url.pathname;
  const reply = (body, status = 200) => route.fulfill({ status, json: body, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
  if (request.method() === 'OPTIONS') return reply({});
  if (path === '/api/auth/login') return reply({ accessToken: 'fixture.jwt.admin', tokenType: 'Bearer', user: { authenticated: true, username: 'fixture-admin', email: null, authorities: ['ROLE_ADMIN'] } });
  if (request.method() !== 'GET') { writes.push(request.method() + ' ' + path); return reply({ message: 'Unexpected write' }, 400); }
  if (expired) return reply({ message: 'x' }, 401);
  if (path === '/api/health') return reply({ status: 'UP' });
  if (path === '/api/admin/console/runtime') return runtimeDown ? reply({ message: 'down' }, 503) : reply({ database: 'UP', timezone: 'Asia/Ho_Chi_Minh', schedulers: {}, adminWorkers: { commandsEnabled: false } });
  if (path === '/api/admin/console/summary') return reply({ jobs: [], commands: [], runs: [], versions: [], validation: [] });
  const price = (symbol, extra = {}) => ({ symbol, exchange: 'HOSE', daily_prices: 500, first_price: storedAt('2024-01-02'), last_price: storedAt(latest), missing_adjusted_close: 0, unknown_price_basis: 0, foreign_source_days: 0, ...extra });
  if (path === '/api/admin/financial-data/quality/coverage') return reply({ observedAt: '2026-12-01T00:00:00Z', statements: [], securities: [price('FPT'), price('HPG', { last_price: storedAt('2026-10-02') }), price('NEW', { daily_prices: 0, first_price: null, last_price: null }), price('HPG', { exchange: 'HNX', daily_prices: 7 })] });
  if (path === '/api/admin/financial-data/coverage') return statementsDown ? reply({ message: 'down' }, 503) : reply(['FPT', 'HPG'].map(symbol => ({ symbol, exchange: 'HOSE', canonical_statements: 8, missing_publication: 1, missing_scope: 0 })));
  if (path === '/api/admin/macro/coverage') return reply([]);
  if (path === '/api/external-financial-data/capabilities') return reply({ message: 'python down' }, 503);
  if (path === '/api/admin/financial-data/gaps') gapListings.push(url.searchParams.get('symbol') + ':' + url.searchParams.get('exchange'));
  if (path === '/api/admin/financial-data/gaps') return gapsDown ? reply({ message: 'down' }, 503) : reply({ symbol: 'FPT', type: 'PRICE', from: '2026-01-01', to: latest, totalCalendarDays: 200, presentDays: 198, missingCount: 2, missingDates: ['2026-09-03', '2026-10-07'] });
  if (path === '/api/admin/local-ai/auto') return reply({ enabled: false, mode: 'canonical', interval_minutes: 5 });
  if (/^\/api\/admin\/local-ai\/.*(publications|training-history|calls)$/.test(path)) return reply({ items: [], total: 0 });
  if (/configuration$/.test(path)) return reply({ configured: false, llmConfigured: false, providerConfigured: false, adminReviewRequired: true });
  if (/history$|\/commands$|\/runs$/.test(path)) return reply({ content: [], totalElements: 0 });
  if (path.includes('/records/')) return reply({ rows: [], total: 0 });
  return reply([]);
});
const button = name => page.getByRole('button', { name, exact: true });
const overflow = () => page.evaluate(() => {
    // Content may be clipped or scrolled inside a container, so check the boxes and not only the document width.
    const scrolls = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (p.tagName !== 'MAIN' && /auto|scroll/.test(getComputedStyle(p).overflowX) && p.clientWidth <= innerWidth) return true; return false; };
    const outside = [...document.querySelectorAll('main *')].find(el => el.checkVisibility() && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('svg') && !scrolls(el));
    return outside ? ' ' + outside.tagName + '.' + outside.className : document.documentElement.scrollWidth > innerWidth ? ' document' : '';
  });
const login = async () => {
  await page.getByLabel('Tên đăng nhập').fill('fixture-admin'); await page.getByLabel('Mật khẩu').fill('fixture-password');
  await button('Đăng nhập').click();
};
try {
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await login();
  await button('Hệ thống').click();

  // TC-A07: status says when it was checked; a failed check is not shown as connected.
  await page.getByText(/Kiểm tra lúc .*\d{2}:\d{2}:\d{2}/).waitFor();
  await page.getByText('Đã kết nối', { exact: true }).first().waitFor();
  runtimeDown = true;
  await button('Kiểm tra lại').click();
  await page.getByText(/lần kiểm tra mới nhất bị lỗi/).waitFor();
  await page.getByText('Chưa xác định', { exact: true }).first().waitFor();
  runtimeDown = false;

  // TC-X09: a failed statement request must not become "every symbol lacks statements".
  await button('Độ phủ dữ liệu').click();
  await page.getByRole('alert').first().waitFor();
  assert.equal(await page.getByText('Thiếu BCTC', { exact: true }).locator('xpath=self::*[contains(@class,"badge")]').count(), 0);
  statementsDown = false;
  await page.locator('section').getByRole('button', { name: 'Tải lại', exact: true }).click();
  const row = symbol => page.locator('main tbody tr').filter({ hasText: symbol });
  await row('FPT').waitFor();
  assert.match(await row('FPT').innerText(), new RegExp('2024-01-02 → ' + latest), 'Vietnamese trading date, not the UTC day before');
  assert.match(await row('FPT').innerText(), /Có giá và BCTC/);
  assert.match(await row('HPG').first().innerText(), /HOSE[\s\S]*Giá chưa đến mốc/);
  assert.match(await row('HPG').nth(1).innerText(), /HNX\s+7\s/, 'the same ticker on another exchange keeps its own row');

  await row('FPT').getByRole('button', { name: 'FPT', exact: true }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByText(/Chưa đối chiếu được lịch giao dịch/).waitFor();
  assert.equal(await drawer.getByText('Không thiếu phiên').count(), 0);
  await drawer.getByText(/Chưa đọc được danh sách nguồn hỗ trợ/).waitFor();
  gapsDown = false;
  await drawer.getByRole('button', { name: 'Thử lại đối chiếu' }).click();
  await drawer.getByText('2 phiên', { exact: true }).waitFor();
  assert.match(await drawer.innerText(), new RegExp('2026-01-01 → ' + latest));
  assert.deepEqual([...new Set(gapListings)], ['FPT:HOSE']);
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); assert.ok(await drawer.evaluate(el => el.contains(document.activeElement)), 'focus stays in the drawer'); }
  if (shots) await page.screenshot({ path: `${shots}/admin-coverage-drawer-1280.png` });
  await page.setViewportSize({ width: 360, height: 800 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (shots) await page.screenshot({ path: `${shots}/admin-coverage-drawer-360.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  // The gap range is prefilled and nothing is sent before the operator confirms.
  await drawer.getByRole('button', { name: /giá/i }).first().click();
  await page.waitForFunction(() => [...document.querySelectorAll('main input')].some(input => input.value === '2026-09-03'));
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('main input')].some(input => input.value === '2026-10-07')));
  assert.deepEqual(writes, []);

  // TC-X14 / NFR-UI: every section opens and refreshes without a write and without horizontal overflow.
  const sections = { 'Tổng quan': [], 'Job & nguồn': ['Nguồn dữ liệu', 'Job lấy dữ liệu'], 'Luồng dữ liệu': [], 'Tác vụ & lịch sử': ['Tác vụ nền', 'Lịch sử job'], 'Chất lượng dữ liệu': ['Phiên bản dữ liệu', 'Luật validation', 'Kết quả validation'], 'Tra cứu dữ liệu': [], 'Danh mục mã': ['Mã chứng khoán', 'Công ty'], 'Vận hành AI': ['LLM', 'Phân tích tin', 'Khôi phục & duyệt', 'Lịch sử LLM', 'Prompt & cấu hình', 'Dự báo', 'Local AI', 'Đánh giá mô hình', 'Dự báo theo mã', 'Hiển thị cho người dùng'], 'Hệ thống': ['Độ phủ dữ liệu', 'Dữ liệu thị trường', 'Kết nối'] };
  const wide = [];
  let shot = 0;
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [section, tabs] of Object.entries(sections)) {
      await button(section).click();
      for (const tab of [null, ...tabs]) {
        if (tab) { if (!await button(tab).count()) continue; await button(tab).first().click(); }
        await page.waitForLoadState('networkidle');
        const extra = await overflow();
        if (extra) wide.push(`${width}px ${section}/${tab || ''}${extra}`);
        if (shots) await page.screenshot({ path: `${shots}/admin-${width}-${String(shot++).padStart(2, '0')}.png`, fullPage: true });
      }
    }
  }
  assert.deepEqual(wide, []);
  assert.deepEqual(writes, [], 'opening sections must not send a write');

  // Expired session: back to login, no data left on screen.
  expired = true;
  await page.setViewportSize({ width: 1280, height: 900 });
  await button('Tải lại').first().click();
  await page.getByLabel('Mật khẩu').waitFor();
  assert.equal(await page.locator('main tbody tr').count(), 0);
  assert.deepEqual(errors, []);
  console.log('COVERAGE UI PASS. All API requests intercepted.');
} finally { await browser.close(); await new Promise(r => server.close(r)); }
