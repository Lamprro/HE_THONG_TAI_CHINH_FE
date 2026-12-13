import test from 'node:test';
import assert from 'node:assert/strict';
import { dataLabels, recordPaths, versionOutput } from '../src/features/admin/dataViews.ts';

test('each lookup has a dedicated endpoint', () => {
  assert.deepEqual(Object.keys(recordPaths).sort(), Object.keys(dataLabels).sort());
  assert.equal(new Set(Object.values(recordPaths)).size, 25);
  for (const path of Object.values(recordPaths)) assert.match(path, /^\/api\/admin\/records\/[a-z-]+$/);
});

test('open saved prices with the selected version filter', () => {
  const selection = versionOutput('version-1', 'MARKET_PRICE', 'ACTIVATED');
  assert.equal(recordPaths[selection.table], '/api/admin/records/market-prices');
  assert.deepEqual(selection.exact, { data_version_id: 'version-1' });
  assert.equal(versionOutput('version-2', 'MARKET_PRICE', 'REJECTED'), undefined);
});
