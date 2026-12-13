"use client";

import { useEffect, useState } from "react";

type Meter = { streak: number; rating: number };

let cache: { at: number; value: Meter } | null = null;
const TTL_MS = 60_000;

export function PlayerMeter() {
  const [meter, setMeter] = useState<Meter | null>(() =>
    cache && Date.now() - cache.at < TTL_MS ? cache.value : null,
  );

  useEffect(() => {
    if (cache && Date.now() - cache.at < TTL_MS) {
      setMeter(cache.value);
      return;
    }

    let alive = true;

    const load = async () => {
      // The session cookie can still be refreshing on a cold load; one retry
      // keeps the chips from disappearing for the rest of the page visit.
      let res = await fetch("/api/profile/progress", { cache: "no-store" });
      if (res.status === 401) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        res = await fetch("/api/profile/progress", { cache: "no-store" });
      }
      if (!res.ok) return;
      const json = await res.json();
      if (!alive || !json) return;
      const value: Meter = {
        streak: typeof json.streakDays === "number" ? json.streakDays : 0,
        rating: typeof json.rating === "number" ? json.rating : 0,
      };
      cache = { at: Date.now(), value };
      setMeter(value);
    };

    void load().catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  if (!meter) return null;

  return (
    <div className="hidden items-center gap-2 sm:flex">
      <span
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/70 bg-background/40 px-2.5 text-xs text-muted-foreground"
        title="Consecutive days with a solved problem"
      >
        <span className="font-mono text-sm font-semibold text-foreground">{meter.streak}</span>
        day streak
      </span>
      <span
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/70 bg-background/40 px-2.5 text-xs text-muted-foreground"
        title="Your rating"
      >
        <span className="font-mono text-sm font-semibold text-foreground">
          {meter.rating.toLocaleString()}
        </span>
        rating
      </span>
    </div>
  );
}
