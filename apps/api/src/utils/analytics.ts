export interface DailyClickPoint {
  date: string;
  clicks: number;
}

export function parseDaysParam(raw: unknown, fallback = 30): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(Math.floor(parsed), 365);
}

export function getSinceDate(days: number): Date {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (days - 1));
  return since;
}

export function bucketClicksByDay(timestamps: Date[], days: number): DailyClickPoint[] {
  const counts = new Map<string, number>();
  const start = getSinceDate(days);

  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    counts.set(d.toISOString().slice(0, 10), 0);
  }

  for (const ts of timestamps) {
    const key = ts.toISOString().slice(0, 10);
    if (counts.has(key)) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries()).map(([date, clicks]) => ({ date, clicks }));
}
