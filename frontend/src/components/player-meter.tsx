"use client";

import { useEffect, useState } from "react";

import { cachedFetch } from "../lib/cached-fetch";

type Meter = { streak: number; rating: number };

export function PlayerMeter() {
  const [meter, setMeter] = useState<Meter | null>(null);

  useEffect(() => {
    let alive = true;

    void cachedFetch<{ streakDays?: number; rating?: number }>("/api/profile/progress", {
      ttlMs: 60_000,
    }).then((json) => {
      if (!alive || !json) return;
      setMeter({
        streak: typeof json.streakDays === "number" ? json.streakDays : 0,
        rating: typeof json.rating === "number" ? json.rating : 0,
      });
    });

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
