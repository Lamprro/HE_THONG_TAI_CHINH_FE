import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWatchlist, validateWatchlistResponse } from '../src/shared/watchlist.ts';

test('imported watchlist keeps only valid, unique symbol+exchange rows', () => {
  const raw = JSON.stringify([
    { symbol: 'FPT', exchange: 'HOSE', companyName: 'FPT' },
    { symbol: 'FPT', exchange: 'HOSE' },
    { symbol: 'VHM', exchange: '' },
    { symbol: '<script>', exchange: 'HOSE' },
    { symbol: 'SHS', exchange: 'HNX', companyName: 'x'.repeat(500) },
    'bad',
  ]);
  const rows = parseWatchlist(raw);
  assert.deepEqual(rows.map(r => r.symbol + ':' + r.exchange), ['FPT:HOSE', 'SHS:HNX']);
  assert.equal(rows[1].companyName.length, 300);
  assert.equal(parseWatchlist('{not json'), null);
  assert.equal(parseWatchlist('{"a":1}'), null);
  assert.equal(parseWatchlist('[{"symbol":"INVALID!"}]'), null);
  assert.deepEqual(parseWatchlist('[]'), []);
  assert.equal(parseWatchlist(JSON.stringify(Array.from({ length: 150 }, (_, i) => ({ symbol: 'A' + i, exchange: 'HOSE' })))).length, 100);
});


test('server snapshots enforce expected session mode, TTL and complete unique item shape', () => {
  const item = { symbol: 'FPT', exchange: 'HOSE', companyName: null };
  assert.deepEqual(validateWatchlistResponse({mode:'ACCOUNT', ttlDays:null, items:[item]}, 'ACCOUNT').items, [{symbol:'FPT',exchange:'HOSE',companyName:undefined}]);
  assert.equal(validateWatchlistResponse({mode:'GUEST',ttlDays:7,items:[]}, 'GUEST').mode,'GUEST');
  for (const invalid of [
    {mode:'GUEST',ttlDays:7,items:[item]},
    {mode:'ACCOUNT',ttlDays:7,items:[item]},
    {mode:'ACCOUNT',ttlDays:null,items:{}},
    {mode:'ACCOUNT',ttlDays:null,items:[item,item]},
    {mode:'ACCOUNT',ttlDays:null,items:[{symbol:'INVALID!',exchange:'HOSE'}]},
    {mode:'ACCOUNT',ttlDays:null,items:[{symbol:'FPT',exchange:'HOSE',companyName:3}]},
    {mode:'ACCOUNT',ttlDays:null,items:Array.from({length:101},(_, i)=>({symbol:'A'+i,exchange:'HOSE'}))},
  ]) assert.throws(() => validateWatchlistResponse(invalid,'ACCOUNT'));
  assert.throws(() => validateWatchlistResponse({mode:'ACCOUNT',ttlDays:null,items:[]},'GUEST'));
});
