import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase";
import { serverCached } from "@/lib/server-cache";

type DailyPoint = { date: string; count: number };

type ProgressSummary = {
  solvedProblems: number;
  totalProblems: number;
  streakDays: number;
  rating: number;
  joinedAt: string | null;
  totalGames: number;
  dailyActivity: DailyPoint[];
};

function toIsoDay(input: string): string {
  return input.slice(0, 10);
}

function computeConsecutiveDayStreak(daysDesc: string[]): number {
  if (daysDesc.length === 0) return 0;

  const daySet = new Set(daysDesc);
  let streak = 0;
  const cursor = new Date();

  while (true) {
    const isoDay = cursor.toISOString().slice(0, 10);
    if (!daySet.has(isoDay)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return streak;
}

/**
 * Every day from signup to today, oldest first, with the number of games
 * played that day. Multiplayer matches count once (seated in match_players)
 * and every practice submission counts as one run.
 */
function buildDailyActivity(
  joinedAt: string | null,
  timestamps: string[],
): { dailyActivity: DailyPoint[]; totalGames: number } {
  const counts = new Map<string, number>();
  for (const iso of timestamps) {
    const day = toIsoDay(iso);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const joinDay = joinedAt
    ? new Date(`${toIsoDay(joinedAt)}T00:00:00Z`)
    : new Date(today);
  // Never let a bad row produce an unbounded series.
  const start =
    (today.getTime() - joinDay.getTime()) / 86_400_000 > 730
      ? new Date(today.getTime() - 730 * 86_400_000)
      : joinDay;

  const dailyActivity: DailyPoint[] = [];
  let totalGames = 0;
  const cursor = new Date(start);
  while (cursor.getTime() <= today.getTime()) {
    const date = cursor.toISOString().slice(0, 10);
    const count = counts.get(date) ?? 0;
    totalGames += count;
    dailyActivity.push({ date, count });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { dailyActivity, totalGames };
}

export async function GET() {
  let supabase;

  try {
    supabase = await createSupabaseServerClient();
  } catch (error) {
    console.error("Supabase server client error", error);
    return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    return NextResponse.json({ error: authError.message }, { status: 401 });
  }

  if (!user?.id) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  // Keep the DB queries off Postgres for 60s per user — progress changes
  // slowly and the dashboard polls on an interval.
  const payload = await serverCached(`progress:${user.id}`, 60_000, async () => {
    const [
      { count: totalProblemsCount, error: totalProblemsError },
      { data: submissionRows, error: submissionsError },
      { data: seatRows, error: seatsError },
      { data: profileRow, error: profileError },
    ] = await Promise.all([
      supabase.from("practice_questions").select("id", { count: "exact", head: true }),
      supabase
        .from("practice_submissions")
        .select("question_id,created_at,passed")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      supabase.from("match_players").select("joined_at").eq("user_id", user.id),
      supabase.from("users").select("rating,created_at").eq("id", user.id).maybeSingle(),
    ]);

    if (totalProblemsError) {
      console.error("Failed to count practice questions", totalProblemsError);
      throw new Error("Failed to load progress");
    }

    const submissions = submissionRows ?? [];
    const seats = seatsError ? [] : (seatRows ?? []);
    const rating =
      !profileError && typeof profileRow?.rating === "number" ? profileRow.rating : 0;
    const joinedAt =
      !profileError && typeof profileRow?.created_at === "string"
        ? profileRow.created_at
        : null;

    // Solved problems and the streak stay keyed on passed submissions, exactly
    // as before — only the activity strip counts every run.
    const passed = submissions.filter((row) => row.passed === true);
    const solvedProblems = new Set(passed.map((row) => row.question_id)).size;
    const uniqueSolvedDaysDesc = Array.from(
      new Set(passed.map((row) => toIsoDay(row.created_at))),
    );
    const streakDays = computeConsecutiveDayStreak(uniqueSolvedDaysDesc);

    const timestamps = [
      ...submissions.map((row) => row.created_at),
      ...seats.map((row) => row.joined_at),
    ];
    const { dailyActivity, totalGames } = buildDailyActivity(joinedAt, timestamps);

    return {
      solvedProblems,
      totalProblems: totalProblemsCount ?? 0,
      streakDays,
      rating,
      joinedAt,
      totalGames,
      dailyActivity,
    } satisfies ProgressSummary;
  });

  return NextResponse.json(payload, { headers: { "cache-control": "private, max-age=60" } });
}
