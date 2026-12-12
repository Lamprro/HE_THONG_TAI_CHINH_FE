import test from 'node:test';
import assert from 'node:assert/strict';
import { apiMessage, systemMessage } from '../../shared/apiMessages.ts';

test('field codes survive changes to backend wording', () => {
  assert.equal(apiMessage({ code: 'MISSING_PARAMETER', field: 'codes', message: 'Different text' }, 400), 'Thiếu tham số codes.');
  assert.match(apiMessage({ code: 'INVALID_FIELD', field: 'email' }, 400), /email/);
  assert.match(apiMessage({ category: 'DB_TIMEOUT' }, 503), /Truy vấn/);
});

test('public errors use Vietnamese without exposing unexpected server details', () => {
  assert.match(apiMessage({message: 'Username already exists'}, 409), /đã tồn tại/);
  assert.match(apiMessage({message: 'The watchlist limit of 100 symbols has been reached.'}, 409), /100 mã/);
  assert.doesNotMatch(apiMessage({message: 'SQL details'}, 500), /SQL/);
  assert.equal(apiMessage({code:'__proto__'}, 400), 'Yêu cầu không hợp lệ. Hãy kiểm tra thông tin đã nhập.');
});

test('translate validation and skip reasons while keeping historical diagnostics', () => {
  assert.equal(systemMessage('Index price data is valid'), 'Dữ liệu giá chỉ số hợp lệ');
  assert.equal(systemMessage('Nội dung cũ'), 'Nội dung cũ');
  assert.match(systemMessage('Skipped 8 records in market_prices: 8 unchanged.'), /8 bản ghi không thay đổi/);
  assert.match(systemMessage('Workflow MARKET_PRICE_BUILD could not write data: Price payload requires a non-empty data array'), /thiếu mảng data/);
});
