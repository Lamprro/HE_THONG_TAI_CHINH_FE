import { PaginatedTable } from '../../shared/components/Pagination';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Database, Filter, PlayCircle, RefreshCw, Search } from 'lucide-react';
import { API_BASE, getJson } from '../../shared/api/client';
import { Badge, Drawer, Panel, QueryState } from '../../shared/components/Ui';
import { safeText } from '../../shared/utils/format';
import type { WorkflowSelection } from './WorkflowPage';
import {
  buildPriceRemediation,
  buildStatementRemediation,
  computeRowStatus,
  getLatestTradingWeekday,
  tradingDate,
} from './coverage';

// A ticker can be listed on more than one exchange, so rows are matched by listing.
const listingKey = (row: { symbol: string; exchange?: string }) => `${row.symbol}:${row.exchange ?? ''}`;

interface PriceCoverageRow {
  symbol: string;
  exchange?: string;
  daily_prices: number | string;
  first_price: string | null;
  last_price: string | null;
  missing_adjusted_close: number | string;
  unknown_price_basis: number | string;
  foreign_source_days: number | string;
}

interface StatementCoverageRow {
  symbol: string;
  exchange?: string;
  canonical_statements: number | string;
  missing_publication: number | string;
  missing_scope: number | string;
}

interface MacroCoverageRow {
  code: string;
  name: string;
  country_code: string;
  frequency: string;
  unit: string;
  observation_count: number | string;
  first_period_end: string | null;
  last_period_end: string | null;
}

interface FinancialQualityCoverage {
  observedAt: string;
  securities: PriceCoverageRow[];
  statements: Array<{
    statement_type: string;
    report_scope: string;
    period_basis: string;
    count: number | string;
    missing_published_at: number | string;
    missing_units: number | string;
  }>;
  strictPointInTimeEligibleItems?: number;
  limitation?: string;
}

interface ExternalCapability {
  operation: string;
  provider: string;
  native_adapter?: boolean;
  maximum_calendar_days?: number;
  symbols?: string[];
}

interface GapResponse {
  symbol: string;
  type: string;
  from: string;
  to: string;
  totalCalendarDays?: number;
  presentDays?: number;
  missingCount: number;
  missingDates?: string[];
  gaps?: Array<{ date?: string; reason: string }>;
}

export function CoverageRemediationPanel({ onWorkflow }: { onWorkflow?: (selection: WorkflowSelection) => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'GAP_PRICE' | 'GAP_STATEMENTS' | 'HEALTHY'>('ALL');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // Statement drawer config state
  const [selectedStatementType, setSelectedStatementType] = useState('balance_sheet');
  const [selectedPeriod, setSelectedPeriod] = useState('quarter');
  const [selectedSource, setSelectedSource] = useState('VNDIRECT');

  const latestTradingWeekday = useMemo(() => getLatestTradingWeekday(), []);

  const priceCoverage = useQuery({
    queryKey: ['admin-quality-coverage'],
    queryFn: () => getJson<FinancialQualityCoverage>(API_BASE, '/api/admin/financial-data/quality/coverage'),
    staleTime: 60000,
  });

  const statementCoverage = useQuery({
    queryKey: ['admin-statement-coverage'],
    queryFn: () => getJson<StatementCoverageRow[]>(API_BASE, '/api/admin/financial-data/coverage'),
    staleTime: 60000,
  });

  const macroCoverage = useQuery({
    queryKey: ['admin-macro-coverage'],
    queryFn: () => getJson<MacroCoverageRow[]>(API_BASE, '/api/admin/macro/coverage'),
    staleTime: 60000,
  });

  const capabilities = useQuery({
    queryKey: ['external-capabilities'],
    queryFn: () => getJson<{ capabilities?: ExternalCapability[] }>(API_BASE, '/api/external-financial-data/capabilities'),
    staleTime: 300000,
  });

  const statementProviders = useMemo(() => {
    const list = capabilities.data?.capabilities?.filter(c => c.operation === 'FINANCIAL_STATEMENT' || c.operation === 'STATEMENTS') || [];
    const providers = list.map(c => c.provider.toUpperCase());
    return providers.length > 0 ? Array.from(new Set(providers)) : ['VNDIRECT', 'CAFEF'];
  }, [capabilities.data]);

  const statementMap = useMemo(() => {
    const map = new Map<string, StatementCoverageRow>();
    statementCoverage.data?.forEach(row => map.set(listingKey(row), row));
    return map;
  }, [statementCoverage.data]);

  const combinedRows = useMemo(() => {
    const list = priceCoverage.data?.securities || [];
    return list.map(priceRow => {
      const stmtRow = statementMap.get(listingKey(priceRow));
      const prices = Number(priceRow.daily_prices || 0);
      const stmts = Number(stmtRow?.canonical_statements || 0);
      const lastPrice = tradingDate(priceRow.last_price);
      
      const status = computeRowStatus(prices, lastPrice, stmts, latestTradingWeekday);

      return {
        key: listingKey(priceRow),
        symbol: priceRow.symbol,
        exchange: priceRow.exchange ?? '',
        dailyPrices: prices,
        firstPrice: tradingDate(priceRow.first_price) ?? '—',
        lastPrice: lastPrice || '—',
        missingAdjusted: Number(priceRow.missing_adjusted_close || 0),
        canonicalStatements: stmts,
        missingPub: Number(stmtRow?.missing_publication || 0),
        status,
      };
    });
  }, [priceCoverage.data, statementMap, latestTradingWeekday]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toUpperCase();
    return combinedRows.filter(row => {
      const matchSearch = !term || row.symbol.includes(term);
      const matchFilter = filter === 'ALL' || (filter === 'GAP_STATEMENTS' ? row.canonicalStatements === 0 : row.status === filter);
      return matchSearch && matchFilter;
    });
  }, [combinedRows, search, filter]);

  const selectedDetail = useMemo(
    () => combinedRows.find(r => r.key === selectedKey),
    [combinedRows, selectedKey]
  );

  const gapsQuery = useQuery({
    queryKey: ['admin-symbol-gaps', selectedKey],
    queryFn: () => getJson<GapResponse>(API_BASE, `/api/admin/financial-data/gaps?${new URLSearchParams({
      symbol: selectedDetail!.symbol, type: 'PRICE', ...(selectedDetail!.exchange && { exchange: selectedDetail!.exchange }) })}`),
    enabled: !!selectedDetail,
    staleTime: 30000,
  });

  const missingDates = gapsQuery.data?.missingDates ?? [];
  const remediatePrice = (symbol: string, exchange: string, lastPrice: string | null, gaps: string[] = []) => {
    const selection = buildPriceRemediation(symbol, lastPrice, latestTradingWeekday, gaps);
    onWorkflow?.({ ...selection, exchange });
  };

  const remediateStatement = (
    symbol: string,
    exchange: string,
    statement: string = selectedStatementType,
    period: string = selectedPeriod,
    source: string = selectedSource
  ) => {
    const selection = buildStatementRemediation(symbol, statement, period, source);
    onWorkflow?.({ ...selection, exchange });
  };

  return (
    <Panel
      title="Độ phủ theo mã"
      note={`Mốc so sánh giá: ${latestTradingWeekday.split('-').reverse().join('/')}`}
      action={
        <button
          className="text-button"
          onClick={() => {
            void priceCoverage.refetch();
            void statementCoverage.refetch();
            void macroCoverage.refetch();
          }}
        >
          <RefreshCw size={14} /> Tải lại
        </button>
      }
    >
      <div className="count-grid" style={{ marginBottom: '1rem' }}>
        <div>
          <strong>{combinedRows.length}</strong>
          <span>Tổng mã theo dõi</span>
        </div>
        <div>
          <strong style={{ color: 'var(--positive, #10b981)' }}>
            {combinedRows.filter(r => r.status === 'HEALTHY').length}
          </strong>
          <span>Có giá đến mốc và có BCTC</span>
        </div>
        <div>
          <strong style={{ color: 'var(--warning, #f59e0b)' }}>
            {combinedRows.filter(r => r.status === 'GAP_PRICE').length}
          </strong>
          <span>Cần cập nhật giá</span>
        </div>
        <div>
          <strong style={{ color: 'var(--danger, #ef4444)' }}>
            {combinedRows.filter(r => r.canonicalStatements === 0).length}
          </strong>
          <span>Thiếu BCTC</span>
        </div>
      </div>

      <div className="toolbar" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <div style={{ position: 'relative', flex: '1 1 200px' }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--muted, #64748b)' }} />
          <input
            type="text"
            placeholder="Tìm theo mã (vd: FPT, HPG)..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: '100%', paddingLeft: '2rem' }}
          />
        </div>

        <div className="coverage-filters">
          <Filter size={15} color="var(--muted, #64748b)" />
          <button
            aria-pressed={filter === 'ALL'}
            className={filter === 'ALL' ? 'primary-button' : 'light-button'}
            onClick={() => setFilter('ALL')}
          >
            Tất cả ({combinedRows.length})
          </button>
          <button
            aria-pressed={filter === 'GAP_PRICE'}
            className={filter === 'GAP_PRICE' ? 'primary-button' : 'light-button'}
            onClick={() => setFilter('GAP_PRICE')}
          >
            Cần bù giá ({combinedRows.filter(r => r.status === 'GAP_PRICE').length})
          </button>
          <button
            aria-pressed={filter === 'GAP_STATEMENTS'}
            className={filter === 'GAP_STATEMENTS' ? 'primary-button' : 'light-button'}
            onClick={() => setFilter('GAP_STATEMENTS')}
          >
            Thiếu BCTC ({combinedRows.filter(r => r.canonicalStatements === 0).length})
          </button>
          <button
            aria-pressed={filter === 'HEALTHY'}
            className={filter === 'HEALTHY' ? 'primary-button' : 'light-button'}
            onClick={() => setFilter('HEALTHY')}
          >
            Có giá và BCTC ({combinedRows.filter(r => r.status === 'HEALTHY').length})
          </button>
        </div>
      </div>

      {macroCoverage.isError && <p className="state-error" role="alert">Chưa tải được độ phủ vĩ mô. <button className="light-button" onClick={() => void macroCoverage.refetch()}>Thử lại độ phủ vĩ mô</button></p>}
      {/* Without statement coverage every symbol would be reported as missing statements. */}
      <QueryState query={priceCoverage.isSuccess && !statementCoverage.data ? statementCoverage : priceCoverage} empty="Chưa có dữ liệu độ phủ từ hệ thống.">
        <div className="table-scroll">
          <PaginatedTable>
            <thead>
              <tr>
                <th>Mã</th>
                <th className="number">Phiên giá</th>
                <th>Dải ngày giá</th>
                <th className="number">Báo cáo chuẩn</th>
                <th className="number">Thiếu ngày CB</th>
                <th>Tình trạng</th>
                <th style={{ textAlign: 'right' }}>Hành động khắc phục</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map(row => (
                <tr key={row.key}>
                  <td>
                    <button
                      className="text-button"
                      style={{ fontWeight: 600, cursor: 'pointer' }}
                      onClick={() => setSelectedKey(row.key)}
                      title="Bấm để xem chi tiết tình trạng và giải pháp khắc phục"
                    >
                      {row.symbol}
                    </button>
                    {row.exchange && <small> {row.exchange}</small>}
                  </td>
                  <td className="number">{row.dailyPrices.toLocaleString('vi-VN')}</td>
                  <td>
                    <small>
                      {row.firstPrice} → {row.lastPrice}
                    </small>
                  </td>
                  <td className="number">{row.canonicalStatements}</td>
                  <td className="number">{row.missingPub > 0 ? <span style={{ color: 'var(--warning, #f59e0b)' }}>{row.missingPub}</span> : '0'}</td>
                  <td>
                    {row.status === 'HEALTHY' ? (
                      <Badge tone="green">Có giá và BCTC</Badge>
                    ) : row.status === 'GAP_PRICE' ? (
                      <Badge tone="amber">Giá chưa đến mốc</Badge>
                    ) : (
                      <Badge tone="red">Thiếu BCTC</Badge>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {row.status !== 'GAP_PRICE' ? row.status === 'HEALTHY' && (
                      <span className="subtle" style={{ fontSize: '0.8rem', marginRight: 6 }}>
                        <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 3, color: 'var(--positive, #10b981)' }} />
                        Giá đã đến mốc
                      </span>
                    ) : (
                      <button
                        className="light-button"
                        style={{ marginRight: 6 }}
                        title={`Bù đắp dữ liệu giá thiếu cho ${row.symbol} qua Workflow`}
                        onClick={() => remediatePrice(row.symbol, row.exchange, row.lastPrice)}
                      >
                        <PlayCircle size={13} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                        Bù giá
                      </button>
                    )}
                    <button
                      className="light-button"
                      title={`Lấy báo cáo tài chính cho ${row.symbol} qua Workflow`}
                      onClick={() => {
                        setSelectedKey(row.key);
                      }}
                    >
                      <Database size={13} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                      Lấy BCTC
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </PaginatedTable>
        </div>
      </QueryState>

      {macroCoverage.data && macroCoverage.data.length > 0 && (
        <details style={{ marginTop: '1.5rem' }}>
          <summary>
            <strong>Độ phủ chỉ số kinh tế vĩ mô ({macroCoverage.data.length} chuỗi)</strong>
          </summary>
          <div className="table-scroll" style={{ marginTop: '0.75rem' }}>
            <PaginatedTable>
              <thead>
                <tr>
                  <th>Mã chuỗi</th>
                  <th>Tên chỉ số</th>
                  <th>Tần suất</th>
                  <th>Đơn vị</th>
                  <th className="number">Số quan sát</th>
                  <th>Dải ngày</th>
                </tr>
              </thead>
              <tbody>
                {macroCoverage.data.map(m => (
                  <tr key={m.code}>
                    <td><strong>{m.code}</strong></td>
                    <td>{m.name}</td>
                    <td>{m.frequency}</td>
                    <td>{m.unit}</td>
                    <td className="number">{Number(m.observation_count).toLocaleString('vi-VN')}</td>
                    <td><small>{safeText(m.first_period_end)} → {safeText(m.last_period_end)}</small></td>
                  </tr>
                ))}
              </tbody>
            </PaginatedTable>
          </div>
        </details>
      )}

      {selectedDetail && (
        <Drawer
          title={`Chi tiết độ phủ mã ${selectedDetail.symbol}`}
          subtitle={`Phiên giao dịch gần nhất: ${latestTradingWeekday}`}
          onClose={() => setSelectedKey(null)}
        >
          <div className="detail-section">
            <div className="eyebrow">TÌNH TRẠNG HIỆN TẠI</div>
            <div className="detail-grid">
              <div>
                <span>Mã chứng khoán</span>
                <b>{selectedDetail.symbol}{selectedDetail.exchange && ` · ${selectedDetail.exchange}`}</b>
              </div>
              <div>
                <span>Trạng thái độ phủ</span>
                <Badge tone={selectedDetail.status === 'HEALTHY' ? 'green' : selectedDetail.status === 'GAP_PRICE' ? 'amber' : 'red'}>
                  {selectedDetail.status === 'HEALTHY' ? 'Có giá và BCTC' : selectedDetail.status === 'GAP_PRICE' ? 'Giá chưa đến mốc' : 'Thiếu BCTC'}
                </Badge>
              </div>
              <div>
                <span>Số phiên giá canonical</span>
                <b>{selectedDetail.dailyPrices.toLocaleString('vi-VN')}</b>
              </div>
              <div>
                <span>Dải ngày giá hiện có</span>
                <b>{selectedDetail.firstPrice} → {selectedDetail.lastPrice}</b>
              </div>
              <div>
                <span>Báo cáo tài chính</span>
                <b>{selectedDetail.canonicalStatements} báo cáo</b>
              </div>
            </div>
          </div>

          <div className="detail-section">
            <div className="eyebrow">PHÂN TÍCH KHOẢNG THIẾU TỪ BACKEND (LỊCH GIAO DỊCH CHUẨN)</div>
            {gapsQuery.isFetching ? (
              <p className="subtle">Đang đối chiếu lịch giao dịch sàn...</p>
            ) : gapsQuery.isError ? (
              <p className="state-error" role="alert">Chưa đối chiếu được lịch giao dịch: {gapsQuery.error.message} <button className="light-button" onClick={() => void gapsQuery.refetch()}>Thử lại đối chiếu</button></p>
            ) : gapsQuery.data ? (
              <div style={{ marginTop: '0.5rem' }}>
                <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                  <div>
                    <span className="subtle" style={{ fontSize: '0.75rem' }}>Khoảng đối chiếu: </span>
                    <b>{gapsQuery.data.from} → {gapsQuery.data.to}</b>
                  </div>
                  <div>
                    <span className="subtle" style={{ fontSize: '0.75rem' }}>Tổng phiên sàn: </span>
                    <b>{gapsQuery.data.totalCalendarDays ?? '—'}</b>
                  </div>
                  <div>
                    <span className="subtle" style={{ fontSize: '0.75rem' }}>Đã có canonical: </span>
                    <b>{gapsQuery.data.presentDays ?? '—'}</b>
                  </div>
                  <div>
                    <span className="subtle" style={{ fontSize: '0.75rem' }}>Số phiên thiếu: </span>
                    <strong style={{ color: gapsQuery.data.missingCount > 0 ? 'var(--negative, #ef4444)' : 'var(--positive, #10b981)' }}>
                      {gapsQuery.data.missingCount} phiên
                    </strong>
                  </div>
                </div>
                {gapsQuery.data.missingDates && gapsQuery.data.missingDates.length > 0 ? (
                  <div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--negative, #ef4444)' }}>Các phiên thiếu theo lịch:</span>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: 4 }}>
                      {gapsQuery.data.missingDates.map(d => (
                        <Badge key={d} tone="red">{d}</Badge>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="subtle" style={{ color: 'var(--positive, #10b981)', margin: '0.25rem 0' }}>
                    {gapsQuery.data.totalCalendarDays ? 'Không thiếu phiên theo lịch đã có.' : 'Chưa có lịch giao dịch để đối chiếu.'}
                  </p>
                )}
              </div>
            ) : (
              <p className="subtle">Chưa có dữ liệu phân tích khoảng thiếu.</p>
            )}
          </div>

          <div className="detail-section">
            <div className="eyebrow">CẤU HÌNH BÙ ĐẮP BÁO CÁO TÀI CHÍNH</div>
            <div className="admin-form-grid">
              <label>Loại BCTC
                <select
                  value={selectedStatementType}
                  onChange={e => setSelectedStatementType(e.target.value)}
                >
                  <option value="balance_sheet">Cân đối kế toán</option>
                  <option value="income_statement">Kết quả kinh doanh</option>
                  <option value="cash_flow">Lưu chuyển tiền tệ</option>
                </select>
              </label>
              <label>Kỳ báo cáo
                <select
                  value={selectedPeriod}
                  onChange={e => setSelectedPeriod(e.target.value)}
                >
                  <option value="quarter">Theo quý</option>
                  <option value="year">Theo năm</option>
                </select>
              </label>
              <label>Nguồn cung cấp
                <select
                  value={selectedSource}
                  onChange={e => setSelectedSource(e.target.value)}
                >
                  {statementProviders.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
            </div>
            {capabilities.isError && <p className="subtle" role="status">Chưa đọc được danh sách nguồn hỗ trợ từ dịch vụ Python. Danh sách trên là mặc định, chưa xác nhận nguồn có hỗ trợ báo cáo này.</p>}
          </div>

          <div className="detail-section">
            <div className="eyebrow">HÀNH ĐỘNG KHẮC PHỤC QUA WORKFLOW</div>
            <p>
              Chọn hành động để chuyển thẳng sang màn hình <strong>Luồng dữ liệu</strong> kèm các tham số đã được điền sẵn:
            </p>
            <div className="toolbar" style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem' }}>
              <button
                className="primary-button"
                disabled={gapsQuery.isFetching || (gapsQuery.isSuccess && gapsQuery.data.totalCalendarDays ? !missingDates.length : selectedDetail.status !== 'GAP_PRICE')}
                onClick={() => {
                  remediatePrice(selectedDetail.symbol, selectedDetail.exchange, selectedDetail.lastPrice, missingDates);
                }}
              >
                <PlayCircle size={15} style={{ marginRight: 4 }} />
                Mở luồng bù đắp giá ({selectedDetail.symbol})
              </button>
              <button
                className="light-button"
                onClick={() => {
                  remediateStatement(selectedDetail.symbol, selectedDetail.exchange, selectedStatementType, selectedPeriod, selectedSource);
                }}
              >
                <Database size={15} style={{ marginRight: 4 }} />
                Mở luồng lấy BCTC ({selectedDetail.symbol})
              </button>
            </div>
          </div>
        </Drawer>
      )}
    </Panel>
  );
}
