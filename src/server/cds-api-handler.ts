import { z } from "zod";
import {
  addCustomSubtopicForUser,
  deleteCurrentAffairForUser,
  deleteMistakeForUser,
  deleteMockTestForUser,
  deleteStudyTaskForUser,
  getCdsStateForUser,
  migrateGuestCdsData,
  saveCurrentAffairForUser,
  saveDailyLogForUser,
  saveMistakeForUser,
  saveMockTestForUser,
  saveWeeklyPlanUpdateForUser,
  updateCdsSettingsForUser,
  updateCdsTopicOrSubtopic,
  updateRevisionForUser,
  upsertStudyTaskForUser,
} from "../lib/cds-db";

const TopicStatusSchema = z.enum([
  "Not Started",
  "In Progress",
  "Completed",
  "Needs Revision",
  "Mastered",
]);
const PrioritySchema = z.enum(["High", "Medium", "Low"]);
const DifficultySchema = z.enum(["Easy", "Medium", "Hard"]);

const SubjectRuleSchema = z.object({
  totalQuestions: z.number().int().min(1).max(300),
  maxMarks: z.number().min(1).max(500),
  correctMarks: z.number().min(0).max(20),
  incorrectPenalty: z.number().min(0).max(20),
});

const SettingsPatchSchema = z.object({
  userId: z.string().min(1),
  entryPreference: z.enum(["IMA", "INA", "AFA", "OTA"]).optional(),
  mathEnabled: z.boolean().optional(),
  prepStartDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  totalWeeks: z.number().int().min(28).max(30).optional(),
  dailyTargetMinutes: z.number().int().min(30).max(960).optional(),
  dailyQuestionTarget: z.number().int().min(5).max(500).optional(),
  markingScheme: z
    .object({
      english: SubjectRuleSchema,
      gk: SubjectRuleSchema,
      math: SubjectRuleSchema,
    })
    .optional(),
});

const TopicUpdateSchema = z.object({
  userId: z.string().min(1),
  kind: z.enum(["topic", "subtopic"]),
  id: z.string().min(1),
  cascadeSubtopics: z.boolean().optional(),
  updates: z.object({
    status: TopicStatusSchema.optional(),
    priority: PrioritySchema.optional(),
    difficulty: DifficultySchema.optional(),
    estimatedMinutes: z.number().min(5).max(5000).optional(),
    actualMinutes: z.number().min(0).max(20000).optional(),
    dateStarted: z.string().nullable().optional(),
    dateCompleted: z.string().nullable().optional(),
    notes: z.string().max(10000).optional(),
    questionsPracticed: z.number().int().min(0).max(50000).optional(),
    accuracyPct: z.number().min(0).max(100).nullable().optional(),
    targetWeek: z.number().int().min(1).max(30).optional(),
    phase: z
      .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
      .optional(),
  }),
});

const StudyTaskSchema = z.object({
  userId: z.string().min(1),
  task: z.object({
    id: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    weekNumber: z.number().int().min(1).max(30),
    subjectId: z.string().min(1),
    topicId: z.string().optional(),
    subtopicId: z.string().optional(),
    title: z.string().min(1).max(300),
    type: z.enum(["study", "practice", "revision", "mock"]),
    plannedMinutes: z.number().min(0).max(1440),
    actualMinutes: z.number().min(0).max(1440),
    questionsTarget: z.number().int().min(0).max(1000),
    questionsDone: z.number().int().min(0).max(1000),
    status: z.enum(["pending", "in_progress", "paused", "completed", "rescheduled"]),
    notes: z.string().max(5000).default(""),
    startedAt: z.string().optional(),
    completedAt: z.string().optional(),
    carriedFromDate: z.string().optional(),
  }),
});

const MockTestSchema = z.object({
  userId: z.string().min(1),
  mock: z.object({
    id: z.string().min(1),
    name: z.string().min(1).max(200),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    testType: z.enum(["full", "sectional"]),
    subjectId: z.string().optional(),
    source: z.string().max(150).default("Self"),
    totalQuestions: z.number().int().min(1).max(400),
    correct: z.number().int().min(0).max(400),
    incorrect: z.number().int().min(0).max(400),
    unattempted: z.number().int().min(0).max(400),
    marksObtained: z.number().min(-200).max(500),
    maxMarks: z.number().min(1).max(500),
    timeTakenMinutes: z.number().min(0).max(600),
    sections: z
      .array(
        z.object({
          subjectId: z.string(),
          subjectName: z.string(),
          totalQuestions: z.number().int().min(0),
          correct: z.number().int().min(0),
          incorrect: z.number().int().min(0),
          unattempted: z.number().int().min(0),
          marksObtained: z.number(),
          maxMarks: z.number().min(0),
          timeMinutes: z.number().min(0),
        }),
      )
      .default([]),
    weakTopicIds: z.array(z.string()).default([]),
    mistakesSummary: z.string().max(5000).default(""),
    createdAt: z.string().default(() => new Date().toISOString()),
  }),
});

const MistakeSchema = z.object({
  userId: z.string().min(1),
  mistake: z.object({
    id: z.string().min(1),
    mockTestId: z.string().optional(),
    mockTestName: z.string().optional(),
    subjectId: z.string().min(1),
    topicId: z.string().optional(),
    topicName: z.string().min(1).max(200),
    questionSummary: z.string().min(1).max(2000),
    yourAnswer: z.string().max(500).default(""),
    correctAnswer: z.string().max(500).default(""),
    reason: z.enum([
      "Conceptual Gap",
      "Silly Mistake",
      "Time Pressure",
      "Guessing",
      "Formula Forgotten",
    ]),
    notes: z.string().max(2000).default(""),
    resolved: z.boolean().default(false),
    revisitCount: z.number().int().min(0).default(0),
    lastRevisitedAt: z.string().optional(),
    createdAt: z.string().default(() => new Date().toISOString()),
  }),
});

const CurrentAffairSchema = z.object({
  userId: z.string().min(1),
  entry: z.object({
    id: z.string().min(1),
    monthKey: z.string().regex(/^\d{4}-\d{2}$/),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: z.string().min(1).max(300),
    description: z.string().max(4000).default(""),
    category: z.enum([
      "National",
      "International",
      "Defence",
      "Economy",
      "Science and Technology",
      "Sports",
      "Awards",
      "Important Appointments",
    ]),
    importance: PrioritySchema,
    revised: z.boolean().default(false),
    revisedAt: z.string().optional(),
    notes: z.string().max(2000).default(""),
    createdAt: z.string().default(() => new Date().toISOString()),
  }),
});

function json(data: unknown, headers: Record<string, string>, status = 200): Response {
  return new Response(JSON.stringify(data), { headers, status });
}

export async function handleCdsApiRequest(
  req: Request,
  url: URL,
  corsHeaders: Record<string, string>,
): Promise<Response | null> {
  const pathname = url.pathname;
  if (!pathname.startsWith("/api/cds")) return null;

  // GET /api/cds/state?userId=...
  if (pathname === "/api/cds/state" && req.method === "GET") {
    const userId = url.searchParams.get("userId");
    if (!userId) return json({ success: false, error: "Missing userId" }, corsHeaders, 400);
    const state = await getCdsStateForUser(userId);
    return json({ success: true, state }, corsHeaders);
  }

  // POST/PATCH /api/cds/settings
  if (pathname === "/api/cds/settings" && (req.method === "POST" || req.method === "PATCH")) {
    const body = await req.json();
    const parsed = SettingsPatchSchema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid settings" },
        corsHeaders,
        400,
      );
    }
    const { userId, ...patch } = parsed.data;
    const settings = await updateCdsSettingsForUser(
      userId,
      patch as Partial<import("../lib/cds/types").CdsSettings>,
    );
    return json({ success: true, settings }, corsHeaders);
  }

  // POST /api/cds/topics/update
  if (pathname === "/api/cds/topics/update" && req.method === "POST") {
    const body = await req.json();
    const parsed = TopicUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid topic update" },
        corsHeaders,
        400,
      );
    }
    const result = await updateCdsTopicOrSubtopic(parsed.data);
    return json(result, corsHeaders, result.success ? 200 : 400);
  }

  // POST /api/cds/subtopics
  if (pathname === "/api/cds/subtopics" && req.method === "POST") {
    const body = await req.json();
    const schema = z.object({
      userId: z.string().min(1),
      topicId: z.string().min(1),
      name: z.string().min(1).max(200),
      priority: PrioritySchema.optional(),
      difficulty: DifficultySchema.optional(),
      estimatedMinutes: z.number().min(5).max(600).optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid subtopic" },
        corsHeaders,
        400,
      );
    }
    const result = await addCustomSubtopicForUser(parsed.data);
    return json(result, corsHeaders, result.success ? 201 : 400);
  }

  // POST /api/cds/daily/tasks
  if (pathname === "/api/cds/daily/tasks" && req.method === "POST") {
    const body = await req.json();
    const parsed = StudyTaskSchema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid study task" },
        corsHeaders,
        400,
      );
    }
    const task = await upsertStudyTaskForUser(parsed.data.userId, parsed.data.task);
    return json({ success: true, task }, corsHeaders);
  }

  // DELETE /api/cds/daily/tasks
  if (
    (pathname === "/api/cds/daily/tasks" && req.method === "DELETE") ||
    (pathname === "/api/cds/daily/tasks/delete" && req.method === "POST")
  ) {
    const body = (await req.json()) as { userId?: string; id?: string };
    if (!body.userId || !body.id) {
      return json({ success: false, error: "userId and id are required" }, corsHeaders, 400);
    }
    const deleted = await deleteStudyTaskForUser(body.userId, body.id);
    return json({ success: deleted }, corsHeaders);
  }

  // POST /api/cds/daily/complete-day
  if (pathname === "/api/cds/daily/complete-day" && req.method === "POST") {
    const body = await req.json();
    const schema = z.object({
      userId: z.string().min(1),
      log: z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        dayNumber: z.number().int().min(1),
        weekNumber: z.number().int().min(1),
        completed: z.boolean(),
        notes: z.string().max(5000).default(""),
        totalPlannedMinutes: z.number().min(0),
        totalActualMinutes: z.number().min(0),
        tasksCompleted: z.number().int().min(0),
        tasksTotal: z.number().int().min(0),
        submittedAt: z.string().optional(),
      }),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid daily log" },
        corsHeaders,
        400,
      );
    }
    const log = await saveDailyLogForUser(parsed.data.userId, parsed.data.log);
    return json({ success: true, log }, corsHeaders);
  }

  // POST /api/cds/revisions/update
  if (pathname === "/api/cds/revisions/update" && req.method === "POST") {
    const body = await req.json();
    const schema = z.object({
      userId: z.string().min(1),
      revisionId: z.string().min(1),
      status: z.enum(["pending", "completed", "skipped"]).optional(),
      scheduledDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      priorityBoosted: z.boolean().optional(),
      priority: PrioritySchema.optional(),
      notes: z.string().max(2000).optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid revision update" },
        corsHeaders,
        400,
      );
    }
    const res = await updateRevisionForUser(parsed.data);
    return json(res, corsHeaders, res.success ? 200 : 404);
  }

  // POST /api/cds/mocks
  if (pathname === "/api/cds/mocks" && req.method === "POST") {
    const body = await req.json();
    const parsed = MockTestSchema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid mock test" },
        corsHeaders,
        400,
      );
    }
    const m = parsed.data.mock;
    if (m.correct + m.incorrect + m.unattempted > m.totalQuestions) {
      return json(
        {
          success: false,
          error: "Correct + Incorrect + Unattempted cannot exceed Total Questions.",
        },
        corsHeaders,
        400,
      );
    }
    const mock = await saveMockTestForUser(parsed.data.userId, m);
    return json({ success: true, mock }, corsHeaders);
  }

  // DELETE /api/cds/mocks
  if (
    (pathname === "/api/cds/mocks" && req.method === "DELETE") ||
    (pathname === "/api/cds/mocks/delete" && req.method === "POST")
  ) {
    const body = (await req.json()) as { userId?: string; id?: string };
    if (!body.userId || !body.id) {
      return json({ success: false, error: "userId and id are required" }, corsHeaders, 400);
    }
    const deleted = await deleteMockTestForUser(body.userId, body.id);
    return json({ success: deleted }, corsHeaders);
  }

  // POST /api/cds/mistakes
  if (pathname === "/api/cds/mistakes" && req.method === "POST") {
    const body = await req.json();
    const parsed = MistakeSchema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid mistake entry" },
        corsHeaders,
        400,
      );
    }
    const mistake = await saveMistakeForUser(parsed.data.userId, parsed.data.mistake);
    return json({ success: true, mistake }, corsHeaders);
  }

  // DELETE /api/cds/mistakes
  if (
    (pathname === "/api/cds/mistakes" && req.method === "DELETE") ||
    (pathname === "/api/cds/mistakes/delete" && req.method === "POST")
  ) {
    const body = (await req.json()) as { userId?: string; id?: string };
    if (!body.userId || !body.id) {
      return json({ success: false, error: "userId and id are required" }, corsHeaders, 400);
    }
    const deleted = await deleteMistakeForUser(body.userId, body.id);
    return json({ success: deleted }, corsHeaders);
  }

  // POST /api/cds/current-affairs
  if (pathname === "/api/cds/current-affairs" && req.method === "POST") {
    const body = await req.json();
    const parsed = CurrentAffairSchema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid current affair" },
        corsHeaders,
        400,
      );
    }
    const entry = await saveCurrentAffairForUser(parsed.data.userId, parsed.data.entry);
    return json({ success: true, entry }, corsHeaders);
  }

  // DELETE /api/cds/current-affairs
  if (
    (pathname === "/api/cds/current-affairs" && req.method === "DELETE") ||
    (pathname === "/api/cds/current-affairs/delete" && req.method === "POST")
  ) {
    const body = (await req.json()) as { userId?: string; id?: string };
    if (!body.userId || !body.id) {
      return json({ success: false, error: "userId and id are required" }, corsHeaders, 400);
    }
    const deleted = await deleteCurrentAffairForUser(body.userId, body.id);
    return json({ success: deleted }, corsHeaders);
  }

  // POST /api/cds/planner/update
  if (pathname === "/api/cds/planner/update" && req.method === "POST") {
    const body = await req.json();
    const schema = z.object({
      userId: z.string().min(1),
      weekNumber: z.number().int().min(1).max(30),
      carriedForwardTopicIds: z.array(z.string()).optional(),
      notes: z.string().max(5000).optional(),
      reviewed: z.boolean().optional(),
      topicWeekUpdates: z
        .array(
          z.object({
            topicId: z.string().min(1),
            targetWeek: z.number().int().min(1).max(30),
            phase: z
              .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
              .optional(),
          }),
        )
        .optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return json(
        { success: false, error: parsed.error.issues[0]?.message ?? "Invalid planner update" },
        corsHeaders,
        400,
      );
    }
    const ok = await saveWeeklyPlanUpdateForUser(parsed.data);
    return json({ success: ok }, corsHeaders);
  }

  // POST /api/cds/migrate
  if (pathname === "/api/cds/migrate" && req.method === "POST") {
    const body = (await req.json()) as { guestId?: string; authUserId?: string };
    if (!body.guestId || !body.authUserId) {
      return json({ success: false, error: "guestId and authUserId required" }, corsHeaders, 400);
    }
    const ok = await migrateGuestCdsData(body.guestId, body.authUserId);
    return json({ success: ok }, corsHeaders);
  }

  return json({ error: `Not found: ${pathname}` }, corsHeaders, 404);
}
