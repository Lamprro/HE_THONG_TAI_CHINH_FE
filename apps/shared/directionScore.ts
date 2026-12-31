const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });

/** Direction with its raw score. A score of exactly 0 or 1 is a yes/no rule of the selected baseline model, not a probability. */
export function directionScore(direction: 'UP' | 'NOT_UP', raw: string | number | null | undefined): string {
  const label = direction === 'UP' ? 'Tăng' : 'Không tăng';
  if (raw === null || raw === undefined || raw === '' || !Number.isFinite(Number(raw))) return label + ' · Chưa có điểm';
  const score = Number(raw);
  return label + (score === 0 || score === 1 ? ' · Theo quy tắc có/không, không có điểm' : ' · Điểm ' + number.format(score));
}
