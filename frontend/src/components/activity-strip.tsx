type DailyPoint = { date: string; count: number };

const MAX_SEGMENTS = 12;
// Blue -> violet -> pink, the same sweep as the activity reference.
const HUE_START = 224;
const HUE_END = 330;

function formatDay(iso: string) {
  const date = new Date(`${iso}T00:00:00Z`);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function hueAt(index: number, length: number) {
  if (length <= 1) return HUE_START;
  return Math.round(HUE_START + ((HUE_END - HUE_START) * index) / (length - 1));
}

export function ActivityStrip({
  daily,
  totalGames,
}: {
  daily: DailyPoint[];
  totalGames: number;
}) {
  const days = daily.length > 0 ? daily : [{ date: new Date().toISOString().slice(0, 10), count: 0 }];

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">Your Activity</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Matches and practice runs, every day since you joined.
          </p>
        </div>
        <span className="text-sm text-muted-foreground">
          <span className="font-mono font-semibold text-foreground">{totalGames.toLocaleString()}</span>{" "}
          {totalGames === 1 ? "game" : "games"}
        </span>
      </div>

      {totalGames === 0 ? (
        <div className="mt-5 flex h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border/60 text-center">
          <span className="text-sm text-muted-foreground">No games yet</span>
          <span className="text-xs text-muted-foreground/70">
            A block appears here for every match and practice run.
          </span>
        </div>
      ) : (
        <div
          className="mt-5 flex h-24 items-end gap-[3px]"
          role="img"
          aria-label={`Daily games played since signup: ${totalGames} total`}
        >
        {days.map((day, index) => {
          const filled = Math.min(day.count, MAX_SEGMENTS);
          const color = `hsl(${hueAt(index, days.length)} 78% 60%)`;
          return (
            <div
              key={day.date}
              title={`${formatDay(day.date)} — ${day.count} ${day.count === 1 ? "game" : "games"}`}
              className="flex h-full min-w-[2px] max-w-[18px] flex-1 flex-col justify-end gap-[2px]"
            >
              {filled === 0 ? (
                <span className="h-[5px] w-full rounded-[1px] bg-muted-foreground/20" />
              ) : (
                Array.from({ length: filled }).map((_, segment) => (
                  <span
                    key={`f-${segment}`}
                    className="h-[5px] w-full rounded-[1px]"
                    style={{ backgroundColor: color }}
                  />
                ))
              )}
            </div>
          );
        })}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Joined {formatDay(days[0].date)}</span>
        <span>Today</span>
      </div>
    </section>
  );
}
