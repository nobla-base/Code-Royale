"use client";

import { supabase } from "./supabase-browser";

/**
 * In-memory TTL cache for GET requests. Keeps the dashboard from hitting the
 * API (and Supabase) on every poll tick — only one fetch per TTL window.
 */
const cache = new Map<string, { data: unknown; expiresAt: number }>();

// The browser client writes the auth cookie when it refreshes the session.
// Without waiting for that, the first authorized call after a cold load can
// arrive with a stale cookie and 401. One shared promise per page.
let sessionReady: Promise<unknown> | null = null;
function ensureSession() {
  if (!sessionReady) {
    sessionReady = supabase.auth.getSession().catch(() => null);
  }
  return sessionReady;
}

export async function cachedFetch<T>(
  url: string,
  { ttlMs = 60_000 }: { ttlMs?: number } = {},
): Promise<T | null> {
  const now = Date.now();
  const hit = cache.get(url);
  if (hit && hit.expiresAt > now) {
    return hit.data as T;
  }

  try {
    await ensureSession();
    let res = await fetch(url, { cache: "no-store" });
    // The browser client finishes restoring/refreshing the session a moment
    // after mount, so the first authorized calls can 401. Ride it out briefly
    // instead of leaving the dashboard blank until the next poll.
    for (const delay of [300, 800, 1500, 3000, 5000]) {
      if (res.status !== 401) break;
      await new Promise((resolve) => setTimeout(resolve, delay));
      res = await fetch(url, { cache: "no-store" });
    }
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    cache.set(url, { data, expiresAt: now + ttlMs });
    return data;
  } catch {
    return null;
  }
}

export function clearCachedFetch() {
  cache.clear();
}