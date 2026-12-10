"use client";

export interface DailyClickPoint {
  date: string;
  clicks: number;
}

export function ClickChart({ data }: { data: DailyClickPoint[] }) {
  const maxClicks = Math.max(1, ...data.map((d) => d.clicks));

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
      <h2 className="text-base font-semibold text-white mb-4">Daily Click Trend</h2>
      {data.length === 0 ? (
        <p className="text-sm text-slate-400">No click data in this period.</p>
      ) : (
        <div className="flex items-end gap-1 h-40 pt-4">
          {data.map((point) => {
            const heightPct = Math.round((point.clicks / maxClicks) * 100);
            return (
              <div
                key={point.date}
                className="flex-1 flex flex-col items-center justify-end h-full group relative"
                title={`${point.date}: ${point.clicks} clicks`}
              >
                <div
                  className="w-full rounded-t bg-indigo-500/80 group-hover:bg-indigo-400 transition-all min-h-[2px]"
                  style={{ height: `${Math.max(2, heightPct)}%` }}
                />
              </div>
            );
          })}
        </div>
      )}
      {data.length > 0 && (
        <div className="flex justify-between text-[11px] text-slate-500 mt-2">
          <span>{data[0].date}</span>
          <span>{data[data.length - 1].date}</span>
        </div>
      )}
    </div>
  );
}
