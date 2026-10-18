export type DailyGoalItem = {
  id: string;
  text: string;
  done: boolean;
  time?: string | undefined;
};

export type DailyFocusSessionItem = {
  id: string;
  name: string;
  minutes: number;
  tag?: string | undefined;
  time?: string | undefined;
};

export type DailySpecialTask = {
  title: string;
  done: boolean;
};

export type DailyChallengeSnapshot = {
  activeName: string;
  day: number;
  totalDays: number;
  streak: number;
  completedToday?: boolean | undefined;
  checkedCount?: number | undefined;
  totalCount?: number | undefined;
};

export type DailyLog = {
  date: string; // YYYY-MM-DD format
  updatedAt: number;
  goals: DailyGoalItem[];
  goalsDone: number;
  goalsTotal: number;
  completionPct: number; // 0-100
  focusMinutes: number;
  focusSessions: DailyFocusSessionItem[];
  specialTask?: DailySpecialTask | null | undefined;
  challenge?: DailyChallengeSnapshot | undefined;
  spent?: number | undefined;
  notes?: string | undefined;
  mood?: "great" | "good" | "neutral" | "tired" | "rough" | undefined;
};

export type DailyHistoryMap = Record<string, DailyLog>;

/**
 * Returns date string in YYYY-MM-DD local format
 */
export function formatDateKey(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parse YYYY-MM-DD back into local Date
 */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

/**
 * Get date string offset by days (+1 for tomorrow, -1 for yesterday)
 */
export function getOffsetDateKey(baseDateKey: string, dayOffset: number): string {
  const d = parseDateKey(baseDateKey);
  d.setDate(d.getDate() + dayOffset);
  return formatDateKey(d);
}

export function getTodayDateKey(): string {
  return formatDateKey(new Date());
}

export function getYesterdayDateKey(): string {
  return getOffsetDateKey(getTodayDateKey(), -1);
}

export function isToday(key: string): boolean {
  return key === getTodayDateKey();
}

export function isYesterday(key: string): boolean {
  return key === getYesterdayDateKey();
}

export function isFuture(key: string): boolean {
  return key > getTodayDateKey();
}

/**
 * Human readable title for dates
 */
export function formatFriendlyDate(dateKey: string): string {
  if (isToday(dateKey)) return "Today";
  if (isYesterday(dateKey)) return "Yesterday";
  
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Full readable date with day of week
 */
export function formatLongDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Helper to calculate completion percentage
 */
export function calcPct(done: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((done / total) * 100);
}

/**
 * Clean initial state for everyday history (no static mock data)
 */
export function getDefaultHistorySeed(): DailyHistoryMap {
  return {};
}

/**
 * Checks if a log object contains legacy mock seed data
 */
export function isLegacyMockLog(log: unknown): boolean {
  if (!log || typeof log !== "object") return false;
  const str = JSON.stringify(log);
  return (
    str.includes("Complete Q4 priority planning") ||
    str.includes("Design system token review") ||
    str.includes("Deliverables implementation") ||
    str.includes("MongoDB indexing and query tuning") ||
    str.includes("Morning run & hydration") ||
    str.includes("Finalize quarterly objectives roadmap") ||
    str.includes("High energy day! Hit 80% completion") ||
    str.includes("yg-1") ||
    str.includes("fs-y1") ||
    str.includes("fs-2d1") ||
    str.includes("fs-3d1") ||
    str.includes("fs-4d1") ||
    str.includes("3dg-1") ||
    str.includes("4dg-1")
  );
}

/**
 * Strips legacy static mock logs without deleting real user history
 */
export function sanitizeHistoryLogs(
  history: DailyHistoryMap | null | undefined,
  options: { removePastDays?: boolean } = { removePastDays: false }
): DailyHistoryMap {
  if (!history || typeof history !== "object") return {};
  const todayKey = getTodayDateKey();
  const cleaned: DailyHistoryMap = {};

  for (const [dateKey, log] of Object.entries(history)) {
    if (!log || typeof log !== "object") continue;
    if (isLegacyMockLog(log)) continue;
    // When removePastDays is explicitly requested, remove dates before today
    if (options.removePastDays && dateKey < todayKey) continue;

    cleaned[dateKey] = log;
  }

  return cleaned;
}

/**
 * Retrieve yesterday's plan log or the most recent past plan log that contains goals
 */
export function getYesterdayPlanLog(history: DailyHistoryMap | null | undefined): DailyLog | null {
  if (!history) return null;
  const yesterdayKey = getYesterdayDateKey();
  if (history[yesterdayKey] && history[yesterdayKey].goals && history[yesterdayKey].goals.length > 0) {
    return history[yesterdayKey];
  }

  // Look for the most recent past date that has goals
  const todayKey = getTodayDateKey();
  const pastDates = Object.keys(history)
    .filter((k) => k < todayKey && history[k]?.goals && history[k]!.goals.length > 0)
    .sort((a, b) => b.localeCompare(a));

  if (pastDates.length > 0) {
    return history[pastDates[0]!] || null;
  }
  return null;
}

/**
 * Clones goals for today's new plan, resetting done state so they can be completed today
 */
export function cloneGoalsForToday(
  sourceGoals: DailyGoalItem[],
  options: { onlyIncomplete?: boolean } = {}
): DailyGoalItem[] {
  let list = sourceGoals;
  if (options.onlyIncomplete) {
    list = list.filter((g) => !g.done);
  }
  return list.map((g) => ({
    id: crypto.randomUUID(),
    text: g.text,
    done: false,
    time: g.time,
  }));
}

/**
 * Ensures a day's plan is cleanly archived into history map
 */
export function archivePlanToHistory(
  dateKey: string,
  goals: DailyGoalItem[],
  history: DailyHistoryMap,
  extra?: Partial<DailyLog>
): DailyHistoryMap {
  const existing = history[dateKey];
  const doneCount = goals.filter((g) => g.done).length;
  const pct = calcPct(doneCount, goals.length);

  const updatedLog: DailyLog = {
    date: dateKey,
    updatedAt: Date.now(),
    goals: goals.map((g) => ({ id: g.id, text: g.text, done: g.done, time: g.time })),
    goalsDone: doneCount,
    goalsTotal: goals.length,
    completionPct: pct,
    focusMinutes: extra?.focusMinutes ?? existing?.focusMinutes ?? 0,
    focusSessions: extra?.focusSessions ?? existing?.focusSessions ?? [],
    specialTask: extra?.specialTask !== undefined ? extra.specialTask : existing?.specialTask,
    challenge: extra?.challenge ?? existing?.challenge,
    spent: extra?.spent ?? existing?.spent,
    notes: extra?.notes ?? existing?.notes ?? "",
  };

  return {
    ...history,
    [dateKey]: updatedLog,
  };
}

