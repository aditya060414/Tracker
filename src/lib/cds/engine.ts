import type {
  CdsCurrentAffair,
  CdsDailyLog,
  CdsMarkingScheme,
  CdsMistakeEntry,
  CdsMockTest,
  CdsRevisionTask,
  CdsSection,
  CdsSettings,
  CdsState,
  CdsStudySession,
  CdsStudyTask,
  CdsSubject,
  CdsSubtopic,
  CdsTopic,
  SubjectMarkingRule,
  TopicStatus,
} from "./types";
import { getTodayIsoDate } from "./syllabus-seed";

export const REVISION_INTERVALS = [1, 3, 7, 15, 30] as const;

export interface CdsPhaseMeta {
  phase: 1 | 2 | 3 | 4 | 5;
  title: string;
  weekStart: number;
  weekEnd: number;
  summary: string;
  objectives: string[];
}

export function getCdsPhases(totalWeeks = 30): CdsPhaseMeta[] {
  const safeTotal = Math.max(28, Math.min(30, totalWeeks));
  return [
    {
      phase: 1,
      title: "Phase 1 – Foundation",
      weekStart: 1,
      weekEnd: 4,
      summary: "Build fundamentals, daily routine, grammar & arithmetic base.",
      objectives: [
        "Understand basic concepts across English, GK, and Maths",
        "Start English grammar and vocabulary daily habit",
        "Cover basic arithmetic and number systems",
        "Begin History, Geography and General Science",
        "Establish consistent daily study hours",
      ],
    },
    {
      phase: 2,
      title: "Phase 2 – Syllabus Coverage",
      weekStart: 5,
      weekEnd: 12,
      summary: "Complete core syllabus pillars with topic-wise practice & weekly tests.",
      objectives: [
        "Cover the majority of core syllabus topics",
        "Complete important concepts in Polity, Economics & Algebra",
        "Practice topic-wise MCQs consistently",
        "Maintain month-wise current affairs notes",
        "Start weekly subject tests",
      ],
    },
    {
      phase: 3,
      title: "Phase 3 – Advanced Coverage and Practice",
      weekStart: 13,
      weekEnd: 18,
      summary: "Finish remaining syllabus, solve PYQs, and boost speed.",
      objectives: [
        "Complete remaining syllabus including Geometry, Mensuration & Stats",
        "Solve previous-year UPSC CDS questions",
        "Identify weak topics using mistake logs",
        "Increase question-solving speed and accuracy",
        "Conduct regular sectional mock tests",
      ],
    },
    {
      phase: 4,
      title: "Phase 4 – Revision and Mock Tests",
      weekStart: 19,
      weekEnd: 24,
      summary: "First full revision pass, PYQ papers, and full-length mocks.",
      objectives: [
        "First complete revision of all active subjects",
        "Practice full previous-year CDS papers",
        "Take full-length mock tests under exam conditions",
        "Analyze mistakes in the Mistake Notebook",
        "Focus aggressively on weak areas",
      ],
    },
    {
      phase: 5,
      title: "Phase 5 – Final Preparation",
      weekStart: 25,
      weekEnd: safeTotal,
      summary: "Second & third revision, formulas, vocabulary & exam temperament.",
      objectives: [
        "Complete second and third rapid revisions",
        "Take full-length mock examinations",
        "Revise formulas, identities, idioms and vocabulary",
        "Revise month-wise current affairs & defence updates",
        "Sharpen time management — avoid unnecessary new material",
      ],
    },
  ];
}

export function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split("-").map(Number);
  const y = parts[0] ?? 2026;
  const m = (parts[1] ?? 1) - 1;
  const d = parts[2] ?? 1;
  const dt = new Date(Date.UTC(y, m, d + days));
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const rd = String(dt.getUTCDate()).padStart(2, "0");
  return `${ry}-${rm}-${rd}`;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = fromIso.split("-").map(Number);
  const b = toIso.split("-").map(Number);
  const msA = Date.UTC(a[0] ?? 2026, (a[1] ?? 1) - 1, a[2] ?? 1);
  const msB = Date.UTC(b[0] ?? 2026, (b[1] ?? 1) - 1, b[2] ?? 1);
  return Math.floor((msB - msA) / 86400000);
}

export function getPrepTimeline(settings: CdsSettings, todayIso = getTodayIsoDate()) {
  const totalWeeks = Math.max(28, Math.min(30, settings.totalWeeks || 30));
  const totalDays = totalWeeks * 7;
  const rawDayOffset = diffDaysIso(settings.prepStartDate || todayIso, todayIso) + 1;
  const hasStarted = rawDayOffset >= 1;
  const dayNumber = Math.max(1, Math.min(totalDays, rawDayOffset));
  const currentWeek = Math.max(1, Math.min(totalWeeks, Math.ceil(dayNumber / 7)));
  const phases = getCdsPhases(totalWeeks);
  const currentPhase =
    phases.find((p) => currentWeek >= p.weekStart && currentWeek <= p.weekEnd) ?? phases[0]!;
  const daysRemaining = Math.max(0, totalDays - dayNumber);
  const weeksRemaining = Math.max(0, totalWeeks - currentWeek);
  return {
    todayIso,
    totalWeeks,
    totalDays,
    rawDayOffset,
    hasStarted,
    dayNumber,
    currentWeek,
    currentPhase,
    daysRemaining,
    weeksRemaining,
  };
}

export function getDateRangeForWeek(
  prepStartDate: string,
  weekNumber: number,
): { start: string; end: string } {
  const start = addDaysIso(prepStartDate, (weekNumber - 1) * 7);
  const end = addDaysIso(start, 6);
  return { start, end };
}

export function isStatusCompleted(status: TopicStatus): boolean {
  return status === "Completed" || status === "Mastered";
}

export function getSubtopicsForTopic(topicId: string, subtopics: CdsSubtopic[]): CdsSubtopic[] {
  return subtopics.filter((s) => s.topicId === topicId).sort((a, b) => a.order - b.order);
}

/**
 * A parent topic with required child subtopics is only considered completed
 * when all its required child subtopics are Completed or Mastered.
 */
export function isTopicCompleted(topic: CdsTopic, subtopics: CdsSubtopic[]): boolean {
  const children = subtopics.filter((s) => s.topicId === topic.id);
  const requiredChildren = children.filter((s) => s.isRequired);
  if (requiredChildren.length > 0) {
    return requiredChildren.every((s) => isStatusCompleted(s.status));
  }
  if (children.length > 0) {
    return children.every((s) => isStatusCompleted(s.status));
  }
  return isStatusCompleted(topic.status);
}

/**
 * Effective status of a topic considering its child subtopics.
 */
export function getEffectiveTopicStatus(topic: CdsTopic, subtopics: CdsSubtopic[]): TopicStatus {
  const children = subtopics.filter((s) => s.topicId === topic.id);
  if (children.length === 0) return topic.status;
  const required = children.filter((s) => s.isRequired);
  const pool = required.length > 0 ? required : children;
  if (pool.every((s) => s.status === "Mastered")) return "Mastered";
  if (pool.every((s) => isStatusCompleted(s.status))) return "Completed";
  if (pool.some((s) => s.status === "Needs Revision")) return "Needs Revision";
  if (pool.some((s) => s.status !== "Not Started")) return "In Progress";
  return topic.status === "Not Started" ? "Not Started" : topic.status;
}

/**
 * Never mark a parent section as completed unless all its required child topics are completed.
 */
export function isSectionCompleted(
  sectionId: string,
  topics: CdsTopic[],
  subtopics: CdsSubtopic[],
): boolean {
  const sectionTopics = topics.filter((t) => t.sectionId === sectionId);
  const requiredTopics = sectionTopics.filter((t) => t.isRequired);
  if (requiredTopics.length === 0) return false;
  return requiredTopics.every((t) => isTopicCompleted(t, subtopics));
}

export interface TrackableUnit {
  kind: "topic" | "subtopic";
  id: string;
  topicId: string;
  subtopicId?: string | undefined;
  subjectId: string;
  sectionId: string;
  name: string;
  status: TopicStatus;
  priority: CdsTopic["priority"];
  difficulty: CdsTopic["difficulty"];
  estimatedMinutes: number;
  actualMinutes: number;
  questionsPracticed: number;
  accuracyPct: number | null;
  revisionsCompleted: number;
  targetWeek: number;
  phase: 1 | 2 | 3 | 4 | 5;
}

export function getActiveSubjects(subjects: CdsSubject[], mathEnabled: boolean): CdsSubject[] {
  return subjects
    .filter((s) => (s.slug === "mathematics" ? mathEnabled : s.enabled))
    .sort((a, b) => a.order - b.order);
}

/**
 * Returns leaf trackable units across active subjects (subtopics for topics that have subtopics,
 * otherwise the topic itself) so completion % accurately reflects every granular item without double-counting.
 */
export function getActiveTrackableUnits(
  subjects: CdsSubject[],
  topics: CdsTopic[],
  subtopics: CdsSubtopic[],
  mathEnabled: boolean,
): TrackableUnit[] {
  const activeSubjectIds = new Set(getActiveSubjects(subjects, mathEnabled).map((s) => s.id));
  const units: TrackableUnit[] = [];

  for (const topic of topics) {
    if (!activeSubjectIds.has(topic.subjectId)) continue;
    const kids = subtopics.filter((s) => s.topicId === topic.id).sort((a, b) => a.order - b.order);
    if (kids.length > 0) {
      for (const sub of kids) {
        units.push({
          kind: "subtopic",
          id: sub.id,
          topicId: topic.id,
          subtopicId: sub.id,
          subjectId: topic.subjectId,
          sectionId: topic.sectionId,
          name: `${topic.name}: ${sub.name}`,
          status: sub.status,
          priority: sub.priority,
          difficulty: sub.difficulty,
          estimatedMinutes: sub.estimatedMinutes,
          actualMinutes: sub.actualMinutes,
          questionsPracticed: sub.questionsPracticed,
          accuracyPct: sub.accuracyPct,
          revisionsCompleted: sub.revisionsCompleted,
          targetWeek: topic.targetWeek,
          phase: topic.phase,
        });
      }
    } else {
      units.push({
        kind: "topic",
        id: topic.id,
        topicId: topic.id,
        subjectId: topic.subjectId,
        sectionId: topic.sectionId,
        name: topic.name,
        status: topic.status,
        priority: topic.priority,
        difficulty: topic.difficulty,
        estimatedMinutes: topic.estimatedMinutes,
        actualMinutes: topic.actualMinutes,
        questionsPracticed: topic.questionsPracticed,
        accuracyPct: topic.accuracyPct,
        revisionsCompleted: topic.revisionsCompleted,
        targetWeek: topic.targetWeek,
        phase: topic.phase,
      });
    }
  }

  return units;
}

export interface SubjectProgressSummary {
  subject: CdsSubject;
  totalUnits: number;
  completedUnits: number; // Completed + Mastered
  masteredUnits: number;
  inProgressUnits: number;
  needsRevisionUnits: number;
  notStartedUnits: number;
  remainingUnits: number;
  completionPct: number;
  masteryPct: number;
  actualMinutes: number;
  estimatedMinutes: number;
  questionsPracticed: number;
}

export interface SyllabusMetrics {
  totalUnits: number;
  completedUnits: number;
  masteredUnits: number;
  inProgressUnits: number;
  needsRevisionUnits: number;
  notStartedUnits: number;
  remainingUnits: number;
  completionPct: number;
  masteryPct: number;
  totalStudyMinutes: number;
  totalStudyHours: number;
  totalQuestionsPracticed: number;
  subjectStats: SubjectProgressSummary[];
}

export function computeSyllabusMetrics(
  state: Pick<
    CdsState,
    "subjects" | "topics" | "subtopics" | "settings" | "studySessions" | "studyTasks"
  >,
): SyllabusMetrics {
  const activeSubjects = getActiveSubjects(state.subjects, state.settings.mathEnabled);
  const units = getActiveTrackableUnits(
    state.subjects,
    state.topics,
    state.subtopics,
    state.settings.mathEnabled,
  );

  const calcGroup = (pool: TrackableUnit[]) => {
    const total = pool.length;
    const mastered = pool.filter((u) => u.status === "Mastered").length;
    const completed = pool.filter((u) => isStatusCompleted(u.status)).length;
    const inProgress = pool.filter((u) => u.status === "In Progress").length;
    const needsRevision = pool.filter((u) => u.status === "Needs Revision").length;
    const notStarted = pool.filter((u) => u.status === "Not Started").length;
    const remaining = total - completed;
    const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const masteryPct = total > 0 ? Math.round((mastered / total) * 100) : 0;
    const actualMinutes = pool.reduce((acc, u) => acc + (u.actualMinutes || 0), 0);
    const estimatedMinutes = pool.reduce((acc, u) => acc + (u.estimatedMinutes || 0), 0);
    const questionsPracticed = pool.reduce((acc, u) => acc + (u.questionsPracticed || 0), 0);
    return {
      total,
      completed,
      mastered,
      inProgress,
      needsRevision,
      notStarted,
      remaining,
      completionPct,
      masteryPct,
      actualMinutes,
      estimatedMinutes,
      questionsPracticed,
    };
  };

  const subjectStats: SubjectProgressSummary[] = activeSubjects.map((subject) => {
    const pool = units.filter((u) => u.subjectId === subject.id);
    const g = calcGroup(pool);
    return {
      subject,
      totalUnits: g.total,
      completedUnits: g.completed,
      masteredUnits: g.mastered,
      inProgressUnits: g.inProgress,
      needsRevisionUnits: g.needsRevision,
      notStartedUnits: g.notStarted,
      remainingUnits: g.remaining,
      completionPct: g.completionPct,
      masteryPct: g.masteryPct,
      actualMinutes: g.actualMinutes,
      estimatedMinutes: g.estimatedMinutes,
      questionsPracticed: g.questionsPracticed,
    };
  });

  const overall = calcGroup(units);
  const sessionMinutes = state.studySessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
  const taskMinutes = state.studyTasks.reduce((acc, t) => acc + (t.actualMinutes || 0), 0);
  const totalStudyMinutes = Math.max(overall.actualMinutes, sessionMinutes, taskMinutes);

  return {
    totalUnits: overall.total,
    completedUnits: overall.completed,
    masteredUnits: overall.mastered,
    inProgressUnits: overall.inProgress,
    needsRevisionUnits: overall.needsRevision,
    notStartedUnits: overall.notStarted,
    remainingUnits: overall.remaining,
    completionPct: overall.completionPct,
    masteryPct: overall.masteryPct,
    totalStudyMinutes,
    totalStudyHours: Math.round((totalStudyMinutes / 60) * 10) / 10,
    totalQuestionsPracticed: overall.questionsPracticed,
    subjectStats,
  };
}

export function buildSpacedRevisionsForItem(params: {
  topicId: string;
  subtopicId?: string | undefined;
  subjectId: string;
  topicName: string;
  completedDate: string;
  difficulty: CdsTopic["difficulty"];
  accuracyPct: number | null;
  status: TopicStatus;
  existingRevisions: CdsRevisionTask[];
}): CdsRevisionTask[] {
  const {
    topicId,
    subtopicId,
    subjectId,
    topicName,
    completedDate,
    difficulty,
    accuracyPct,
    status,
    existingRevisions,
  } = params;

  const isHighPriority =
    difficulty === "Hard" ||
    status === "Needs Revision" ||
    (accuracyPct !== null && accuracyPct < 60);

  const created: CdsRevisionTask[] = [];
  for (let idx = 0; idx < REVISION_INTERVALS.length; idx++) {
    const intervalDays = REVISION_INTERVALS[idx]!;
    const revisionNumber = idx + 1;
    const revId = subtopicId
      ? `rev_${topicId}_${subtopicId}_r${revisionNumber}`
      : `rev_${topicId}_r${revisionNumber}`;

    const exists = existingRevisions.some(
      (r) =>
        r.id === revId ||
        (r.topicId === topicId &&
          (r.subtopicId ?? undefined) === subtopicId &&
          r.revisionNumber === revisionNumber),
    );
    if (exists) continue;

    const scheduledDate = addDaysIso(completedDate, intervalDays);
    created.push({
      id: revId,
      topicId,
      ...(subtopicId ? { subtopicId } : {}),
      subjectId,
      topicName,
      revisionNumber,
      intervalDays,
      scheduledDate,
      originalDate: scheduledDate,
      status: "pending",
      priorityBoosted: isHighPriority,
      priority: isHighPriority ? "High" : revisionNumber <= 2 ? "High" : "Medium",
      completedDate: null,
      notes: "",
    });
  }
  return created;
}

export function getRevisionBuckets(revisions: CdsRevisionTask[], todayIso = getTodayIsoDate()) {
  const overdue: CdsRevisionTask[] = [];
  const dueToday: CdsRevisionTask[] = [];
  const upcoming: CdsRevisionTask[] = [];
  const completed: CdsRevisionTask[] = [];

  for (const rev of revisions) {
    if (rev.status === "completed") {
      completed.push(rev);
    } else if (rev.status === "pending") {
      if (rev.scheduledDate < todayIso) {
        overdue.push(rev);
      } else if (rev.scheduledDate === todayIso) {
        dueToday.push(rev);
      } else {
        upcoming.push(rev);
      }
    }
  }

  const byPriorityAndDate = (a: CdsRevisionTask, b: CdsRevisionTask) => {
    if (a.priorityBoosted !== b.priorityBoosted) return a.priorityBoosted ? -1 : 1;
    return a.scheduledDate.localeCompare(b.scheduledDate);
  };

  overdue.sort(byPriorityAndDate);
  dueToday.sort(byPriorityAndDate);
  upcoming.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  completed.sort((a, b) => (b.completedDate ?? "").localeCompare(a.completedDate ?? ""));

  return { overdue, dueToday, upcoming, completed };
}

export function calculateMarksFromScheme(
  correct: number,
  incorrect: number,
  rule: SubjectMarkingRule,
): number {
  const raw = correct * rule.correctMarks - incorrect * rule.incorrectPenalty;
  return Math.round(raw * 100) / 100;
}

export function getMarkingRuleForSubjectSlug(
  slug: string | undefined,
  scheme: CdsMarkingScheme,
): SubjectMarkingRule {
  if (slug === "english") return scheme.english;
  if (slug === "mathematics") return scheme.math;
  return scheme.gk;
}

export interface MockAnalytics {
  totalTests: number;
  averageAccuracy: number;
  last5Tests: Array<{
    id: string;
    name: string;
    date: string;
    marksObtained: number;
    maxMarks: number;
    scorePct: number;
    accuracyPct: number;
  }>;
  subjectAverages: Array<{
    subjectId: string;
    subjectName: string;
    testsCount: number;
    avgScorePct: number;
    avgAccuracyPct: number;
  }>;
  strongestSubject: string | null;
  weakestSubject: string | null;
  frequentlyIncorrectTopics: Array<{
    topicId?: string | undefined;
    topicName: string;
    count: number;
    unresolvedCount: number;
  }>;
}

export function computeMockAnalytics(
  mockTests: CdsMockTest[],
  mistakes: CdsMistakeEntry[],
  subjects: CdsSubject[],
  topics: CdsTopic[],
): MockAnalytics {
  const sorted = [...mockTests].sort((a, b) => a.date.localeCompare(b.date));
  const totalCorrect = sorted.reduce((acc, t) => acc + t.correct, 0);
  const totalAttempted = sorted.reduce((acc, t) => acc + t.correct + t.incorrect, 0);
  const averageAccuracy =
    totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  const last5Tests = sorted.slice(-5).map((t) => {
    const attempted = t.correct + t.incorrect;
    return {
      id: t.id,
      name: t.name,
      date: t.date,
      marksObtained: t.marksObtained,
      maxMarks: t.maxMarks,
      scorePct: t.maxMarks > 0 ? Math.round((t.marksObtained / t.maxMarks) * 100) : 0,
      accuracyPct: attempted > 0 ? Math.round((t.correct / attempted) * 100) : 0,
    };
  });

  const subjMap = new Map<
    string,
    { subjectName: string; scoreSum: number; accSum: number; count: number }
  >();

  for (const test of sorted) {
    if (test.sections && test.sections.length > 0) {
      for (const sec of test.sections) {
        const attempted = sec.correct + sec.incorrect;
        if (sec.maxMarks <= 0 && attempted <= 0) continue;
        const scorePct = sec.maxMarks > 0 ? (sec.marksObtained / sec.maxMarks) * 100 : 0;
        const accPct = attempted > 0 ? (sec.correct / attempted) * 100 : 0;
        const prev = subjMap.get(sec.subjectId) ?? {
          subjectName: sec.subjectName,
          scoreSum: 0,
          accSum: 0,
          count: 0,
        };
        prev.scoreSum += scorePct;
        prev.accSum += accPct;
        prev.count += 1;
        subjMap.set(sec.subjectId, prev);
      }
    } else if (test.subjectId) {
      const subj = subjects.find((s) => s.id === test.subjectId);
      const attempted = test.correct + test.incorrect;
      const scorePct = test.maxMarks > 0 ? (test.marksObtained / test.maxMarks) * 100 : 0;
      const accPct = attempted > 0 ? (test.correct / attempted) * 100 : 0;
      const prev = subjMap.get(test.subjectId) ?? {
        subjectName: subj?.name ?? "Subject",
        scoreSum: 0,
        accSum: 0,
        count: 0,
      };
      prev.scoreSum += scorePct;
      prev.accSum += accPct;
      prev.count += 1;
      subjMap.set(test.subjectId, prev);
    }
  }

  const subjectAverages = Array.from(subjMap.entries()).map(([subjectId, v]) => ({
    subjectId,
    subjectName: v.subjectName,
    testsCount: v.count,
    avgScorePct: Math.round(v.scoreSum / v.count),
    avgAccuracyPct: Math.round(v.accSum / v.count),
  }));

  const sortedSubjs = [...subjectAverages].sort((a, b) => b.avgScorePct - a.avgScorePct);
  const strongestSubject = sortedSubjs[0]?.subjectName ?? null;
  const weakestSubject =
    sortedSubjs.length > 1
      ? (sortedSubjs[sortedSubjs.length - 1]?.subjectName ?? null)
      : sortedSubjs[0] && sortedSubjs[0].avgScorePct < 60
        ? sortedSubjs[0].subjectName
        : null;

  const topicMistakeMap = new Map<
    string,
    { topicId?: string | undefined; topicName: string; count: number; unresolvedCount: number }
  >();

  for (const m of mistakes) {
    const key = m.topicId || m.topicName.toLowerCase();
    const prev = topicMistakeMap.get(key) ?? {
      topicId: m.topicId,
      topicName: m.topicName || "General",
      count: 0,
      unresolvedCount: 0,
    };
    prev.count += 1;
    if (!m.resolved) prev.unresolvedCount += 1;
    topicMistakeMap.set(key, prev);
  }

  for (const test of sorted) {
    for (const tid of test.weakTopicIds ?? []) {
      const t = topics.find((item) => item.id === tid);
      if (!t) continue;
      const prev = topicMistakeMap.get(tid) ?? {
        topicId: tid,
        topicName: t.name,
        count: 0,
        unresolvedCount: 0,
      };
      prev.count += 1;
      prev.unresolvedCount += 1;
      topicMistakeMap.set(tid, prev);
    }
  }

  const frequentlyIncorrectTopics = Array.from(topicMistakeMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    totalTests: sorted.length,
    averageAccuracy,
    last5Tests,
    subjectAverages,
    strongestSubject,
    weakestSubject,
    frequentlyIncorrectTopics,
  };
}

export interface WeeklyReport {
  weekNumber: number;
  dateStart: string;
  dateEnd: string;
  phase: CdsPhaseMeta;
  plannedTopics: CdsTopic[];
  completedTopics: CdsTopic[];
  pendingTopics: CdsTopic[];
  totalStudyHours: number;
  subjectHours: Array<{ subjectId: string; subjectName: string; hours: number }>;
  revisionsScheduled: number;
  revisionsCompleted: number;
  questionsPracticed: number;
  mockTestsTaken: CdsMockTest[];
  weakAreas: string[];
  completionRatePct: number;
}

export function generateWeeklyReport(state: CdsState, weekNumber: number): WeeklyReport {
  const { start, end } = getDateRangeForWeek(state.settings.prepStartDate, weekNumber);
  const phases = getCdsPhases(state.settings.totalWeeks);
  const phase =
    phases.find((p) => weekNumber >= p.weekStart && weekNumber <= p.weekEnd) ?? phases[0]!;

  const activeSubjects = getActiveSubjects(state.subjects, state.settings.mathEnabled);
  const activeSubjectIds = new Set(activeSubjects.map((s) => s.id));
  const weeklyPlan = state.weeklyPlans.find((w) => w.weekNumber === weekNumber);
  const carriedSet = new Set(weeklyPlan?.carriedForwardTopicIds ?? []);

  const plannedTopics = state.topics.filter(
    (t) =>
      activeSubjectIds.has(t.subjectId) && (t.targetWeek === weekNumber || carriedSet.has(t.id)),
  );
  const completedTopics = plannedTopics.filter((t) => isTopicCompleted(t, state.subtopics));
  const pendingTopics = plannedTopics.filter((t) => !isTopicCompleted(t, state.subtopics));

  const weekTasks = state.studyTasks.filter(
    (t) => t.date >= start && t.date <= end && activeSubjectIds.has(t.subjectId),
  );
  const weekSessions = state.studySessions.filter(
    (s) => s.date >= start && s.date <= end && activeSubjectIds.has(s.subjectId),
  );

  const subjectMinuteMap = new Map<string, number>();
  for (const subj of activeSubjects) subjectMinuteMap.set(subj.id, 0);

  if (weekSessions.length > 0) {
    for (const sess of weekSessions) {
      subjectMinuteMap.set(
        sess.subjectId,
        (subjectMinuteMap.get(sess.subjectId) ?? 0) + (sess.durationMinutes || 0),
      );
    }
  } else {
    for (const task of weekTasks) {
      subjectMinuteMap.set(
        task.subjectId,
        (subjectMinuteMap.get(task.subjectId) ?? 0) + (task.actualMinutes || 0),
      );
    }
  }

  const totalMinutes = Array.from(subjectMinuteMap.values()).reduce((a, b) => a + b, 0);
  const subjectHours = activeSubjects.map((s) => ({
    subjectId: s.id,
    subjectName: s.name,
    hours: Math.round(((subjectMinuteMap.get(s.id) ?? 0) / 60) * 10) / 10,
  }));

  const weekRevisions = state.revisions.filter(
    (r) => activeSubjectIds.has(r.subjectId) && r.scheduledDate >= start && r.scheduledDate <= end,
  );
  const revisionsCompleted = weekRevisions.filter((r) => r.status === "completed").length;

  const questionsFromSessions = weekSessions.reduce((a, s) => a + (s.questionsSolved || 0), 0);
  const questionsFromTasks = weekTasks.reduce((a, t) => a + (t.questionsDone || 0), 0);
  const questionsPracticed = Math.max(questionsFromSessions, questionsFromTasks);

  const mockTestsTaken = state.mockTests.filter((m) => m.date >= start && m.date <= end);

  const weakAreas = Array.from(
    new Set([
      ...pendingTopics
        .filter((t) => t.difficulty === "Hard" || t.priority === "High")
        .map((t) => t.name),
      ...state.topics
        .filter(
          (t) =>
            activeSubjectIds.has(t.subjectId) &&
            (t.status === "Needs Revision" || (t.accuracyPct !== null && t.accuracyPct < 60)),
        )
        .map((t) => t.name),
    ]),
  ).slice(0, 6);

  const tasksTotal = weekTasks.length;
  const tasksDone = weekTasks.filter((t) => t.status === "completed").length;
  const completionRatePct =
    plannedTopics.length > 0
      ? Math.round((completedTopics.length / plannedTopics.length) * 100)
      : tasksTotal > 0
        ? Math.round((tasksDone / tasksTotal) * 100)
        : 0;

  return {
    weekNumber,
    dateStart: start,
    dateEnd: end,
    phase,
    plannedTopics,
    completedTopics,
    pendingTopics,
    totalStudyHours: Math.round((totalMinutes / 60) * 10) / 10,
    subjectHours,
    revisionsScheduled: weekRevisions.length,
    revisionsCompleted,
    questionsPracticed,
    mockTestsTaken,
    weakAreas,
    completionRatePct,
  };
}

/**
 * Generates suggested daily study tasks from the current week's uncompleted topics & due revisions
 * without overwriting tasks the user already created for that day.
 */
export function generateSuggestedDailyTasks(state: CdsState, dateIso: string): CdsStudyTask[] {
  const timeline = getPrepTimeline(state.settings, dateIso);
  const activeSubjects = getActiveSubjects(state.subjects, state.settings.mathEnabled);
  const activeSubjectIds = new Set(activeSubjects.map((s) => s.id));

  const dueRevs = state.revisions.filter(
    (r) =>
      activeSubjectIds.has(r.subjectId) && r.status === "pending" && r.scheduledDate <= dateIso,
  );

  const weekTopics = state.topics
    .filter(
      (t) =>
        activeSubjectIds.has(t.subjectId) &&
        !isTopicCompleted(t, state.subtopics) &&
        t.targetWeek <= timeline.currentWeek,
    )
    .sort((a, b) => {
      const prioScore = (p: CdsTopic["priority"]) => (p === "High" ? 0 : p === "Medium" ? 1 : 2);
      if (a.targetWeek !== b.targetWeek) return a.targetWeek - b.targetWeek;
      return prioScore(a.priority) - prioScore(b.priority);
    });

  // Pick up to 1 topic per active subject for today
  const chosenTopics: CdsTopic[] = [];
  for (const subj of activeSubjects) {
    const candidate = weekTopics.find((t) => t.subjectId === subj.id);
    if (candidate) chosenTopics.push(candidate);
  }
  if (chosenTopics.length === 0 && weekTopics[0]) {
    chosenTopics.push(weekTopics[0]);
  }

  const tasks: CdsStudyTask[] = [];
  const perTopicMinutes = Math.max(
    45,
    Math.round((state.settings.dailyTargetMinutes * 0.7) / Math.max(1, chosenTopics.length)),
  );
  const perTopicQuestions = Math.max(
    15,
    Math.round(state.settings.dailyQuestionTarget / Math.max(1, chosenTopics.length)),
  );

  for (const topic of chosenTopics) {
    tasks.push({
      id: `task_${dateIso}_${topic.id}`,
      date: dateIso,
      weekNumber: timeline.currentWeek,
      subjectId: topic.subjectId,
      topicId: topic.id,
      title: `Study & Practice: ${topic.name}`,
      type: "study",
      plannedMinutes: perTopicMinutes,
      actualMinutes: 0,
      questionsTarget: perTopicQuestions,
      questionsDone: 0,
      status: "pending",
      notes: "",
    });
  }

  for (const rev of dueRevs.slice(0, 2)) {
    tasks.push({
      id: `task_${dateIso}_${rev.id}`,
      date: dateIso,
      weekNumber: timeline.currentWeek,
      subjectId: rev.subjectId,
      topicId: rev.topicId,
      ...(rev.subtopicId ? { subtopicId: rev.subtopicId } : {}),
      title: `Revision #${rev.revisionNumber}: ${rev.topicName}`,
      type: "revision",
      plannedMinutes: 30,
      actualMinutes: 0,
      questionsTarget: 15,
      questionsDone: 0,
      status: "pending",
      notes: "",
    });
  }

  return tasks;
}

export interface CalendarDayCell {
  date: string;
  inMonth: boolean;
  dayOfMonth: number;
  hasStudy: boolean;
  completedTarget: boolean;
  isMissed: boolean;
  hasMockTest: boolean;
  hasRevision: boolean;
  studyMinutes: number;
}

export function buildPreparationCalendar(
  state: CdsState,
  year: number,
  monthZeroIndexed: number,
  todayIso = getTodayIsoDate(),
): CalendarDayCell[] {
  const firstDay = new Date(Date.UTC(year, monthZeroIndexed, 1));
  const startWeekday = firstDay.getUTCDay(); // 0..6
  const daysInMonth = new Date(Date.UTC(year, monthZeroIndexed + 1, 0)).getUTCDate();

  const dailyLogMap = new Map<string, CdsDailyLog>();
  for (const log of state.dailyLogs) dailyLogMap.set(log.date, log);

  const sessionDateMinutes = new Map<string, number>();
  for (const sess of state.studySessions) {
    sessionDateMinutes.set(
      sess.date,
      (sessionDateMinutes.get(sess.date) ?? 0) + sess.durationMinutes,
    );
  }
  for (const t of state.studyTasks) {
    if (t.actualMinutes > 0) {
      sessionDateMinutes.set(
        t.date,
        Math.max(sessionDateMinutes.get(t.date) ?? 0, t.actualMinutes),
      );
    }
  }

  const mockDates = new Set(state.mockTests.map((m) => m.date));
  const revisionDates = new Set(
    state.revisions
      .filter((r) => r.status === "completed" && r.completedDate)
      .map((r) => r.completedDate as string),
  );

  const cells: CalendarDayCell[] = [];
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(Date.UTC(year, monthZeroIndexed, 1 - startWeekday + i));
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    const dateIso = `${y}-${m}-${d}`;
    const inMonth = dt.getUTCMonth() === monthZeroIndexed;

    const log = dailyLogMap.get(dateIso);
    const studyMinutes = Math.max(
      log?.totalActualMinutes ?? 0,
      sessionDateMinutes.get(dateIso) ?? 0,
    );
    const hasStudy = studyMinutes > 0 || Boolean(log && log.tasksCompleted > 0);
    const completedTarget = Boolean(
      log?.completed ||
      (log && log.tasksTotal > 0 && log.tasksCompleted >= log.tasksTotal) ||
      studyMinutes >= state.settings.dailyTargetMinutes,
    );
    const hasMockTest = mockDates.has(dateIso);
    const hasRevision = revisionDates.has(dateIso);
    const isPastPrepDay = dateIso >= state.settings.prepStartDate && dateIso < todayIso;
    const isMissed = isPastPrepDay && !hasStudy && !hasMockTest && !hasRevision;

    cells.push({
      date: dateIso,
      inMonth,
      dayOfMonth: dt.getUTCDate(),
      hasStudy,
      completedTarget,
      isMissed,
      hasMockTest,
      hasRevision,
      studyMinutes,
    });
  }

  return cells;
}

export function getMonthKeyFromDate(dateIso: string): string {
  return dateIso.slice(0, 7);
}

export function formatMinutesLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function getRelevantCurrentAffairs(
  items: CdsCurrentAffair[],
  monthKey?: string,
): CdsCurrentAffair[] {
  const filtered = monthKey ? items.filter((i) => i.monthKey === monthKey) : items;
  return [...filtered].sort((a, b) => b.date.localeCompare(a.date));
}
