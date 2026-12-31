// Only translate system messages. Never pass company names, article text or raw JSON here.
const messages: Record<string, string> = {
  'Public lineage projection only; raw bodies, headers and ingestion parameters are omitted. Source links with credentials, queries or fragments are not exposed.': 'Chỉ hiển thị thông tin nguồn công khai. Nội dung gốc, thông tin xác thực, tham số thu thập và đường dẫn chứa dữ liệu riêng tư được ẩn.',
  'Vietnam macro contract and observations are valid': 'Cấu trúc và số liệu vĩ mô Việt Nam hợp lệ.',
  'OHLC bounds are valid': 'Các mức giá nằm trong khoảng cao nhất và thấp nhất.',
  'OHLC bounds are invalid': 'Khoảng giá cao nhất và thấp nhất không hợp lệ.',
  'OHLC price is outside its range': 'Giá nằm ngoài khoảng cao nhất và thấp nhất.',
  'No OHLC object found': 'Không tìm thấy dữ liệu giá OHLC.',
  'Negative volume is invalid': 'Khối lượng giao dịch không được âm.',
  'No negative volume found': 'Không phát hiện khối lượng giao dịch âm.',
  'Financial statement rows are present': 'Báo cáo tài chính có dữ liệu.',
  'Financial statement response has no data rows': 'Nguồn báo cáo tài chính không trả về dòng dữ liệu nào.',
  'Financial statement data is malformed': 'Dữ liệu báo cáo tài chính sai định dạng.',
  'Source supplementary contract and identity valid': 'Dữ liệu bổ sung đúng cấu trúc và khớp với nguồn.',
  'Metadata evidence contract valid; UNKNOWN remains unverified': 'Thông tin nguồn hợp lệ. Các trường chưa xác định vẫn cần xác minh.',
  'Legacy payload has no metadata evidence contract': 'Dữ liệu cũ thiếu thông tin xác minh nguồn.',
  'No article URL has stored NEWS_DATA': 'Chưa có nội dung đã lưu cho các liên kết bài viết.',
  'News payload has no item to validate': 'Không có tin để kiểm tra.',
  'News item title is missing': 'Tin thiếu tiêu đề.',
  'News item link is missing or invalid': 'Tin thiếu liên kết hoặc liên kết không hợp lệ.',
  'News list is missing or malformed': 'Thiếu danh sách tin hoặc danh sách sai định dạng.',
  'News list contains a non-object item': 'Danh sách tin có phần tử sai định dạng.',
  'No news items to compare': 'Không có tin để đối chiếu.',
  'Every news item has a title': 'Tất cả tin đều có tiêu đề.',
  'News symbols match the source': 'Mã chứng khoán trong tin khớp với nguồn.',
  'News symbol differs from source_symbol': 'Mã chứng khoán trong tin khác mã nguồn.',
  'Source is not scoped to a symbol': 'Nguồn không gắn với một mã cụ thể.',
  'Article publication time is missing': 'Thiếu thời điểm công bố bài viết.',
  'Extracted article is incomplete': 'Nội dung trích xuất chưa đầy đủ.',
  'Invalid source page URL': 'Đường dẫn trang nguồn không hợp lệ.',
  'Article contains CafeF page chrome': 'Bài viết lẫn nội dung điều hướng của CafeF.',
  'Link metadata valid; no article content is asserted': 'Thông tin liên kết hợp lệ. Chưa xác minh nội dung bài viết.',
  'URL_ONLY: content rules do not apply; fetch/extraction diagnostics remain in raw metadata': 'Tin chỉ có liên kết. Bỏ qua luật nội dung và lưu thông tin trích xuất ở dữ liệu nguồn.',
  'Invalid code or symbol': 'Mã tra cứu không hợp lệ.',
  'A comma-separated code list is required': 'Hãy nhập danh sách mã phân cách bằng dấu phẩy.',
  'Code list is too long': 'Danh sách mã quá dài.',
  'No other NEWS_DATA raw payload for URL': 'Chưa có dữ liệu tin khác cho đường dẫn này.',
  'NEWS_DATA metadata types are valid': 'Các trường mô tả tin đúng kiểu dữ liệu.',
  'Source page content type is HTML text': 'Nội dung trang nguồn có định dạng HTML.',
  'HTML document contains visible body text': 'Trang HTML có nội dung văn bản hiển thị được.',
  'Publisher article fields were extracted': 'Đã trích xuất các trường của bài viết.',
  'No page body to inspect': 'Không có nội dung trang để kiểm tra.',
  'No configured block page marker in title/h1': 'Tiêu đề không có dấu hiệu trang chặn truy cập.',
  'Every financial statement item has a code or label': 'Mỗi chỉ tiêu tài chính đều có mã hoặc tên.',
  'Payload does not expose count/data array': 'Nguồn không cung cấp số lượng hoặc mảng dữ liệu.',
  'Count matches data array': 'Số lượng khớp với mảng dữ liệu.',
  'Envelope count does not match data array': 'Số lượng không khớp với mảng dữ liệu.',
  'News checksum is unique for this source': 'Tin không trùng với dữ liệu đã lấy từ nguồn này.',
  "Missing operation parameter.": "Thiếu tham số operation.",
  "Start date cannot be after end date.": "Ngày bắt đầu không được sau ngày kết thúc.",
  "The date range exceeds the limit for this operation.": "Khoảng thời gian truy vấn vượt quá giới hạn của operation.",
  "The security symbol contains unsupported characters.": "Mã chứng khoán chứa ký tự không được hỗ trợ.",
  "Missing operation, sourceUri or fetchedAt.": "Thiếu operation, sourceUri hoặc fetchedAt.",
  "Invalid version": "Phiên bản không hợp lệ",
  "Invalid page": "Trang không hợp lệ",
  "Invalid forecast history filters": "Bộ lọc lịch sử dự báo không hợp lệ",
  "Invalid security symbol": "Mã chứng khoán không hợp lệ",
  "No saved forecast for this symbol and exchange": "Chưa có bản dự báo đã lưu cho mã và sàn này",
  "Local AI is not configured": "Thiếu cấu hình Local AI",
  "The task state has changed": "Trạng thái tác vụ đã thay đổi",
  "Local AI record not found": "Không tìm thấy bản ghi Local AI",
  "Invalid Local AI request": "Dữ liệu yêu cầu Local AI không hợp lệ",
  "Could not connect to Local AI": "Không kết nối được Local AI",
  "Invalid request.": "Yêu cầu không hợp lệ.",
  "Database query timed out. Please retry or reduce the page size.": "Truy vấn dữ liệu quá lâu. Vui lòng thử lại hoặc giảm số bản ghi.",
  "An internal error occurred. Please try again later.": "Hệ thống đang gặp vấn đề. Vui lòng thử lại sau.",
  "Rejected by the data processing workflow": "Bị từ chối bởi workflow xử lý dữ liệu",
  "Could not reach the financial data service.": "Không thể gọi dịch vụ dữ liệu tài chính.",
  "The financial data service encountered an error. Please try again later.": "Dịch vụ dữ liệu tài chính đang gặp vấn đề. Vui lòng thử lại sau.",
  "upstream_path must be a safe relative path.": "upstream_path phải là đường dẫn tương đối an toàn.",
  "The financial data service timed out. Please try again later.": "Dịch vụ dữ liệu tài chính phản hồi quá thời gian. Vui lòng thử lại sau.",
  "The financial data service is unavailable. Please try again later.": "Dịch vụ dữ liệu tài chính hiện không khả dụng. Vui lòng thử lại sau.",
  "The data provider rate limit was reached. Please try again later.": "Nhà cung cấp dữ liệu đang giới hạn số lần gọi. Vui lòng thử lại sau.",
  "The financial data service is temporarily unavailable. Please try again later.": "Dịch vụ dữ liệu tài chính đang tạm thời không khả dụng. Vui lòng thử lại sau.",
  "Merge not applied; account and guest lists are unchanged. Free space in the watchlist and retry.": "Chưa gộp: danh sách tài khoản và danh sách khách đều giữ nguyên. Hãy bớt mã trong danh sách (tối đa 100) rồi thử lại.",
  "Account items saved; guest watchlist cleanup was not confirmed. Retry the merge.": "Đã lưu các mã vào tài khoản nhưng chưa xác nhận dọn danh sách khách. Hãy thử lại, mã sẽ không bị trùng.",
  "Guest watchlist could not be read; it has been retained.": "Chưa đọc được danh sách khách; danh sách này vẫn được giữ lại.",
  "Username already exists": "Tên đăng nhập đã tồn tại",
  "Email is already in use": "Email đã được sử dụng",
  "Event stream connection limit reached.": "Đã đạt giới hạn kết nối theo dõi.",
  "Saved financial statement not found": "Không tìm thấy báo cáo tài chính vừa ghi",
  "This forecast run is no longer eligible for retry.": "Lượt dự báo này không còn đủ điều kiện chạy lại.",
  "interval must be 1d or snapshot": "interval phải là 1d hoặc snapshot",
  "Only daily index candles (1D) are supported": "Chỉ hỗ trợ nến chỉ số theo ngày (1D)",
  "Index price row must be an object": "Dòng giá chỉ số phải là object",
  "Index member row must be an object": "Dòng thành viên phải là object",
  "Invalid index member symbol": "Mã chứng khoán thành viên không hợp lệ",
  "Index payload requires a non-empty data array": "Payload chỉ số thiếu mảng data không rỗng",
  "Count does not match the number of data rows": "count không khớp số dòng data",
  "Missing or invalid index code": "Thiếu mã chỉ số hợp lệ",
  "Index code does not match the request": "Mã chỉ số trong payload khác mã của yêu cầu",
  "Missing index trading timestamp": "Thiếu thời điểm giao dịch của chỉ số",
  "Version has no raw INDEX_OHLCV payload": "Version không có raw INDEX_OHLCV",
  "A data version contains multiple raw payload types": "Một data version chứa nhiều loại raw payload",
  "Version has no raw INDEX_MEMBERS payload": "Version không có raw INDEX_MEMBERS",
  "Snapshot predates the processed membership history": "Snapshot cũ hơn lịch sử membership đã xử lý",
  "Multiple open memberships for the same index and security": "Nhiều membership đang mở cho cùng index/security",
  "Snapshot predates the open membership": "Snapshot cũ hơn membership đang mở",
  "Cannot close a membership on its opening date. Reconcile the snapshot first.": "Không thể đóng membership trong chính ngày mở; cần đối soát snapshot",
  "Data version not found": "Không tìm thấy data version",
  "Data version is no longer ACTIVE for MARKET_INDEX": "Data version không còn ACTIVE thuộc MARKET_INDEX",
  "Saved index candle not found": "Không tìm thấy nến chỉ số vừa ghi",
  "Unsupported index workflow": "Workflow index không được hỗ trợ",
  "Only QUOTE or OHLCV payloads are supported": "Chỉ hỗ trợ payload QUOTE hoặc OHLCV",
  "Price payload requires a non-empty data array": "Payload giá thiếu mảng data không rỗng",
  "Payload symbol does not match source_symbol": "Mã trong payload khác source_symbol",
  "Price row must be an object": "Dòng giá phải là object",
  "Data row symbol differs from the requested symbol": "Dòng dữ liệu chứa mã khác mã yêu cầu",
  "Missing trading date or timestamp": "Thiếu ngày/thời điểm giao dịch",
  "OHLCV only supports the 1d interval": "OHLCV hiện chỉ hỗ trợ interval 1d",
  "Missing or invalid security symbol": "Thiếu mã chứng khoán hợp lệ",
  "Data version has no raw payload": "Data version không có raw payload",
  "Unexpected payload type for MARKET_PRICE": "Data version MARKET_PRICE chứa loại payload không phù hợp",
  "Data version is no longer ACTIVE for MARKET_PRICE": "Data version không còn ACTIVE thuộc MARKET_PRICE",
  "Raw payload security_id not found": "Không tìm thấy security_id của raw payload",
  "security_id does not match the payload symbol": "security_id không khớp symbol của payload",
  "Saved price not found": "Không tìm thấy giá vừa ghi",
  "Unsupported market price workflow": "Workflow market price không được hỗ trợ",
  "Invalid Local AI result for the selected symbol": "Kết quả Local AI không hợp lệ cho mã đã chọn",
  "The watchlist limit of 100 symbols has been reached.": "Danh sách theo dõi đã đạt tối đa 100 mã.",
  "Could not save the guest watchlist session.": "Không thể lưu phiên theo dõi tạm thời.",
  "This version has already been written to the target table.": "Phiên bản này đã được ghi vào bảng đích.",
  "No error details available": "Không xác định được chi tiết lỗi",
  "Severity must be CRITICAL, ERROR, WARNING or INFO": "Severity phải thuộc CRITICAL, ERROR, WARNING hoặc INFO",
  "Index missing from market_indices": "Chưa có chỉ số trong market_indices",
  "Index price data is valid": "Dữ liệu giá chỉ số hợp lệ",
  "Index member missing from securities": "Chưa có mã chứng khoán thành viên trong securities",
  "Index membership snapshot is valid": "Snapshot thành viên chỉ số hợp lệ",
  "Security missing or mismatched in securities": "Chưa có hoặc không khớp mã chứng khoán trong securities",
  "QUOTE/OHLCV data is valid": "Dữ liệu QUOTE/OHLCV hợp lệ",
  "Some documents could not be read or saved. See the manifest. An administrator must review the scope before approval.": "Một số tài liệu không được đọc/lưu; xem manifest. Admin phải kiểm tra phạm vi trước khi duyệt.",
  "No upstream error marker": "Không phát hiện dấu hiệu lỗi từ nguồn.",
  "Data-bearing raw response envelope is complete": "Dữ liệu nguồn có đầy đủ các trường bắt buộc.",
  "Data-bearing raw response envelope is incomplete": "Dữ liệu nguồn thiếu trường bắt buộc.",
  "Source page body is present": "Trang nguồn có nội dung.",
  "Source page HTTP status is successful": "Truy cập trang nguồn thành công.",
  "No negative price found": "Không phát hiện giá âm.",
  "Negative price is invalid": "Giá không được âm.",
  "Payload contains an upstream error message": "Dữ liệu chứa thông báo lỗi từ nguồn.",
  "Payload contains an upstream error marker": "Dữ liệu có dấu hiệu lỗi từ nguồn.",
  "News list structure is valid": "Cấu trúc danh sách tin hợp lệ.",
  "Every news item has a valid source link": "Tất cả tin đều có liên kết nguồn hợp lệ.",
  "Requested and final page URLs are valid": "Đường dẫn yêu cầu và đường dẫn đích đều hợp lệ.",
  "No repeated valid URL within the news list": "Không có liên kết hợp lệ bị lặp trong danh sách tin.",
  "Provided publication dates are valid": "Ngày công bố hợp lệ.",
  "No publication date provided": "Nguồn chưa cung cấp ngày công bố.",
  "Password exceeds 72 bytes": "Mật khẩu vượt quá 72 byte.",
  "Account unavailable": "Tài khoản không khả dụng.",
  "Invalid username or password": "Tên đăng nhập hoặc mật khẩu không đúng.",
  "User role unavailable": "Chưa cấu hình quyền người dùng.",
  "Invalid page or size (1..500)": "Trang không hợp lệ hoặc số dòng mỗi trang nằm ngoài khoảng 1–500.",
  "Search is limited to 100 characters": "Từ khóa tìm kiếm tối đa 100 ký tự.",
  "Exact filter is limited to 200 characters": "Giá trị bộ lọc tối đa 200 ký tự.",
  "Dataset is not available in the admin browser": "Bảng này chưa hỗ trợ tra cứu trên trang quản trị.",
  "Dataset has no status filter": "Bảng này không hỗ trợ lọc trạng thái.",
  "Dataset has no ingestion run filter": "Bảng này không hỗ trợ lọc theo lượt lấy dữ liệu.",
  "Security is ambiguous; specify exchange": "Mã có trên nhiều sàn. Hãy chọn sàn cụ thể.",
  "Overview exceeds 500 listings; filter by exchange": "Có hơn 500 mã. Hãy lọc theo sàn.",
  "Data version is no longer pending review": "Phiên bản này không còn chờ duyệt.",
  "Request JSON is malformed or a field has an invalid type/date/enum value": "Nội dung gửi lên sai định dạng hoặc có trường không hợp lệ.",
  "Duplicate news raw payload; no new data version will be created": "Dữ liệu tin trùng lặp. Hệ thống sẽ bỏ qua bước tạo phiên bản mới.",
  "Canonical data updated": "Dữ liệu chuẩn đã được cập nhật.",
  "Statement has no metadata stating its currency and unit_scale": "Báo cáo tài chính thiếu thông tin tiền tệ và đơn vị tính.",
  "Statement does not state a verified currency and unit_scale": "Báo cáo tài chính chưa nêu rõ tiền tệ và đơn vị tính.",
  "Currency and unit_scale stated with evidence; other UNKNOWN metadata remains unverified": "Tiền tệ và đơn vị tính có căn cứ. Các thông tin chưa xác định khác vẫn cần xác minh.",
  "The database was busy or timed out; the operation can be retried": "Cơ sở dữ liệu bận hoặc quá thời gian. Có thể chạy lại thao tác.",
  "The database refused the data: a constraint was violated": "Cơ sở dữ liệu từ chối dữ liệu vì vi phạm ràng buộc.",
  "The database operation failed": "Thao tác với cơ sở dữ liệu bị lỗi.",
  "Internal processing error": "Lỗi xử lý bên trong hệ thống.",
  "The guest watchlist is busy. Please retry.": "Danh sách theo dõi đang được cập nhật. Vui lòng thử lại."
};

const prefixes: Record<string, string> = {
  'No executor registered for ': 'Chưa có bộ xử lý cho ',
  'Rule applies only to ': 'Luật chỉ áp dụng cho ',
  'Expected one of ': 'Hãy chọn một giá trị trong ',
  "Missing symbol for operation ": "Thiếu mã chứng khoán symbol cho thao tác ",
  "Missing provider for operation ": "Thiếu nhà cung cấp provider cho thao tác ",
  "Invalid HTTP status: ": "Mã HTTP không hợp lệ: ",
  "Local AI returned HTTP ": "Local AI trả HTTP ",
  "Unsupported proxy provider: ": "Nhà cung cấp proxy không được hỗ trợ: ",
  "Unsupported equity provider: ": "Nhà cung cấp dữ liệu chứng khoán không được hỗ trợ: ",
  "Missing parameter ": "Thiếu tham số ",
  "Unsupported financial statement type: ": "Loại báo cáo tài chính không được hỗ trợ: ",
  "Data source not found: ": "Không tìm thấy data source: ",
  "Security symbol not found: ": "Không tìm thấy mã chứng khoán: ",
  "Index code not found: ": "Không tìm thấy mã chỉ số: ",
  "Duplicate index candle timestamp in payload: ": "Trùng thời điểm nến chỉ số trong cùng payload: ",
  "Invalid index OHLC values at ": "OHLC của chỉ số không hợp lệ tại ",
  "Negative volume or trading value at ": "Khối lượng hoặc giá trị giao dịch âm tại ",
  "Index member weight outside 0..1: ": "Tỷ trọng thành viên ngoài khoảng 0..1: ",
  "Duplicate index member with different weights: ": "Trùng mã thành viên với tỷ trọng khác nhau: ",
  "Invalid index timestamp: ": "Thời điểm chỉ số không hợp lệ: ",
  "Missing numeric field: ": "Thiếu trường số: ",
  "Unknown security symbol: ": "Chưa có securities.symbol: ",
  "Unknown market index code: ": "Chưa có market_indices.code: ",
  "Conflicting data for the same timestamp and interval: ": "Xung đột dữ liệu trùng thời điểm/interval: ",
  "Invalid price timestamp: ": "Thời điểm giá không hợp lệ: ",
  "Invalid OHLC values at ": "Quan hệ OHLC không hợp lệ tại ",
  "Missing field ": "Thiếu trường ",
  "Closing price ": "Giá đóng cửa ",
  "Data version not found: ": "Không tìm thấy data version: ",
  "Validation rule not found: ": "Không tìm thấy luật validation: ",
  "Unknown query parameter: ": "Tham số không được hỗ trợ: ",
  "The database refused the data: constraint ": "Cơ sở dữ liệu từ chối dữ liệu vì vi phạm ràng buộc ",
  "Upstream returned HTTP ": "Nguồn dữ liệu trả HTTP ",
  "Repeated query parameter: ": "Tham số bị lặp: ",
  "Unsupported dataset filter: ": "Bảng này không hỗ trợ bộ lọc: ",
  "Unsupported query options for ": "Tham số không phù hợp với thao tác "
};

const categories: Record<string, string> = {
  DB_TIMEOUT: 'Truy vấn dữ liệu quá lâu. Vui lòng thử lại hoặc giảm số bản ghi.',
  TIMEOUT: 'Nguồn dữ liệu phản hồi quá lâu. Vui lòng thử lại sau.',
  RATE_LIMIT: 'Đã đạt giới hạn lượt gọi. Vui lòng thử lại sau.',
  TRANSPORT: 'Không kết nối được nguồn dữ liệu.',
  PROTOCOL: 'Nguồn dữ liệu trả về phản hồi không hợp lệ.',
  UPSTREAM_CLIENT: 'Nguồn dữ liệu từ chối yêu cầu. Hãy kiểm tra tham số.',
  UPSTREAM_SERVER: 'Nguồn dữ liệu đang gặp lỗi. Vui lòng thử lại sau.',
  AUTH_UNAVAILABLE: 'Dịch vụ đăng nhập tạm thời không khả dụng.',
  ADMIN_ACCESS_DENIED: 'Tài khoản không có quyền thực hiện thao tác này.',
  UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
  METHOD_NOT_ALLOWED: 'Phương thức gửi yêu cầu không được hỗ trợ.',
  DATA_REJECTED: 'Dữ liệu bị từ chối vì chưa đạt kiểm định.',
  INTERNAL_ERROR: 'Hệ thống đang gặp lỗi. Vui lòng thử lại sau.',
  VALIDATION: 'Dữ liệu gửi lên chưa hợp lệ. Hãy kiểm tra các trường đã nhập.',
};

// The backend appends the trainer's redacted reason to these summaries; the reason itself stays as received.
const reasoned = ['Invalid Local AI request', 'The task state has changed'];

function translate(text: string): string | undefined {
  if (Object.hasOwn(messages, text)) return messages[text];
  const summary = reasoned.find(item => text.startsWith(item + ': '));
  if (summary) return messages[summary] + ': ' + text.slice(summary.length + 2);
  if (text.startsWith('Skipped ') && text.includes(' records in ')) {
    return text.replace(/^Skipped /, 'Bỏ qua ').replace(' records in ', ' bản ghi trong ')
      .replace('target table', 'bảng đích').replace(' unchanged', ' bản ghi không thay đổi')
      .replace(' from a lower-priority source', ' bản ghi từ nguồn ưu tiên thấp hơn')
      .replace(' older than the stored observation', ' bản ghi cũ hơn dữ liệu đã lưu');
  }
  const workflow = /^Workflow (\w+) could not write data: (.+)$/.exec(text);
  if (workflow) return 'Luồng ' + workflow[1] + ' không thể ghi dữ liệu. ' + (translate(workflow[2]) ?? workflow[2]);
  const build = /^(\w+) (failed for|rejected) version (\S+?): (.+)$/.exec(text);
  if (build) return 'Luồng ' + build[1] + (build[2] === 'rejected' ? ' từ chối phiên bản ' : ' gặp lỗi ở phiên bản ') + build[3] + ': ' + (translate(build[4]) ?? build[4]);
  const traced = /^(.+) \(trace (\S+)\)$/.exec(text);
  if (traced) return (translate(traced[1]) ?? traced[1]) + ' (mã theo dõi ' + traced[2] + ')';
  const symbol = /^Symbol not found: (.+) on provider (.+)\. Please check the security symbol\.$/.exec(text);
  if (symbol) return 'Không tìm thấy mã ' + symbol[1] + ' tại nguồn ' + symbol[2] + '.';
  const field = /^Field (\S+) must be (numeric|a finite number)$/.exec(text);
  if (field) return 'Trường ' + field[1] + (field[2] === 'numeric' ? ' phải là số.' : ' phải là số hữu hạn.');
  if (text.endsWith(' cannot be negative')) return text.replace(' cannot be negative', ' không được âm');
  for (const [key, value] of Object.entries(prefixes)) {
    if (text.startsWith(key)) return value + text.slice(key.length).replace(' for operation ', ' cho thao tác ');
  }
}

// Audit records may contain historical messages. Keep unrecognized diagnostics available to admins.
export function systemMessage(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '—';
  return translate(raw) ?? raw;
}

type ApiFailure = { code?: string; category?: string; message?: string; field?: string };
export function apiMessage(error: ApiFailure | null, status: number, fallback?: string): string {
  const code = error?.code ?? error?.category ?? '';
  const field = error?.field;
  if (field && code === 'MISSING_PARAMETER') return 'Thiếu tham số ' + field + '.';
  if (field && (code === 'INVALID_FIELD' || code === 'INVALID_PARAMETER')) return 'Giá trị của trường ' + field + ' không hợp lệ.';
  if (Object.hasOwn(categories, code) && code !== 'VALIDATION') return categories[code];
  const known = typeof error?.message === 'string' ? translate(error.message) : undefined;
  if (known) return known;
  if (code === 'VALIDATION') return categories.VALIDATION;
  if (fallback) return fallback;
  switch (status) {
    case 400: return 'Yêu cầu không hợp lệ. Hãy kiểm tra thông tin đã nhập.';
    case 401: return 'Phiên đăng nhập đã hết hạn hoặc chưa xác thực. Hãy đăng nhập lại.';
    case 403: return 'Bạn không có quyền thực hiện thao tác này.';
    case 404: return 'Không tìm thấy dữ liệu theo yêu cầu.';
    case 409: return 'Dữ liệu đã thay đổi hoặc bị trùng. Hãy tải lại để kiểm tra.';
    case 422: return 'Dữ liệu chưa đáp ứng điều kiện xử lý.';
    case 429: return categories.RATE_LIMIT;
    default: return 'Không thể xử lý yêu cầu (HTTP ' + status + '). Vui lòng thử lại sau.';
  }
}
