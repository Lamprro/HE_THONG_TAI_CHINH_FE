import test from 'node:test';
import assert from 'node:assert/strict';
import { apiMessage, systemMessage } from '../../shared/apiMessages.ts';
import { directionScore } from '../../shared/directionScore.ts';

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

test('Local AI refusals keep the trainer reason after a translated summary', () => {
  const refused = (message, status) => apiMessage({ category: 'REQUEST_STATE', message }, status);
  assert.equal(refused('Invalid Local AI request: INSUFFICIENT_FINAL_TRAIN_ROWS: 40 < 252', 400), 'Dữ liệu yêu cầu Local AI không hợp lệ: INSUFFICIENT_FINAL_TRAIN_ROWS: 40 < 252');
  assert.equal(refused('The task state has changed: Job already SUCCEEDED', 409), 'Trạng thái tác vụ đã thay đổi: Job already SUCCEEDED');
  assert.equal(refused('Invalid Local AI request: rows for operation train cannot be negative', 400), 'Dữ liệu yêu cầu Local AI không hợp lệ: rows for operation train cannot be negative');
  assert.equal(refused('Invalid Local AI request', 400), 'Dữ liệu yêu cầu Local AI không hợp lệ');
  assert.doesNotMatch(refused('Invalid Local AI requests table: secret', 400), /secret/);
});

test('a gateway timeout is not reported as a broken upstream', () => {
  assert.match(apiMessage({ category: 'TIMEOUT', message: 'x' }, 504), /quá lâu/);
  assert.match(apiMessage({ category: 'UPSTREAM_SERVER', message: 'x' }, 502), /đang gặp lỗi/);
});

test('a yes/no baseline rule or a missing score is never shown as a score of 0', () => {
  for (const raw of ['0.0', 0, '1.0']) assert.equal(directionScore('NOT_UP', raw), 'Không tăng · Theo quy tắc có/không, không có điểm');
  for (const raw of [null, undefined, '', 'NaN']) assert.equal(directionScore('UP', raw), 'Tăng · Chưa có điểm');
  assert.equal(directionScore('UP', '0.6569767441860465'), 'Tăng · Điểm 0,657');
});

test('translate validation and skip reasons while keeping historical diagnostics', () => {
  assert.equal(systemMessage('Index price data is valid'), 'Dữ liệu giá chỉ số hợp lệ');
  assert.equal(systemMessage('Nội dung cũ'), 'Nội dung cũ');
  assert.equal(systemMessage('FINANCIAL_STATEMENT_BUILD rejected version v1: Statement does not state a verified currency and unit_scale'),
    'Luồng FINANCIAL_STATEMENT_BUILD từ chối phiên bản v1: Báo cáo tài chính chưa nêu rõ tiền tệ và đơn vị tính.');
  assert.equal(systemMessage('MARKET_PRICE_BUILD failed for version v2: The database operation failed (trace r1)'),
    'Luồng MARKET_PRICE_BUILD gặp lỗi ở phiên bản v2: Thao tác với cơ sở dữ liệu bị lỗi. (mã theo dõi r1)');
  assert.match(systemMessage('Skipped 8 records in market_prices: 8 unchanged.'), /8 bản ghi không thay đổi/);
  assert.match(systemMessage('Workflow MARKET_PRICE_BUILD could not write data: Price payload requires a non-empty data array'), /thiếu mảng data/);
});
