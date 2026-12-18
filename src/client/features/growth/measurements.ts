export const rate = (count: number, eligible: number) =>
  eligible > 0 ? count / eligible : null;

export function compareWindows(
  points: { date: string; value: number; partial: boolean }[],
  date: string,
  days: number,
) {
  const byDate = new Map(
    points.filter((p) => !p.partial).map((p) => [p.date, p.value]),
  );
  const at = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(at)) return null;
  const day = (offset: number) =>
    byDate.get(new Date(at + offset * 86400000).toISOString().slice(0, 10));
  let before = 0,
    after = 0;
  for (let i = 1; i <= days; i++) {
    const left = day(-i),
      right = day(i);
    if (left === undefined || right === undefined) return null;
    before += left;
    after += right;
  }
  return { before, after };
}
