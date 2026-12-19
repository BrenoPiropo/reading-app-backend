export const MAX_DB_INT = 2147483647;

export function isCivilDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isPage(value: unknown, minimum = 1): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= minimum && value <= MAX_DB_INT;
}

interface PageRange { startPage: number; endPage: number }

/** Legacy startPage=0 is interpreted as page 1; invalid/outside intervals are excluded/clipped. */
export function readingMetrics(totalPages: number, currentPage: number, sessions: PageRange[] = []) {
  const total = isPage(totalPages) ? totalPages : 0;
  const position = Math.min(total, Math.max(0, Number(currentPage) || 0));
  const ranges = sessions.flatMap(s => {
    if (!Number.isInteger(s.startPage) || !Number.isInteger(s.endPage) || s.startPage < 0) return [];
    const start = Math.max(1, s.startPage), end = Math.min(total, s.endPage);
    return end >= start ? [{ start, end }] : [];
  }).sort((a, b) => a.start - b.start || a.end - b.end);
  const pagesRead = ranges.reduce((sum, r) => sum + r.end - r.start + 1, 0);
  let uniquePagesRead = 0, end = 0;
  for (const range of ranges) {
    uniquePagesRead += Math.max(0, range.end - Math.max(range.start, end + 1) + 1);
    end = Math.max(end, range.end);
  }
  return { position, pagesRead, uniquePagesRead, unreadPages: total - uniquePagesRead };
}
