import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { getEffectiveUserId, getScopedKey } from "@/lib/use-local";
import { buildSeededSyllabus, createDefaultCdsSettings, getTodayIsoDate } from "./syllabus-seed";
import {
  buildSpacedRevisionsForItem,
  computeSyllabusMetrics,
  generateSuggestedDailyTasks,
  getPrepTimeline,
  isStatusCompleted,
  isTopicCompleted,
  type SyllabusMetrics,
} from "./engine";
import type {
  CdsCurrentAffair,
  CdsDailyLog,
  CdsMistakeEntry,
  CdsMockTest,
  CdsRevisionTask,
  CdsSettings,
  CdsState,
  CdsStudySession,
  CdsStudyTask,
  CdsSubtopic,
  CdsTopic,
  TopicDifficulty,
  TopicPriority,
  TopicStatus,
} from "./types";

const CDS_LOCAL_KEY = "cds_state_v1";

function createInitialCdsState(userId?: string): CdsState {
  const settings = createDefaultCdsSettings(userId);
  const seed = buildSeededSyllabus(userId, settings.mathEnabled);
  return {
    settings,
    subjects: seed.subjects,
    sections: seed.sections,
    topics: seed.topics,
    subtopics: seed.subtopics,
    studyTasks: [],
    dailyLogs: [],
    studySessions: [],
    revisions: [],
    mockTests: [],
    mistakes: [],
    currentAffairs: [],
    weeklyPlans: [],
  };
}

function readLocalCdsState(userId: string): CdsState | null {
  if (typeof window === "undefined" || !window.localStorage) return null;
  const scopedKey = getScopedKey(userId, CDS_LOCAL_KEY);
  try {
    const raw = localStorage.getItem(scopedKey) ?? localStorage.getItem(CDS_LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CdsState;
    if (parsed && Array.isArray(parsed.topics) && parsed.topics.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage parse failure
  }
  return null;
}

function writeLocalCdsState(userId: string, state: CdsState) {
  if (typeof window === "undefined" || !window.localStorage) return;
  const scopedKey = getScopedKey(userId, CDS_LOCAL_KEY);
  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(scopedKey, serialized);
    localStorage.setItem(CDS_LOCAL_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export interface TopicUpdateInput {
  status?: TopicStatus | undefined;
  priority?: TopicPriority | undefined;
  difficulty?: TopicDifficulty | undefined;
  estimatedMinutes?: number | undefined;
  actualMinutes?: number | undefined;
  dateStarted?: string | null | undefined;
  dateCompleted?: string | null | undefined;
  notes?: string | undefined;
  questionsPracticed?: number | undefined;
  accuracyPct?: number | null | undefined;
  targetWeek?: number | undefined;
  phase?: 1 | 2 | 3 | 4 | 5 | undefined;
}

interface CdsContextValue {
  state: CdsState;
  metrics: SyllabusMetrics;
  timeline: ReturnType<typeof getPrepTimeline>;
  isLoading: boolean;
  isSynced: boolean;
  userId: string;
  refreshFromServer: () => Promise<void>;
  updateSettings: (patch: Partial<CdsSettings>) => Promise<void>;
  updateTopicOrSubtopic: (
    kind: "topic" | "subtopic",
    id: string,
    updates: TopicUpdateInput,
    cascadeSubtopics?: boolean,
  ) => Promise<{ ok: boolean; error?: string }>;
  addSubtopic: (
    topicId: string,
    name: string,
    opts?: { priority?: TopicPriority; difficulty?: TopicDifficulty; estimatedMinutes?: number },
  ) => Promise<{ ok: boolean; error?: string }>;
  upsertStudyTask: (task: CdsStudyTask) => Promise<void>;
  deleteStudyTask: (taskId: string) => Promise<void>;
  generateTodayTasks: (dateIso?: string) => Promise<CdsStudyTask[]>;
  completeDay: (log: CdsDailyLog) => Promise<void>;
  updateRevision: (
    revisionId: string,
    patch: {
      status?: "pending" | "completed" | "skipped";
      scheduledDate?: string;
      priorityBoosted?: boolean;
      priority?: TopicPriority;
      notes?: string;
    },
  ) => Promise<void>;
  saveMockTest: (mock: CdsMockTest) => Promise<void>;
  deleteMockTest: (mockId: string) => Promise<void>;
  saveMistake: (mistake: CdsMistakeEntry) => Promise<void>;
  deleteMistake: (mistakeId: string) => Promise<void>;
  saveCurrentAffair: (entry: CdsCurrentAffair) => Promise<void>;
  deleteCurrentAffair: (entryId: string) => Promise<void>;
  updateWeeklyPlan: (payload: {
    weekNumber: number;
    carriedForwardTopicIds?: string[];
    notes?: string;
    reviewed?: boolean;
    topicWeekUpdates?: Array<{ topicId: string; targetWeek: number; phase?: 1 | 2 | 3 | 4 | 5 }>;
  }) => Promise<void>;
  carryForwardWeekTopics: (fromWeek: number, toWeek: number, topicIds: string[]) => Promise<void>;
  rebalanceRemainingPlan: () => Promise<void>;
}

const CdsContext = createContext<CdsContextValue | undefined>(undefined);

export function CdsProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string>(() => getEffectiveUserId());
  const [state, setState] = useState<CdsState>(() => createInitialCdsState());
  const [isLoading, setIsLoading] = useState(true);
  const [isSynced, setIsSynced] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const loadForUser = useCallback(async (uid: string) => {
    setIsLoading(true);
    const local = readLocalCdsState(uid);
    if (local) {
      setState(local);
    } else {
      const fresh = createInitialCdsState(uid);
      setState(fresh);
      writeLocalCdsState(uid, fresh);
    }

    try {
      const res = await fetch(`/api/cds/state?userId=${encodeURIComponent(uid)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data.state) {
          setState(data.state);
          writeLocalCdsState(uid, data.state);
          setIsSynced(true);
        }
      }
    } catch {
      setIsSynced(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const uid = getEffectiveUserId();
    setUserId(uid);
    void loadForUser(uid);

    const handleAuthChange = (e: Event) => {
      const ce = e as CustomEvent<{ userId?: string }>;
      const nextUid = ce.detail?.userId || getEffectiveUserId();
      setUserId(nextUid);
      void loadForUser(nextUid);
    };

    window.addEventListener("lifeboard_auth_changed", handleAuthChange);
    return () => {
      window.removeEventListener("lifeboard_auth_changed", handleAuthChange);
    };
  }, [loadForUser]);

  const commitState = useCallback(
    (updater: (prev: CdsState) => CdsState) => {
      setState((prev) => {
        const next = updater(prev);
        writeLocalCdsState(userId, next);
        return next;
      });
    },
    [userId],
  );

  const refreshFromServer = useCallback(async () => {
    await loadForUser(userId);
  }, [loadForUser, userId]);

  const updateSettings = useCallback(
    async (patch: Partial<CdsSettings>) => {
      const mathEnabled =
        patch.mathEnabled !== undefined
          ? patch.mathEnabled
          : patch.entryPreference !== undefined
            ? patch.entryPreference !== "OTA"
            : stateRef.current.settings.mathEnabled;

      commitState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch, mathEnabled },
        subjects: prev.subjects.map((s) =>
          s.slug === "mathematics" ? { ...s, enabled: mathEnabled } : s,
        ),
      }));

      try {
        const res = await fetch("/api/cds/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, ...patch, mathEnabled }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const updateTopicOrSubtopic = useCallback(
    async (
      kind: "topic" | "subtopic",
      id: string,
      updates: TopicUpdateInput,
      cascadeSubtopics = false,
    ): Promise<{ ok: boolean; error?: string }> => {
      const today = getTodayIsoDate();
      const snapshot = stateRef.current;

      if (kind === "topic") {
        const topic = snapshot.topics.find((t) => t.id === id);
        if (!topic) return { ok: false, error: "Topic not found" };

        const childSubs = snapshot.subtopics.filter((s) => s.topicId === id);
        const reqSubs = childSubs.filter((s) => s.isRequired);

        if (
          updates.status &&
          isStatusCompleted(updates.status) &&
          reqSubs.length > 0 &&
          reqSubs.some((s) => !isStatusCompleted(s.status)) &&
          !cascadeSubtopics
        ) {
          const msg = "Complete all required subtopics first (or confirm cascade completion).";
          toast.error(msg);
          return { ok: false, error: msg };
        }

        commitState((prev) => {
          const nextTopics = prev.topics.map((t) => {
            if (t.id !== id) return t;
            const nextStatus = updates.status ?? t.status;
            const dateStarted =
              updates.dateStarted !== undefined
                ? updates.dateStarted
                : nextStatus !== "Not Started" && !t.dateStarted
                  ? today
                  : t.dateStarted;
            const dateCompleted =
              updates.dateCompleted !== undefined
                ? updates.dateCompleted
                : isStatusCompleted(nextStatus)
                  ? (t.dateCompleted ?? today)
                  : null;
            return {
              ...t,
              status: updates.status ?? t.status,
              priority: updates.priority ?? t.priority,
              difficulty: updates.difficulty ?? t.difficulty,
              estimatedMinutes: updates.estimatedMinutes ?? t.estimatedMinutes,
              actualMinutes: updates.actualMinutes ?? t.actualMinutes,
              notes: updates.notes ?? t.notes,
              questionsPracticed: updates.questionsPracticed ?? t.questionsPracticed,
              accuracyPct: updates.accuracyPct !== undefined ? updates.accuracyPct : t.accuracyPct,
              targetWeek: updates.targetWeek ?? t.targetWeek,
              phase: updates.phase ?? t.phase,
              dateStarted,
              dateCompleted,
            };
          });

          const nextSubtopics =
            cascadeSubtopics && updates.status
              ? prev.subtopics.map((s) =>
                  s.topicId === id
                    ? {
                        ...s,
                        status: updates.status!,
                        dateStarted: s.dateStarted ?? today,
                        dateCompleted: isStatusCompleted(updates.status!) ? today : null,
                      }
                    : s,
                )
              : prev.subtopics;

          let nextRevisions = [...prev.revisions];
          if (updates.status && isStatusCompleted(updates.status) && childSubs.length === 0) {
            const updatedTopic = nextTopics.find((t) => t.id === id)!;
            const generated = buildSpacedRevisionsForItem({
              topicId: id,
              subjectId: updatedTopic.subjectId,
              topicName: updatedTopic.name,
              completedDate: updatedTopic.dateCompleted ?? today,
              difficulty: updatedTopic.difficulty,
              accuracyPct: updatedTopic.accuracyPct,
              status: updatedTopic.status,
              existingRevisions: nextRevisions,
            });
            nextRevisions = [...nextRevisions, ...generated];
          }

          const nextDiff = updates.difficulty ?? topic.difficulty;
          const nextAcc =
            updates.accuracyPct !== undefined ? updates.accuracyPct : topic.accuracyPct;
          const nextStatus = updates.status ?? topic.status;
          if (
            nextDiff === "Hard" ||
            nextStatus === "Needs Revision" ||
            (nextAcc !== null && nextAcc < 60)
          ) {
            nextRevisions = nextRevisions.map((r) =>
              r.topicId === id && r.status === "pending"
                ? { ...r, priorityBoosted: true, priority: "High" }
                : r,
            );
          }

          return {
            ...prev,
            topics: nextTopics,
            subtopics: nextSubtopics,
            revisions: nextRevisions,
          };
        });
      } else {
        const sub = snapshot.subtopics.find((s) => s.id === id);
        if (!sub) return { ok: false, error: "Subtopic not found" };

        commitState((prev) => {
          const nextSubtopics = prev.subtopics.map((s) => {
            if (s.id !== id) return s;
            const nextStatus = updates.status ?? s.status;
            return {
              ...s,
              status: updates.status ?? s.status,
              priority: updates.priority ?? s.priority,
              difficulty: updates.difficulty ?? s.difficulty,
              estimatedMinutes: updates.estimatedMinutes ?? s.estimatedMinutes,
              actualMinutes: updates.actualMinutes ?? s.actualMinutes,
              notes: updates.notes ?? s.notes,
              questionsPracticed: updates.questionsPracticed ?? s.questionsPracticed,
              accuracyPct: updates.accuracyPct !== undefined ? updates.accuracyPct : s.accuracyPct,
              dateStarted:
                updates.dateStarted !== undefined
                  ? updates.dateStarted
                  : nextStatus !== "Not Started" && !s.dateStarted
                    ? today
                    : s.dateStarted,
              dateCompleted:
                updates.dateCompleted !== undefined
                  ? updates.dateCompleted
                  : isStatusCompleted(nextStatus)
                    ? (s.dateCompleted ?? today)
                    : null,
            };
          });

          // Roll up parent topic status & totals
          const siblings = nextSubtopics.filter((s) => s.topicId === sub.topicId);
          const requiredSiblings = siblings.filter((s) => s.isRequired);
          const pool = requiredSiblings.length > 0 ? requiredSiblings : siblings;

          let rolledStatus: TopicStatus = "Not Started";
          if (pool.length > 0 && pool.every((s) => s.status === "Mastered")) {
            rolledStatus = "Mastered";
          } else if (pool.length > 0 && pool.every((s) => isStatusCompleted(s.status))) {
            rolledStatus = "Completed";
          } else if (pool.some((s) => s.status === "Needs Revision")) {
            rolledStatus = "Needs Revision";
          } else if (pool.some((s) => s.status !== "Not Started")) {
            rolledStatus = "In Progress";
          }

          const totalActual = siblings.reduce((a, s) => a + (s.actualMinutes || 0), 0);
          const totalQ = siblings.reduce((a, s) => a + (s.questionsPracticed || 0), 0);

          const nextTopics = prev.topics.map((t) =>
            t.id === sub.topicId
              ? {
                  ...t,
                  status: rolledStatus,
                  actualMinutes: totalActual,
                  questionsPracticed: totalQ,
                  dateCompleted: isStatusCompleted(rolledStatus)
                    ? (t.dateCompleted ?? today)
                    : null,
                }
              : t,
          );

          let nextRevisions = [...prev.revisions];
          const updatedSub = nextSubtopics.find((s) => s.id === id)!;
          const parentTopic = nextTopics.find((t) => t.id === sub.topicId);

          if (updates.status && isStatusCompleted(updates.status)) {
            const generated = buildSpacedRevisionsForItem({
              topicId: sub.topicId,
              subtopicId: id,
              subjectId: updatedSub.subjectId,
              topicName: parentTopic ? `${parentTopic.name}: ${updatedSub.name}` : updatedSub.name,
              completedDate: updatedSub.dateCompleted ?? today,
              difficulty: updatedSub.difficulty,
              accuracyPct: updatedSub.accuracyPct,
              status: updatedSub.status,
              existingRevisions: nextRevisions,
            });
            nextRevisions = [...nextRevisions, ...generated];
          }

          if (
            updatedSub.difficulty === "Hard" ||
            updatedSub.status === "Needs Revision" ||
            (updatedSub.accuracyPct !== null &&
              updatedSub.accuracyPct !== undefined &&
              updatedSub.accuracyPct < 60)
          ) {
            nextRevisions = nextRevisions.map((r) =>
              r.subtopicId === id && r.status === "pending"
                ? { ...r, priorityBoosted: true, priority: "High" }
                : r,
            );
          }

          return {
            ...prev,
            topics: nextTopics,
            subtopics: nextSubtopics,
            revisions: nextRevisions,
          };
        });
      }

      try {
        const res = await fetch("/api/cds/topics/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, kind, id, updates, cascadeSubtopics }),
        });
        if (res.ok) {
          setIsSynced(true);
        } else {
          const errData = await res.json().catch(() => null);
          if (errData?.error) {
            toast.error(errData.error);
            return { ok: false, error: errData.error };
          }
        }
      } catch {
        setIsSynced(false);
      }
      return { ok: true };
    },
    [commitState, userId],
  );

  const addSubtopic = useCallback(
    async (
      topicId: string,
      name: string,
      opts?: { priority?: TopicPriority; difficulty?: TopicDifficulty; estimatedMinutes?: number },
    ): Promise<{ ok: boolean; error?: string }> => {
      const cleanName = name.trim();
      if (!cleanName) return { ok: false, error: "Subtopic name is required." };

      const topic = stateRef.current.topics.find((t) => t.id === topicId);
      if (!topic) return { ok: false, error: "Parent topic not found." };

      const existing = stateRef.current.subtopics.filter((s) => s.topicId === topicId);
      if (existing.some((s) => s.name.toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false, error: "Subtopic already exists under this topic." };
      }

      const localSub: CdsSubtopic = {
        id: `sub_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId,
        subjectId: topic.subjectId,
        sectionId: topic.sectionId,
        topicId,
        slug: cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        name: cleanName,
        order: existing.length + 1,
        status: "Not Started",
        priority: opts?.priority ?? topic.priority,
        difficulty: opts?.difficulty ?? topic.difficulty,
        estimatedMinutes: opts?.estimatedMinutes ?? 45,
        actualMinutes: 0,
        dateStarted: null,
        dateCompleted: null,
        notes: "",
        questionsPracticed: 0,
        accuracyPct: null,
        revisionsCompleted: 0,
        revisionHistory: [],
        isRequired: true,
      };

      commitState((prev) => ({
        ...prev,
        topics: prev.topics.map((t) => (t.id === topicId ? { ...t, hasSubtopics: true } : t)),
        subtopics: [...prev.subtopics, localSub],
      }));

      try {
        const res = await fetch("/api/cds/subtopics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, topicId, name: cleanName, ...opts }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.subtopic) {
            commitState((prev) => ({
              ...prev,
              subtopics: prev.subtopics.map((s) => (s.id === localSub.id ? data.subtopic : s)),
            }));
          }
          setIsSynced(true);
        }
      } catch {
        setIsSynced(false);
      }
      return { ok: true };
    },
    [commitState, userId],
  );

  const upsertStudyTask = useCallback(
    async (task: CdsStudyTask) => {
      commitState((prev) => {
        const exists = prev.studyTasks.some((t) => t.id === task.id);
        const nextTasks = exists
          ? prev.studyTasks.map((t) => (t.id === task.id ? task : t))
          : [task, ...prev.studyTasks];

        let nextSessions = [...prev.studySessions];
        if (task.status === "completed" && (task.actualMinutes > 0 || task.questionsDone > 0)) {
          const sessId = `sess_${task.id}`;
          const newSess: CdsStudySession = {
            id: sessId,
            date: task.date,
            weekNumber: task.weekNumber,
            subjectId: task.subjectId,
            ...(task.topicId ? { topicId: task.topicId } : {}),
            ...(task.subtopicId ? { subtopicId: task.subtopicId } : {}),
            durationMinutes: task.actualMinutes,
            questionsSolved: task.questionsDone,
            notes: task.notes || task.title,
            createdAt: new Date().toISOString(),
          };
          const sExists = nextSessions.some((s) => s.id === sessId);
          nextSessions = sExists
            ? nextSessions.map((s) => (s.id === sessId ? newSess : s))
            : [newSess, ...nextSessions];
        }

        return {
          ...prev,
          studyTasks: nextTasks,
          studySessions: nextSessions,
        };
      });

      try {
        const res = await fetch("/api/cds/daily/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, task }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const deleteStudyTask = useCallback(
    async (taskId: string) => {
      commitState((prev) => ({
        ...prev,
        studyTasks: prev.studyTasks.filter((t) => t.id !== taskId),
      }));
      try {
        await fetch("/api/cds/daily/tasks/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, id: taskId }),
        });
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const generateTodayTasks = useCallback(
    async (dateIso = getTodayIsoDate()): Promise<CdsStudyTask[]> => {
      const existing = stateRef.current.studyTasks.filter((t) => t.date === dateIso);
      const suggested = generateSuggestedDailyTasks(stateRef.current, dateIso);
      const toAdd = suggested.filter((s) => !existing.some((e) => e.id === s.id));
      for (const t of toAdd) {
        await upsertStudyTask(t);
      }
      return [...existing, ...toAdd];
    },
    [upsertStudyTask],
  );

  const completeDay = useCallback(
    async (log: CdsDailyLog) => {
      commitState((prev) => {
        const exists = prev.dailyLogs.some((l) => l.date === log.date);
        return {
          ...prev,
          dailyLogs: exists
            ? prev.dailyLogs.map((l) => (l.date === log.date ? log : l))
            : [log, ...prev.dailyLogs],
        };
      });

      try {
        const res = await fetch("/api/cds/daily/complete-day", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, log }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const updateRevision = useCallback(
    async (
      revisionId: string,
      patch: {
        status?: "pending" | "completed" | "skipped";
        scheduledDate?: string;
        priorityBoosted?: boolean;
        priority?: TopicPriority;
        notes?: string;
      },
    ) => {
      const today = getTodayIsoDate();
      const targetRev = stateRef.current.revisions.find((r) => r.id === revisionId);
      if (!targetRev) return;

      commitState((prev) => {
        const nextRevisions = prev.revisions.map((r) => {
          if (r.id !== revisionId) return r;
          return {
            ...r,
            ...patch,
            completedDate:
              patch.status === "completed"
                ? today
                : patch.status === "pending"
                  ? null
                  : r.completedDate,
          };
        });

        let nextTopics = prev.topics;
        let nextSubtopics = prev.subtopics;

        if (patch.status === "completed" && targetRev.status !== "completed") {
          const histEntry = {
            id: `rh_${revisionId}_${Date.now()}`,
            revisionNumber: targetRev.revisionNumber,
            scheduledDate: targetRev.scheduledDate,
            completedDate: today,
            ...(patch.notes ? { notes: patch.notes } : {}),
          };

          if (targetRev.subtopicId) {
            nextSubtopics = prev.subtopics.map((s) =>
              s.id === targetRev.subtopicId
                ? {
                    ...s,
                    revisionsCompleted: s.revisionsCompleted + 1,
                    revisionHistory: [...(s.revisionHistory ?? []), histEntry],
                  }
                : s,
            );
          }

          nextTopics = prev.topics.map((t) =>
            t.id === targetRev.topicId
              ? {
                  ...t,
                  revisionsCompleted: t.revisionsCompleted + 1,
                  revisionHistory: [...(t.revisionHistory ?? []), histEntry],
                }
              : t,
          );
        }

        return {
          ...prev,
          revisions: nextRevisions,
          topics: nextTopics,
          subtopics: nextSubtopics,
        };
      });

      try {
        const res = await fetch("/api/cds/revisions/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, revisionId, ...patch }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const saveMockTest = useCallback(
    async (mock: CdsMockTest) => {
      commitState((prev) => {
        const exists = prev.mockTests.some((m) => m.id === mock.id);
        const nextMocks = exists
          ? prev.mockTests.map((m) => (m.id === mock.id ? mock : m))
          : [mock, ...prev.mockTests];

        const weakSet = new Set(mock.weakTopicIds ?? []);
        const nextTopics =
          weakSet.size > 0
            ? prev.topics.map((t) =>
                weakSet.has(t.id)
                  ? { ...t, status: "Needs Revision" as const, priority: "High" as const }
                  : t,
              )
            : prev.topics;
        const nextRevs =
          weakSet.size > 0
            ? prev.revisions.map((r) =>
                weakSet.has(r.topicId) && r.status === "pending"
                  ? { ...r, priorityBoosted: true, priority: "High" as const }
                  : r,
              )
            : prev.revisions;

        return {
          ...prev,
          mockTests: nextMocks,
          topics: nextTopics,
          revisions: nextRevs,
        };
      });

      try {
        const res = await fetch("/api/cds/mocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, mock }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const deleteMockTest = useCallback(
    async (mockId: string) => {
      commitState((prev) => ({
        ...prev,
        mockTests: prev.mockTests.filter((m) => m.id !== mockId),
      }));
      try {
        await fetch("/api/cds/mocks/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, id: mockId }),
        });
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const saveMistake = useCallback(
    async (mistake: CdsMistakeEntry) => {
      commitState((prev) => {
        const exists = prev.mistakes.some((m) => m.id === mistake.id);
        return {
          ...prev,
          mistakes: exists
            ? prev.mistakes.map((m) => (m.id === mistake.id ? mistake : m))
            : [mistake, ...prev.mistakes],
        };
      });

      try {
        const res = await fetch("/api/cds/mistakes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, mistake }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const deleteMistake = useCallback(
    async (mistakeId: string) => {
      commitState((prev) => ({
        ...prev,
        mistakes: prev.mistakes.filter((m) => m.id !== mistakeId),
      }));
      try {
        await fetch("/api/cds/mistakes/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, id: mistakeId }),
        });
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const saveCurrentAffair = useCallback(
    async (entry: CdsCurrentAffair) => {
      commitState((prev) => {
        const exists = prev.currentAffairs.some((c) => c.id === entry.id);
        return {
          ...prev,
          currentAffairs: exists
            ? prev.currentAffairs.map((c) => (c.id === entry.id ? entry : c))
            : [entry, ...prev.currentAffairs],
        };
      });

      try {
        const res = await fetch("/api/cds/current-affairs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, entry }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const deleteCurrentAffair = useCallback(
    async (entryId: string) => {
      commitState((prev) => ({
        ...prev,
        currentAffairs: prev.currentAffairs.filter((c) => c.id !== entryId),
      }));
      try {
        await fetch("/api/cds/current-affairs/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, id: entryId }),
        });
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const updateWeeklyPlan = useCallback(
    async (payload: {
      weekNumber: number;
      carriedForwardTopicIds?: string[];
      notes?: string;
      reviewed?: boolean;
      topicWeekUpdates?: Array<{ topicId: string; targetWeek: number; phase?: 1 | 2 | 3 | 4 | 5 }>;
    }) => {
      commitState((prev) => {
        const exists = prev.weeklyPlans.some((w) => w.weekNumber === payload.weekNumber);
        const nextWeeklyPlans = exists
          ? prev.weeklyPlans.map((w) =>
              w.weekNumber === payload.weekNumber
                ? {
                    ...w,
                    ...(payload.carriedForwardTopicIds !== undefined
                      ? { carriedForwardTopicIds: payload.carriedForwardTopicIds }
                      : {}),
                    ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
                    ...(payload.reviewed !== undefined
                      ? { reviewed: payload.reviewed, reviewedAt: new Date().toISOString() }
                      : {}),
                  }
                : w,
            )
          : [
              ...prev.weeklyPlans,
              {
                weekNumber: payload.weekNumber,
                carriedForwardTopicIds: payload.carriedForwardTopicIds ?? [],
                notes: payload.notes ?? "",
                reviewed: payload.reviewed ?? false,
                ...(payload.reviewed ? { reviewedAt: new Date().toISOString() } : {}),
              },
            ];

        const updateMap = new Map(
          (payload.topicWeekUpdates ?? []).map((u) => [u.topicId, u] as const),
        );
        const nextTopics =
          updateMap.size > 0
            ? prev.topics.map((t) => {
                const upd = updateMap.get(t.id);
                if (!upd) return t;
                return {
                  ...t,
                  targetWeek: upd.targetWeek,
                  ...(upd.phase ? { phase: upd.phase } : {}),
                };
              })
            : prev.topics;

        return {
          ...prev,
          weeklyPlans: nextWeeklyPlans,
          topics: nextTopics,
        };
      });

      try {
        const res = await fetch("/api/cds/planner/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, ...payload }),
        });
        if (res.ok) setIsSynced(true);
      } catch {
        setIsSynced(false);
      }
    },
    [commitState, userId],
  );

  const carryForwardWeekTopics = useCallback(
    async (fromWeek: number, toWeek: number, topicIds: string[]) => {
      if (topicIds.length === 0) return;
      const targetPhase: 1 | 2 | 3 | 4 | 5 =
        toWeek <= 4 ? 1 : toWeek <= 12 ? 2 : toWeek <= 18 ? 3 : toWeek <= 24 ? 4 : 5;

      const existingPlan = stateRef.current.weeklyPlans.find((w) => w.weekNumber === toWeek);
      const mergedCarried = Array.from(
        new Set([...(existingPlan?.carriedForwardTopicIds ?? []), ...topicIds]),
      );

      await updateWeeklyPlan({
        weekNumber: toWeek,
        carriedForwardTopicIds: mergedCarried,
        topicWeekUpdates: topicIds.map((topicId) => ({
          topicId,
          targetWeek: toWeek,
          phase: targetPhase,
        })),
      });
      await updateWeeklyPlan({
        weekNumber: fromWeek,
        reviewed: true,
      });
    },
    [updateWeeklyPlan],
  );

  const rebalanceRemainingPlan = useCallback(async () => {
    const snap = stateRef.current;
    const tl = getPrepTimeline(snap.settings);
    const startW = Math.max(1, tl.currentWeek);
    const endCoverageW = Math.max(startW + 1, Math.min(20, snap.settings.totalWeeks - 8));

    // Only redistribute uncompleted topics; NEVER touch completed/mastered progress
    const uncompleted = snap.topics
      .filter((t) => !isTopicCompleted(t, snap.subtopics))
      .sort((a, b) => a.targetWeek - b.targetWeek || a.order - b.order);

    if (uncompleted.length === 0) return;

    const span = Math.max(1, endCoverageW - startW + 1);
    const updates = uncompleted.map((t, idx) => {
      const targetWeek = Math.min(
        snap.settings.totalWeeks,
        startW + Math.floor((idx * span) / uncompleted.length),
      );
      const phase: 1 | 2 | 3 | 4 | 5 =
        targetWeek <= 4
          ? 1
          : targetWeek <= 12
            ? 2
            : targetWeek <= 18
              ? 3
              : targetWeek <= 24
                ? 4
                : 5;
      return { topicId: t.id, targetWeek, phase };
    });

    await updateWeeklyPlan({
      weekNumber: startW,
      topicWeekUpdates: updates,
    });
    toast.success(
      "Adjusted remaining syllabus plan across upcoming weeks (completed progress preserved).",
    );
  }, [updateWeeklyPlan]);

  const metrics = useMemo(() => computeSyllabusMetrics(state), [state]);
  const timeline = useMemo(() => getPrepTimeline(state.settings), [state.settings]);

  const value = useMemo<CdsContextValue>(
    () => ({
      state,
      metrics,
      timeline,
      isLoading,
      isSynced,
      userId,
      refreshFromServer,
      updateSettings,
      updateTopicOrSubtopic,
      addSubtopic,
      upsertStudyTask,
      deleteStudyTask,
      generateTodayTasks,
      completeDay,
      updateRevision,
      saveMockTest,
      deleteMockTest,
      saveMistake,
      deleteMistake,
      saveCurrentAffair,
      deleteCurrentAffair,
      updateWeeklyPlan,
      carryForwardWeekTopics,
      rebalanceRemainingPlan,
    }),
    [
      state,
      metrics,
      timeline,
      isLoading,
      isSynced,
      userId,
      refreshFromServer,
      updateSettings,
      updateTopicOrSubtopic,
      addSubtopic,
      upsertStudyTask,
      deleteStudyTask,
      generateTodayTasks,
      completeDay,
      updateRevision,
      saveMockTest,
      deleteMockTest,
      saveMistake,
      deleteMistake,
      saveCurrentAffair,
      deleteCurrentAffair,
      updateWeeklyPlan,
      carryForwardWeekTopics,
      rebalanceRemainingPlan,
    ],
  );

  return <CdsContext.Provider value={value}>{children}</CdsContext.Provider>;
}

export function useCds() {
  const ctx = useContext(CdsContext);
  if (!ctx) {
    throw new Error("useCds must be used within a CdsProvider");
  }
  return ctx;
}
