export function windowedRange({
  total,
  scrollTop = 0,
  height = 600,
  itemHeight = 40,
  columns = 1,
  overscan = 3,
}) {
  if (total <= 0) return { start: 0, end: 0 };
  const perRow = Math.max(1, columns);
  const rowHeight = Math.max(1, itemHeight);
  const firstRow = Math.floor(scrollTop / rowHeight);
  const rowsVisible = Math.ceil(height / rowHeight);
  const start = Math.max(0, (firstRow - overscan) * perRow);
  const end = Math.min(total, (firstRow + rowsVisible + overscan) * perRow);
  return { start, end };
}
