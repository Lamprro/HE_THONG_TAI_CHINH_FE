// Fully intercepted user workflow; use a loopback-target build, never a live API.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '../../admin/node_modules/playwright');
const root = resolve(process.env.FE_FIXTURE_DIST || 'dist');
const api = 'http://127.0.0.1:59999';
const server = createServer(async (req, res) => {
  const file = resolve(root, '.' + (req.url === '/' ? '/index.html' : req.url.split('?')[0]));
  if (!file.startsWith(root + sep)) return res.writeHead(403).end();
  try {
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
const profile = { authenticated: true, username: 'fixture-user', email: null, authorities: ['ROLE_USER'] };
const meta = { notes: [], generatedAt: '2026-12-01T00:00:00Z', timezone: 'Asia/Ho_Chi_Minh' };
let loginStatus = 401, meStatus = 200, mergeStatus = 503, logoutStatus = 204, mergeCalls = 0, redirected = false, accountWatchlistReads = 0, wrongWatchlist = false, malformedWatchlist = false, wrongMutation = false, mutationCalls = 0;
let accountItems = [];
const tokenKey = 'financial-user.auth-token.v1';
try {
  browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  // Shorten the account client's 30-second timeout only while the stalled login runs: a slow machine must not time out the other calls.
  await ctx.addInitScript(() => {
    const original = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = ms => original(ms === 30000 && window.stalledLogin ? 200 : ms);
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await ctx.route('**/*', async r => {
    const request = r.request(), url = new URL(request.url());
    if (url.origin === origin) return r.continue();
    if (url.origin !== api) { if (url.hostname === 'fixture-redirect.invalid') redirected = true; return r.abort(); }
    const path = url.pathname, method = request.method(), headers = {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    };
    const reply = (json, status = 200) => r.fulfill({ status, json, headers });
    if (method === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (path === '/api/auth/login') {
      if (loginStatus === 408) {
        await new Promise(r => setTimeout(r, 600));
        return reply({ message: 'late' }, 408).catch(() => {});
      }
      if (loginStatus === 307) return r.fulfill({ status: 307, headers: { ...headers, Location: 'https://fixture-redirect.invalid/' } });
      return loginStatus === 200 ? reply({ accessToken: 'fixture.jwt.user', user: profile }) : reply({ message: 'denied' }, loginStatus);
    }
    if (path === '/api/auth/me') return meStatus === 200 ? reply(profile) : reply({ message: 'unavailable' }, meStatus);
    if (path === '/api/auth/logout') return logoutStatus === 204 ? r.fulfill({ status: 204, headers }) : reply({ message: 'unavailable' }, logoutStatus);
    if (path.endsWith('/watchlist/merge')) { mergeCalls++; return reply(mergeStatus === 200 ? { mode: 'ACCOUNT', ttlDays: null, items: [] } : { message: 'temporary error' }, mergeStatus); }
    if (path.endsWith('/watchlist')) {
      if (request.headers().authorization) accountWatchlistReads++;
            const account = !!request.headers().authorization;
      if (account && wrongWatchlist) return reply({ mode: 'GUEST', ttlDays: 7, items: [{ symbol: 'BADGUEST', exchange: 'HOSE', companyName: 'Wrong-mode fixture' }] });
      if (account && malformedWatchlist) return reply({ mode: 'ACCOUNT', ttlDays: null, items: [{ symbol: 'INVALID!', exchange: 'HOSE' }] });
      return reply({ mode: account ? 'ACCOUNT' : 'GUEST', ttlDays: account ? null : 7, items: account ? accountItems : [] });
    }
    if (path.endsWith('/watchlist/items')) {
      mutationCalls++;
      if (wrongMutation) return reply({ mode: 'GUEST', ttlDays: 7, items: [{symbol:'BADGUEST', exchange:'HOSE'}] });
      accountItems = method === 'DELETE' ? [] : [{symbol:'FPT', exchange:'HOSE'}];
      return reply({ mode: 'ACCOUNT', ttlDays: null, items: accountItems });
    }
    if (path.endsWith('/market/overview')) return reply({ data: { latestStoredTradingDate: '2026-12-01', securities: [{
      symbol: 'FPT', exchange: 'HOSE', companyName: 'Fixture FPT', close: '12345', changePercent: '1.23',
      volume: '1000', tradingDate: '2026-12-01', currency: 'VND', sourceCode: 'MOCK', onLatestStoredSession: true,
    }], indices: [], breadth: {} }, meta });
    if (method !== 'GET') return reply({ message: 'Unexpected write in fixture' }, 405);
    return reply({ items: [], data: [], meta, hasNext: false, page: 0, size: 20, total: 0 });
  });
  await page.goto(origin + '/#/market');
  await page.getByText('Fixture FPT').first().waitFor({ timeout: 15000 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await page.locator('.auth-bar button').first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('input[autocomplete=username]').fill('fixture-user');
  await dlg.locator('input[type=password]').fill('fixture-pass');
  await dlg.locator('button[type=submit]').click();
  await dlg.getByRole('alert').waitFor();
  loginStatus = 307;
  await dlg.locator('button[type=submit]').click();
  await dlg.getByRole('alert').waitFor();
  assert.equal(redirected, false);
  loginStatus = 408;
  await page.evaluate(() => { window.stalledLogin = true; });
  await dlg.locator('button[type=submit]').click();
  await dlg.getByRole('alert').filter({ hasText: /thời gian/ }).waitFor();
  await page.evaluate(() => { window.stalledLogin = false; });
  loginStatus = 200;
  const accountRead = page.waitForRequest(q => q.url().endsWith('/watchlist') && !!q.headers().authorization);
  await dlg.locator('button[type=submit]').click();
  await dlg.waitFor({ state: 'hidden' });
  await page.locator('.auth-username').waitFor();
  const notice = page.locator('.account-notice');
  await notice.locator('button').waitFor();
  assert.equal(mergeCalls, 1);
  assert.equal(await page.evaluate(k => localStorage.getItem(k), tokenKey), 'fixture.jwt.user');
  // The read that follows the login must land before reads are counted across the reload.
  await accountRead;
  await page.waitForLoadState('networkidle');
  meStatus = 503;
  const readsBefore = accountWatchlistReads;
  await page.reload();
  await notice.locator('button').first().waitFor();
  assert.equal(await page.evaluate(k => localStorage.getItem(k), tokenKey), 'fixture.jwt.user');
  assert.equal(accountWatchlistReads, readsBefore);
  assert.equal(mergeCalls, 1);
  meStatus = 200;
  await notice.locator('button').first().click();
  await page.locator('.auth-username').waitFor();
  await notice.locator('button').waitFor();
  mergeStatus = 200;
  await notice.locator('button').click();
  await notice.waitFor({ state: 'hidden' });
  assert.equal(mergeCalls, 2);
  await page.reload();
  await page.locator('.auth-username').waitFor();
  assert.equal(mergeCalls, 2);
  // Wrong-mode and malformed server snapshots must not render as a valid account list.
  wrongWatchlist = true;
  await page.goto(origin + '/#/watchlist');
  await page.reload();
  const watchError = page.locator('main .state.error');
  await watchError.waitFor();
  assert.equal(await page.getByText('Wrong-mode fixture').count(), 0);
  assert.equal(await page.locator('main input[type=file]').isDisabled(), true);
  wrongWatchlist = false;
  malformedWatchlist = true;
  await Promise.all([page.waitForResponse(r => r.url().endsWith('/watchlist')), watchError.locator('button').click()]);
  await watchError.waitFor();
  assert.equal(await page.getByText('INVALID!').count(), 0);
  malformedWatchlist = false;
  await watchError.locator('button').click();
  await watchError.waitFor({state:'hidden'});
  await page.goto(origin + '/#/market');
  await page.getByText('Fixture FPT').first().waitFor();
  const star = page.locator('tr').filter({hasText:'Fixture FPT'}).locator('button[aria-pressed]');
  await star.waitFor();
  wrongMutation = true;
  await star.click();
  await page.locator('tr').filter({hasText:'Fixture FPT'}).getByRole('alert').waitFor();
  assert.equal(mutationCalls, 1);
  assert.equal(await star.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.getByText('BADGUEST').count(), 0);
  wrongMutation = false;
  await Promise.all([page.waitForResponse(r => r.url().includes('/watchlist/items')), star.click()]);
  await page.waitForFunction(() => Array.from(document.querySelectorAll('tr')).some(row => row.textContent.includes('Fixture FPT') && row.querySelector('button[aria-pressed=true]')));
  await page.locator('tr').filter({hasText:'Fixture FPT'}).getByRole('alert').waitFor({state:'hidden'});
  assert.equal(mutationCalls, 2);
  await Promise.all([page.waitForResponse(r => r.url().includes('/watchlist/items')), star.click()]);
  await page.waitForFunction(() => Array.from(document.querySelectorAll('tr')).some(row => row.textContent.includes('Fixture FPT') && row.querySelector('button[aria-pressed=false]')));
  assert.equal(mutationCalls, 3);
  logoutStatus = 503;
  await page.locator('.auth-bar button').click();
  await page.locator('.auth-username').waitFor({ state: 'hidden' });
  await notice.locator('button').waitFor();
  await notice.locator('button').click();
  assert.equal(await page.evaluate(k => localStorage.getItem(k), tokenKey), null);
  // A definitive invalid token is removed rather than retained for retry.
  await page.evaluate(({ key }) => localStorage.setItem(key, 'fixture.expired'), { key: tokenKey });
  meStatus = 401;
  await page.reload();
  await page.locator('.auth-bar button').first().waitFor();
  await page.waitForFunction(k => localStorage.getItem(k) === null, tokenKey);
  assert.deepEqual(errors, []);
  console.log('USER FIXTURE PASS: market/mobile, denied/redirected/stalled login, visible merge failure + explicit retry, transient me failure retains session and blocks account lookup, wrong-mode/malformed watchlist and mutation rejected, valid account add/remove, invalid token cleared, logout 503 visibly unconfirmed. All API requests intercepted.');
} finally {
  if (browser) await browser.close();
  await new Promise(r => server.close(r));
}
