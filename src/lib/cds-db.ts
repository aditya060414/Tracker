import type { Collection, Db } from "mongodb";
import { getTrackerDb } from "./mongodb";
import {
  buildSeededSyllabus,
  createDefaultCdsSettings,
  getTodayIsoDate,
} from "./cds/syllabus-seed";
import { buildSpacedRevisionsForItem, isStatusCompleted } from "./cds/engine";
import type {
  CdsCurrentAffair,
  CdsDailyLog,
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
  CdsWeeklyPlan,
  TopicDifficulty,
  TopicPriority,
  TopicStatus,
} from "./cds/types";

const CDS_COLLECTIONS = {
  settings: "cds_settings",
  subjects: "cds_subjects",
  sections: "cds_sections",
  topics: "cds_topics",
  subtopics: "cds_subtopics",
  studyTasks: "cds_study_tasks",
  dailyLogs: "cds_daily_logs",
  studySessions: "cds_study_sessions",
  revisions: "cds_revisions",
  mockTests: "cds_mock_tests",
  mistakes: "cds_mistakes",
  currentAffairs: "cds_current_affairs",
  weeklyPlans: "cds_weekly_plans",
} as const;

let indexesEnsured = false;

async function ensureCdsIndexes(db: Db): Promise<void> {
  if (indexesEnsured) return;
  try {
    await Promise.all([
      db.collection(CDS_COLLECTIONS.settings).createIndex({ userId: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.subjects).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.sections).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.topics).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.subtopics).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.studyTasks).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.studyTasks).createIndex({ userId: 1, date: 1 }),
      db
        .collection(CDS_COLLECTIONS.dailyLogs)
        .createIndex({ userId: 1, date: 1 }, { unique: true }),
      db
        .collection(CDS_COLLECTIONS.studySessions)
        .createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.revisions).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.revisions).createIndex({ userId: 1, scheduledDate: 1 }),
      db.collection(CDS_COLLECTIONS.mockTests).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.mistakes).createIndex({ userId: 1, id: 1 }, { unique: true }),
      db
        .collection(CDS_COLLECTIONS.currentAffairs)
        .createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection(CDS_COLLECTIONS.currentAffairs).createIndex({ userId: 1, monthKey: 1 }),
      db
        .collection(CDS_COLLECTIONS.weeklyPlans)
        .createIndex({ userId: 1, weekNumber: 1 }, { unique: true }),
    ]);
    indexesEnsured = true;
  } catch (err) {
    console.warn("[CDS MongoDB] Index ensure warning:", err);
  }
}

async function getCol<T extends object>(name: string): Promise<Collection<T>> {
  const db = await getTrackerDb();
  await ensureCdsIndexes(db);
  return db.collection<T>(name);
}

function stripMongoId<T extends Record<string, unknown>>(doc: T): Omit<T, "_id"> {
  const { _id: _removed, ...rest } = doc;
  return rest;
}

/**
 * Idempotently seeds the full CDS syllabus and default settings for a user.
 * Uses $setOnInsert so existing progress is never overwritten and duplicates are impossible.
 */
export async function ensureUserCdsSeeded(userId: string): Promise<CdsSettings> {
  const settingsCol = await getCol<CdsSettings>(CDS_COLLECTIONS.settings);
  const existingSettings = await settingsCol.findOne({ userId });
  const defaultSettings = createDefaultCdsSettings(userId);

  if (!existingSettings) {
    await settingsCol.updateOne({ userId }, { $setOnInsert: defaultSettings }, { upsert: true });
  }

  const subjectsCol = await getCol<CdsSubject>(CDS_COLLECTIONS.subjects);
  const sectionsCol = await getCol<CdsSection>(CDS_COLLECTIONS.sections);
  const topicsCol = await getCol<CdsTopic>(CDS_COLLECTIONS.topics);
  const subtopicsCol = await getCol<CdsSubtopic>(CDS_COLLECTIONS.subtopics);

  const mathEnabled = existingSettings ? existingSettings.mathEnabled : defaultSettings.mathEnabled;
  const seed = buildSeededSyllabus(userId, mathEnabled);

  const existingTopicCount = await topicsCol.countDocuments({ userId });
  if (existingTopicCount < seed.topics.length) {
    await Promise.all([
      subjectsCol.bulkWrite(
        seed.subjects.map((s) => ({
          updateOne: {
            filter: { userId, id: s.id },
            update: { $setOnInsert: s },
            upsert: true,
          },
        })),
      ),
      sectionsCol.bulkWrite(
        seed.sections.map((sec) => ({
          updateOne: {
            filter: { userId, id: sec.id },
            update: { $setOnInsert: sec },
            upsert: true,
          },
        })),
      ),
      topicsCol.bulkWrite(
        seed.topics.map((t) => ({
          updateOne: {
            filter: { userId, id: t.id },
            update: { $setOnInsert: t },
            upsert: true,
          },
        })),
      ),
      subtopicsCol.bulkWrite(
        seed.subtopics.map((sub) => ({
          updateOne: {
            filter: { userId, id: sub.id },
            update: { $setOnInsert: sub },
            upsert: true,
          },
        })),
      ),
    ]);
  }

  const finalSettings = await settingsCol.findOne({ userId });
  return finalSettings ? stripMongoId(finalSettings) : defaultSettings;
}

export async function getCdsStateForUser(userId: string): Promise<CdsState> {
  const settings = await ensureUserCdsSeeded(userId);

  const [
    subjectsCol,
    sectionsCol,
    topicsCol,
    subtopicsCol,
    tasksCol,
    dailyLogsCol,
    sessionsCol,
    revisionsCol,
    mocksCol,
    mistakesCol,
    caCol,
    weeklyCol,
  ] = await Promise.all([
    getCol<CdsSubject>(CDS_COLLECTIONS.subjects),
    getCol<CdsSection>(CDS_COLLECTIONS.sections),
    getCol<CdsTopic>(CDS_COLLECTIONS.topics),
    getCol<CdsSubtopic>(CDS_COLLECTIONS.subtopics),
    getCol<CdsStudyTask>(CDS_COLLECTIONS.studyTasks),
    getCol<CdsDailyLog>(CDS_COLLECTIONS.dailyLogs),
    getCol<CdsStudySession>(CDS_COLLECTIONS.studySessions),
    getCol<CdsRevisionTask>(CDS_COLLECTIONS.revisions),
    getCol<CdsMockTest>(CDS_COLLECTIONS.mockTests),
    getCol<CdsMistakeEntry>(CDS_COLLECTIONS.mistakes),
    getCol<CdsCurrentAffair>(CDS_COLLECTIONS.currentAffairs),
    getCol<CdsWeeklyPlan>(CDS_COLLECTIONS.weeklyPlans),
  ]);

  const [
    subjects,
    sections,
    topics,
    subtopics,
    studyTasks,
    dailyLogs,
    studySessions,
    revisions,
    mockTests,
    mistakes,
    currentAffairs,
    weeklyPlans,
  ] = await Promise.all([
    subjectsCol.find({ userId }).sort({ order: 1 }).toArray(),
    sectionsCol.find({ userId }).sort({ order: 1 }).toArray(),
    topicsCol.find({ userId }).sort({ order: 1 }).toArray(),
    subtopicsCol.find({ userId }).sort({ order: 1 }).toArray(),
    tasksCol.find({ userId }).sort({ date: -1 }).toArray(),
    dailyLogsCol.find({ userId }).sort({ date: -1 }).toArray(),
    sessionsCol.find({ userId }).sort({ date: -1 }).toArray(),
    revisionsCol.find({ userId }).sort({ scheduledDate: 1 }).toArray(),
    mocksCol.find({ userId }).sort({ date: -1 }).toArray(),
    mistakesCol.find({ userId }).sort({ createdAt: -1 }).toArray(),
    caCol.find({ userId }).sort({ date: -1 }).toArray(),
    weeklyCol.find({ userId }).sort({ weekNumber: 1 }).toArray(),
  ]);

  return {
    settings,
    subjects: subjects.map(stripMongoId),
    sections: sections.map(stripMongoId),
    topics: topics.map(stripMongoId),
    subtopics: subtopics.map(stripMongoId),
    studyTasks: studyTasks.map(stripMongoId),
    dailyLogs: dailyLogs.map(stripMongoId),
    studySessions: studySessions.map(stripMongoId),
    revisions: revisions.map(stripMongoId),
    mockTests: mockTests.map(stripMongoId),
    mistakes: mistakes.map(stripMongoId),
    currentAffairs: currentAffairs.map(stripMongoId),
    weeklyPlans: weeklyPlans.map(stripMongoId),
  };
}

export async function updateCdsSettingsForUser(
  userId: string,
  patch: Partial<CdsSettings>,
): Promise<CdsSettings> {
  await ensureUserCdsSeeded(userId);
  const settingsCol = await getCol<CdsSettings>(CDS_COLLECTIONS.settings);
  const subjectsCol = await getCol<CdsSubject>(CDS_COLLECTIONS.subjects);

  const safePatch: Partial<CdsSettings> = { ...patch, userId };
  if (patch.entryPreference && patch.mathEnabled === undefined) {
    safePatch.mathEnabled = patch.entryPreference !== "OTA";
  }

  await settingsCol.updateOne({ userId }, { $set: safePatch }, { upsert: true });

  if (typeof safePatch.mathEnabled === "boolean") {
    await subjectsCol.updateOne(
      { userId, slug: "mathematics" },
      { $set: { enabled: safePatch.mathEnabled } },
    );
  }

  const updated = await settingsCol.findOne({ userId });
  return updated ? stripMongoId(updated) : createDefaultCdsSettings(userId);
}

export async function updateCdsTopicOrSubtopic(params: {
  userId: string;
  kind: "topic" | "subtopic";
  id: string;
  updates: {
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
  };
  cascadeSubtopics?: boolean | undefined;
}): Promise<{
  success: boolean;
  error?: string;
  generatedRevisions: CdsRevisionTask[];
}> {
  const { userId, kind, id, updates, cascadeSubtopics } = params;
  await ensureUserCdsSeeded(userId);

  const topicsCol = await getCol<CdsTopic>(CDS_COLLECTIONS.topics);
  const subtopicsCol = await getCol<CdsSubtopic>(CDS_COLLECTIONS.subtopics);
  const revisionsCol = await getCol<CdsRevisionTask>(CDS_COLLECTIONS.revisions);

  const today = getTodayIsoDate();
  const generatedRevisions: CdsRevisionTask[] = [];

  if (kind === "topic") {
    const topic = await topicsCol.findOne({ userId, id });
    if (!topic) return { success: false, error: "Topic not found", generatedRevisions: [] };

    const childSubs = await subtopicsCol.find({ userId, topicId: id }).toArray();
    const requiredChildren = childSubs.filter((s) => s.isRequired);

    // Enforce child completion rule unless user explicitly chose cascadeSubtopics
    if (updates.status && isStatusCompleted(updates.status) && requiredChildren.length > 0) {
      const hasIncompleteChild = requiredChildren.some((s) => !isStatusCompleted(s.status));
      if (hasIncompleteChild && !cascadeSubtopics) {
        return {
          success: false,
          error: "Complete all required subtopics before marking the parent topic completed.",
          generatedRevisions: [],
        };
      }
      if (cascadeSubtopics) {
        await subtopicsCol.updateMany(
          { userId, topicId: id },
          {
            $set: {
              status: updates.status,
              dateCompleted: today,
            },
          },
        );
      }
    }

    const nextStatus = updates.status ?? topic.status;
    const setFields: Record<string, unknown> = {};
    if (updates.status !== undefined) setFields["status"] = updates.status;
    if (updates.priority !== undefined) setFields["priority"] = updates.priority;
    if (updates.difficulty !== undefined) setFields["difficulty"] = updates.difficulty;
    if (updates.estimatedMinutes !== undefined)
      setFields["estimatedMinutes"] = updates.estimatedMinutes;
    if (updates.actualMinutes !== undefined) setFields["actualMinutes"] = updates.actualMinutes;
    if (updates.notes !== undefined) setFields["notes"] = updates.notes;
    if (updates.questionsPracticed !== undefined)
      setFields["questionsPracticed"] = updates.questionsPracticed;
    if (updates.accuracyPct !== undefined) setFields["accuracyPct"] = updates.accuracyPct;
    if (updates.targetWeek !== undefined) setFields["targetWeek"] = updates.targetWeek;
    if (updates.phase !== undefined) setFields["phase"] = updates.phase;

    if (updates.dateStarted !== undefined) {
      setFields["dateStarted"] = updates.dateStarted;
    } else if (nextStatus === "In Progress" && !topic.dateStarted) {
      setFields["dateStarted"] = today;
    }

    if (updates.dateCompleted !== undefined) {
      setFields["dateCompleted"] = updates.dateCompleted;
    } else if (isStatusCompleted(nextStatus) && !topic.dateCompleted) {
      setFields["dateCompleted"] = today;
      if (!topic.dateStarted && !setFields["dateStarted"]) setFields["dateStarted"] = today;
    }

    await topicsCol.updateOne({ userId, id }, { $set: setFields });

    // Generate spaced revisions when topic becomes Completed/Mastered (if leaf or cascaded)
    const shouldGenerateRevs =
      updates.status && isStatusCompleted(updates.status) && childSubs.length === 0;
    if (shouldGenerateRevs) {
      const existingRevs = await revisionsCol.find({ userId, topicId: id }).toArray();
      const newRevs = buildSpacedRevisionsForItem({
        topicId: id,
        subjectId: topic.subjectId,
        topicName: topic.name,
        completedDate: (setFields["dateCompleted"] as string) || today,
        difficulty: updates.difficulty ?? topic.difficulty,
        accuracyPct: updates.accuracyPct !== undefined ? updates.accuracyPct : topic.accuracyPct,
        status: nextStatus,
        existingRevisions: existingRevs.map(stripMongoId),
      }).map((r) => ({ ...r, userId }));

      if (newRevs.length > 0) {
        await revisionsCol.bulkWrite(
          newRevs.map((r) => ({
            updateOne: {
              filter: { userId, id: r.id },
              update: { $setOnInsert: r },
              upsert: true,
            },
          })),
        );
        generatedRevisions.push(...newRevs);
      }
    }

    // Boost revision priority if marked Hard, Needs Revision, or accuracy < 60
    const nextDiff = updates.difficulty ?? topic.difficulty;
    const nextAcc = updates.accuracyPct !== undefined ? updates.accuracyPct : topic.accuracyPct;
    if (
      nextDiff === "Hard" ||
      nextStatus === "Needs Revision" ||
      (nextAcc !== null && nextAcc < 60)
    ) {
      await revisionsCol.updateMany(
        { userId, topicId: id, status: "pending" },
        { $set: { priorityBoosted: true, priority: "High" } },
      );
    }

    return { success: true, generatedRevisions };
  }

  // Subtopic update
  const sub = await subtopicsCol.findOne({ userId, id });
  if (!sub) return { success: false, error: "Subtopic not found", generatedRevisions: [] };

  const nextStatus = updates.status ?? sub.status;
  const setFields: Record<string, unknown> = {};
  if (updates.status !== undefined) setFields["status"] = updates.status;
  if (updates.priority !== undefined) setFields["priority"] = updates.priority;
  if (updates.difficulty !== undefined) setFields["difficulty"] = updates.difficulty;
  if (updates.estimatedMinutes !== undefined)
    setFields["estimatedMinutes"] = updates.estimatedMinutes;
  if (updates.actualMinutes !== undefined) setFields["actualMinutes"] = updates.actualMinutes;
  if (updates.notes !== undefined) setFields["notes"] = updates.notes;
  if (updates.questionsPracticed !== undefined)
    setFields["questionsPracticed"] = updates.questionsPracticed;
  if (updates.accuracyPct !== undefined) setFields["accuracyPct"] = updates.accuracyPct;

  if (updates.dateStarted !== undefined) {
    setFields["dateStarted"] = updates.dateStarted;
  } else if (nextStatus === "In Progress" && !sub.dateStarted) {
    setFields["dateStarted"] = today;
  }

  if (updates.dateCompleted !== undefined) {
    setFields["dateCompleted"] = updates.dateCompleted;
  } else if (isStatusCompleted(nextStatus) && !sub.dateCompleted) {
    setFields["dateCompleted"] = today;
    if (!sub.dateStarted && !setFields["dateStarted"]) setFields["dateStarted"] = today;
  }

  await subtopicsCol.updateOne({ userId, id }, { $set: setFields });

  // Sync parent topic rolled-up status from all sibling subtopics
  const siblings = await subtopicsCol.find({ userId, topicId: sub.topicId }).toArray();
  const requiredSiblings = siblings.filter((s) => s.isRequired);
  const pool = requiredSiblings.length > 0 ? requiredSiblings : siblings;
  let parentStatus: TopicStatus = "Not Started";
  if (pool.length > 0 && pool.every((s) => s.status === "Mastered")) {
    parentStatus = "Mastered";
  } else if (pool.length > 0 && pool.every((s) => isStatusCompleted(s.status))) {
    parentStatus = "Completed";
  } else if (pool.some((s) => s.status === "Needs Revision")) {
    parentStatus = "Needs Revision";
  } else if (pool.some((s) => s.status !== "Not Started")) {
    parentStatus = "In Progress";
  }

  const totalActual = siblings.reduce((a, s) => a + (s.actualMinutes || 0), 0);
  const totalQ = siblings.reduce((a, s) => a + (s.questionsPracticed || 0), 0);

  await topicsCol.updateOne(
    { userId, id: sub.topicId },
    {
      $set: {
        status: parentStatus,
        actualMinutes: totalActual,
        questionsPracticed: totalQ,
        ...(isStatusCompleted(parentStatus) ? { dateCompleted: today } : { dateCompleted: null }),
      },
    },
  );

  // Spaced revisions for subtopic completion
  if (updates.status && isStatusCompleted(updates.status)) {
    const parentTopic = await topicsCol.findOne({ userId, id: sub.topicId });
    const existingRevs = await revisionsCol
      .find({ userId, topicId: sub.topicId, subtopicId: id })
      .toArray();
    const newRevs = buildSpacedRevisionsForItem({
      topicId: sub.topicId,
      subtopicId: id,
      subjectId: sub.subjectId,
      topicName: parentTopic ? `${parentTopic.name}: ${sub.name}` : sub.name,
      completedDate: (setFields["dateCompleted"] as string) || today,
      difficulty: updates.difficulty ?? sub.difficulty,
      accuracyPct: updates.accuracyPct !== undefined ? updates.accuracyPct : sub.accuracyPct,
      status: nextStatus,
      existingRevisions: existingRevs.map(stripMongoId),
    }).map((r) => ({ ...r, userId }));

    if (newRevs.length > 0) {
      await revisionsCol.bulkWrite(
        newRevs.map((r) => ({
          updateOne: {
            filter: { userId, id: r.id },
            update: { $setOnInsert: r },
            upsert: true,
          },
        })),
      );
      generatedRevisions.push(...newRevs);
    }
  }

  const nextDiff = updates.difficulty ?? sub.difficulty;
  const nextAcc = updates.accuracyPct !== undefined ? updates.accuracyPct : sub.accuracyPct;
  if (
    nextDiff === "Hard" ||
    nextStatus === "Needs Revision" ||
    (nextAcc !== null && nextAcc < 60)
  ) {
    await revisionsCol.updateMany(
      { userId, topicId: sub.topicId, subtopicId: id, status: "pending" },
      { $set: { priorityBoosted: true, priority: "High" } },
    );
  }

  return { success: true, generatedRevisions };
}

export async function addCustomSubtopicForUser(params: {
  userId: string;
  topicId: string;
  name: string;
  priority?: TopicPriority | undefined;
  difficulty?: TopicDifficulty | undefined;
  estimatedMinutes?: number | undefined;
}): Promise<{ success: boolean; subtopic?: CdsSubtopic; error?: string }> {
  const { userId, topicId, name, priority, difficulty, estimatedMinutes } = params;
  const cleanName = name.trim();
  if (!cleanName) return { success: false, error: "Subtopic name is required." };

  const topicsCol = await getCol<CdsTopic>(CDS_COLLECTIONS.topics);
  const subtopicsCol = await getCol<CdsSubtopic>(CDS_COLLECTIONS.subtopics);
  const topic = await topicsCol.findOne({ userId, id: topicId });
  if (!topic) return { success: false, error: "Parent topic not found." };

  const existing = await subtopicsCol.find({ userId, topicId }).toArray();
  if (existing.some((s) => s.name.toLowerCase() === cleanName.toLowerCase())) {
    return { success: false, error: "A subtopic with this name already exists under this topic." };
  }

  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const subtopic: CdsSubtopic = {
    id: `sub_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId,
    subjectId: topic.subjectId,
    sectionId: topic.sectionId,
    topicId,
    slug: slug || `sub-${Date.now()}`,
    name: cleanName,
    order: existing.length + 1,
    status: "Not Started",
    priority: priority ?? topic.priority,
    difficulty: difficulty ?? topic.difficulty,
    estimatedMinutes: estimatedMinutes ?? 45,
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

  await subtopicsCol.insertOne(subtopic);
  await topicsCol.updateOne({ userId, id: topicId }, { $set: { hasSubtopics: true } });

  return { success: true, subtopic };
}

export async function upsertStudyTaskForUser(
  userId: string,
  task: CdsStudyTask,
): Promise<CdsStudyTask> {
  const col = await getCol<CdsStudyTask>(CDS_COLLECTIONS.studyTasks);
  const doc: CdsStudyTask = { ...task, userId };
  await col.updateOne({ userId, id: doc.id }, { $set: doc }, { upsert: true });

  // If task completed with actual minutes / questions and linked to a topic, log study session
  if (doc.status === "completed" && (doc.actualMinutes > 0 || doc.questionsDone > 0)) {
    const sessionsCol = await getCol<CdsStudySession>(CDS_COLLECTIONS.studySessions);
    const sessionDoc: CdsStudySession = {
      id: `sess_${doc.id}`,
      userId,
      date: doc.date,
      weekNumber: doc.weekNumber,
      subjectId: doc.subjectId,
      ...(doc.topicId ? { topicId: doc.topicId } : {}),
      ...(doc.subtopicId ? { subtopicId: doc.subtopicId } : {}),
      durationMinutes: doc.actualMinutes,
      questionsSolved: doc.questionsDone,
      notes: doc.notes || doc.title,
      createdAt: new Date().toISOString(),
    };
    await sessionsCol.updateOne(
      { userId, id: sessionDoc.id },
      { $set: sessionDoc },
      { upsert: true },
    );
  }

  return doc;
}

export async function deleteStudyTaskForUser(userId: string, taskId: string): Promise<boolean> {
  const col = await getCol<CdsStudyTask>(CDS_COLLECTIONS.studyTasks);
  const res = await col.deleteOne({ userId, id: taskId });
  return res.deletedCount > 0;
}

export async function saveDailyLogForUser(userId: string, log: CdsDailyLog): Promise<CdsDailyLog> {
  const col = await getCol<CdsDailyLog>(CDS_COLLECTIONS.dailyLogs);
  const doc: CdsDailyLog = { ...log, userId };
  await col.updateOne({ userId, date: doc.date }, { $set: doc }, { upsert: true });
  return doc;
}

export async function updateRevisionForUser(params: {
  userId: string;
  revisionId: string;
  status?: "pending" | "completed" | "skipped" | undefined;
  scheduledDate?: string | undefined;
  priorityBoosted?: boolean | undefined;
  priority?: TopicPriority | undefined;
  notes?: string | undefined;
}): Promise<{ success: boolean; revision?: CdsRevisionTask }> {
  const { userId, revisionId, status, scheduledDate, priorityBoosted, priority, notes } = params;
  const revCol = await getCol<CdsRevisionTask>(CDS_COLLECTIONS.revisions);
  const topicsCol = await getCol<CdsTopic>(CDS_COLLECTIONS.topics);
  const subtopicsCol = await getCol<CdsSubtopic>(CDS_COLLECTIONS.subtopics);

  const existing = await revCol.findOne({ userId, id: revisionId });
  if (!existing) return { success: false };

  const today = getTodayIsoDate();
  const patch: Record<string, unknown> = {};
  if (status !== undefined) {
    patch["status"] = status;
    patch["completedDate"] = status === "completed" ? today : null;
  }
  if (scheduledDate !== undefined) patch["scheduledDate"] = scheduledDate;
  if (priorityBoosted !== undefined) patch["priorityBoosted"] = priorityBoosted;
  if (priority !== undefined) patch["priority"] = priority;
  if (notes !== undefined) patch["notes"] = notes;

  await revCol.updateOne({ userId, id: revisionId }, { $set: patch });

  // Log completed revision into topic/subtopic revisionHistory
  if (status === "completed" && existing.status !== "completed") {
    const historyEntry = {
      id: `rh_${revisionId}_${Date.now()}`,
      revisionNumber: existing.revisionNumber,
      scheduledDate: existing.scheduledDate,
      completedDate: today,
      ...(notes ? { notes } : {}),
    };

    if (existing.subtopicId) {
      await subtopicsCol.updateOne(
        { userId, id: existing.subtopicId },
        {
          $inc: { revisionsCompleted: 1 },
          $push: { revisionHistory: historyEntry },
        },
      );
    }
    await topicsCol.updateOne(
      { userId, id: existing.topicId },
      {
        $inc: { revisionsCompleted: 1 },
        $push: { revisionHistory: historyEntry },
      },
    );
  }

  const updated = await revCol.findOne({ userId, id: revisionId });
  return { success: true, ...(updated ? { revision: stripMongoId(updated) } : {}) };
}

export async function saveMockTestForUser(userId: string, mock: CdsMockTest): Promise<CdsMockTest> {
  const mocksCol = await getCol<CdsMockTest>(CDS_COLLECTIONS.mockTests);
  const topicsCol = await getCol<CdsTopic>(CDS_COLLECTIONS.topics);
  const revisionsCol = await getCol<CdsRevisionTask>(CDS_COLLECTIONS.revisions);

  const doc: CdsMockTest = { ...mock, userId };
  await mocksCol.updateOne({ userId, id: doc.id }, { $set: doc }, { upsert: true });

  // Automatically elevate priority for weak topics tagged in this mock test
  if (doc.weakTopicIds && doc.weakTopicIds.length > 0) {
    await topicsCol.updateMany(
      { userId, id: { $in: doc.weakTopicIds } },
      { $set: { status: "Needs Revision", priority: "High" } },
    );
    await revisionsCol.updateMany(
      { userId, topicId: { $in: doc.weakTopicIds }, status: "pending" },
      { $set: { priorityBoosted: true, priority: "High" } },
    );
  }

  return doc;
}

export async function deleteMockTestForUser(userId: string, mockId: string): Promise<boolean> {
  const col = await getCol<CdsMockTest>(CDS_COLLECTIONS.mockTests);
  const res = await col.deleteOne({ userId, id: mockId });
  return res.deletedCount > 0;
}

export async function saveMistakeForUser(
  userId: string,
  mistake: CdsMistakeEntry,
): Promise<CdsMistakeEntry> {
  const col = await getCol<CdsMistakeEntry>(CDS_COLLECTIONS.mistakes);
  const doc: CdsMistakeEntry = { ...mistake, userId };
  await col.updateOne({ userId, id: doc.id }, { $set: doc }, { upsert: true });
  return doc;
}

export async function deleteMistakeForUser(userId: string, mistakeId: string): Promise<boolean> {
  const col = await getCol<CdsMistakeEntry>(CDS_COLLECTIONS.mistakes);
  const res = await col.deleteOne({ userId, id: mistakeId });
  return res.deletedCount > 0;
}

export async function saveCurrentAffairForUser(
  userId: string,
  entry: CdsCurrentAffair,
): Promise<CdsCurrentAffair> {
  const col = await getCol<CdsCurrentAffair>(CDS_COLLECTIONS.currentAffairs);
  const doc: CdsCurrentAffair = { ...entry, userId };
  await col.updateOne({ userId, id: doc.id }, { $set: doc }, { upsert: true });
  return doc;
}

export async function deleteCurrentAffairForUser(
  userId: string,
  entryId: string,
): Promise<boolean> {
  const col = await getCol<CdsCurrentAffair>(CDS_COLLECTIONS.currentAffairs);
  const res = await col.deleteOne({ userId, id: entryId });
  return res.deletedCount > 0;
}

export async function saveWeeklyPlanUpdateForUser(params: {
  userId: string;
  weekNumber: number;
  carriedForwardTopicIds?: string[] | undefined;
  notes?: string | undefined;
  reviewed?: boolean | undefined;
  topicWeekUpdates?:
    | Array<{ topicId: string; targetWeek: number; phase?: 1 | 2 | 3 | 4 | 5 | undefined }>
    | undefined;
}): Promise<boolean> {
  const { userId, weekNumber, carriedForwardTopicIds, notes, reviewed, topicWeekUpdates } = params;
  const weeklyCol = await getCol<CdsWeeklyPlan>(CDS_COLLECTIONS.weeklyPlans);
  const topicsCol = await getCol<CdsTopic>(CDS_COLLECTIONS.topics);

  const patch: Record<string, unknown> = { userId, weekNumber };
  if (carriedForwardTopicIds !== undefined)
    patch["carriedForwardTopicIds"] = carriedForwardTopicIds;
  if (notes !== undefined) patch["notes"] = notes;
  if (reviewed !== undefined) {
    patch["reviewed"] = reviewed;
    if (reviewed) patch["reviewedAt"] = new Date().toISOString();
  }

  await weeklyCol.updateOne({ userId, weekNumber }, { $set: patch }, { upsert: true });

  if (topicWeekUpdates && topicWeekUpdates.length > 0) {
    await topicsCol.bulkWrite(
      topicWeekUpdates.map((u) => ({
        updateOne: {
          filter: { userId, id: u.topicId },
          update: {
            $set: {
              targetWeek: u.targetWeek,
              ...(u.phase ? { phase: u.phase } : {}),
            },
          },
        },
      })),
    );
  }

  return true;
}

export async function migrateGuestCdsData(guestId: string, authUserId: string): Promise<boolean> {
  if (!guestId || !authUserId || guestId === authUserId) return false;
  try {
    const db = await getTrackerDb();
    // Only migrate if auth user does not already have custom CDS data
    const authTopics = await db
      .collection(CDS_COLLECTIONS.topics)
      .countDocuments({ userId: authUserId });
    const guestTopics = await db
      .collection(CDS_COLLECTIONS.topics)
      .countDocuments({ userId: guestId });
    if (guestTopics === 0) return true;

    if (authTopics === 0) {
      await Promise.all(
        Object.values(CDS_COLLECTIONS).map((colName) =>
          db.collection(colName).updateMany({ userId: guestId }, { $set: { userId: authUserId } }),
        ),
      );
    } else {
      // Merge user logs (study tasks, mocks, mistakes, current affairs, revisions) without clobbering
      const mergeCols = [
        CDS_COLLECTIONS.studyTasks,
        CDS_COLLECTIONS.studySessions,
        CDS_COLLECTIONS.mockTests,
        CDS_COLLECTIONS.mistakes,
        CDS_COLLECTIONS.currentAffairs,
      ];
      for (const colName of mergeCols) {
        const docs = await db.collection(colName).find({ userId: guestId }).toArray();
        for (const doc of docs) {
          const { _id: _removed, ...rest } = doc;
          await db
            .collection(colName)
            .updateOne(
              { userId: authUserId, id: doc["id"] },
              { $setOnInsert: { ...rest, userId: authUserId } },
              { upsert: true },
            );
        }
      }
    }
    return true;
  } catch (err) {
    console.error("[CDS MongoDB] Error migrating guest CDS data:", err);
    return false;
  }
}
