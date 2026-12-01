import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { buildSeededSyllabus, createDefaultCdsSettings } from "@/lib/cds/syllabus-seed";
import {
  buildPreparationCalendar,
  buildSpacedRevisionsForItem,
  calculateMarksFromScheme,
  computeMockAnalytics,
  computeSyllabusMetrics,
  generateWeeklyReport,
  getPrepTimeline,
  isSectionCompleted,
  isTopicCompleted,
} from "@/lib/cds/engine";
import { handleCdsApiRequest } from "@/server/cds-api-handler";
import { routeTree } from "@/routeTree.gen";
import type { CdsState } from "@/lib/cds/types";

function makeBaseState(mathEnabled = true): CdsState {
  const settings = createDefaultCdsSettings("test_user");
  settings.mathEnabled = mathEnabled;
  settings.entryPreference = mathEnabled ? "IMA" : "OTA";
  settings.prepStartDate = "2026-11-01";
  const seed = buildSeededSyllabus("test_user", mathEnabled);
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

describe("CDS Syllabus Seed & Hierarchy", () => {
  it("seeds complete CDS syllabus with unique IDs and 4-level hierarchy", () => {
    const seed = buildSeededSyllabus("u1", true);

    expect(seed.subjects).toHaveLength(3);
    expect(seed.sections).toHaveLength(7 + 6 + 5); // Eng 7, GK 6, Math 5

    // Verify General Science has Physics (9), Chemistry (7), Biology (9) subtopics
    const sciTopics = seed.topics.filter((t) => t.sectionId === "sec_gk_e");
    expect(sciTopics.map((t) => t.name)).toEqual(["Physics", "Chemistry", "Biology"]);
    expect(seed.subtopics).toHaveLength(9 + 7 + 9);

    // Verify no duplicate topic IDs or subtopic IDs
    const topicIds = new Set(seed.topics.map((t) => t.id));
    const subIds = new Set(seed.subtopics.map((s) => s.id));
    expect(topicIds.size).toBe(seed.topics.length);
    expect(subIds.size).toBe(seed.subtopics.length);
  });

  it("enforces parent section completion rule only when all required child topics & subtopics are completed", () => {
    const state = makeBaseState(true);
    // Section A of English has 5 topics
    expect(isSectionCompleted("sec_eng_a", state.topics, state.subtopics)).toBe(false);

    // Complete 4 of 5 topics
    const secATopics = state.topics.filter((t) => t.sectionId === "sec_eng_a");
    for (let i = 0; i < secATopics.length - 1; i++) {
      secATopics[i]!.status = "Completed";
    }
    expect(isSectionCompleted("sec_eng_a", state.topics, state.subtopics)).toBe(false);

    // Complete final topic
    secATopics[secATopics.length - 1]!.status = "Mastered";
    expect(isSectionCompleted("sec_eng_a", state.topics, state.subtopics)).toBe(true);

    // General Science Physics requires all 9 subtopics
    const physics = state.topics.find((t) => t.id === "top_sci-physics")!;
    physics.status = "Completed"; // even if topic status were set, child subtopics are Not Started
    expect(isTopicCompleted(physics, state.subtopics)).toBe(false);
    expect(isSectionCompleted("sec_gk_e", state.topics, state.subtopics)).toBe(false);
  });

  it("excludes Mathematics when OTA / mathEnabled=false and distinguishes Completed vs Mastered", () => {
    const imaState = makeBaseState(true);
    const otaState = makeBaseState(false);

    const imaMetrics = computeSyllabusMetrics(imaState);
    const otaMetrics = computeSyllabusMetrics(otaState);

    expect(imaMetrics.subjectStats).toHaveLength(3);
    expect(otaMetrics.subjectStats).toHaveLength(2);
    expect(otaMetrics.totalUnits).toBeLessThan(imaMetrics.totalUnits);

    // Mark 1 topic Completed and 1 Mastered
    otaState.topics[0]!.status = "Completed";
    otaState.topics[1]!.status = "Mastered";
    const updatedMetrics = computeSyllabusMetrics(otaState);

    expect(updatedMetrics.completedUnits).toBe(2);
    expect(updatedMetrics.masteredUnits).toBe(1);
    expect(updatedMetrics.completionPct).toBeGreaterThanOrEqual(updatedMetrics.masteryPct);
  });
});

describe("CDS Spaced Revision, Mock Analytics & Planner Engines", () => {
  it("generates 1d, 3d, 7d, 15d, 30d spaced revisions without duplicates and boosts Hard topics", () => {
    const revs = buildSpacedRevisionsForItem({
      topicId: "top_err-tenses",
      subjectId: "subj_english",
      topicName: "Tenses",
      completedDate: "2026-12-01",
      difficulty: "Hard",
      accuracyPct: 55,
      status: "Completed",
      existingRevisions: [],
    });

    expect(revs).toHaveLength(5);
    expect(revs.map((r) => r.scheduledDate)).toEqual([
      "2026-12-02",
      "2026-12-04",
      "2026-12-08",
      "2026-12-16",
      "2026-12-31",
    ]);
    expect(revs.every((r) => r.priorityBoosted && r.priority === "High")).toBe(true);

    // Re-running with existing revisions creates 0 duplicates
    const dupes = buildSpacedRevisionsForItem({
      topicId: "top_err-tenses",
      subjectId: "subj_english",
      topicName: "Tenses",
      completedDate: "2026-12-01",
      difficulty: "Hard",
      accuracyPct: 55,
      status: "Completed",
      existingRevisions: revs,
    });
    expect(dupes).toHaveLength(0);
  });

  it("calculates marks from configurable scheme and computes mock analytics", () => {
    const state = makeBaseState(true);
    const marks = calculateMarksFromScheme(60, 15, state.settings.markingScheme.math);
    expect(marks).toBe(55);

    state.mockTests.push({
      id: "m1",
      name: "Full Mock 1",
      date: "2026-11-20",
      testType: "full",
      source: "UPSC",
      totalQuestions: 340,
      correct: 200,
      incorrect: 40,
      unattempted: 100,
      marksObtained: 168,
      maxMarks: 300,
      timeTakenMinutes: 360,
      sections: [
        {
          subjectId: "subj_english",
          subjectName: "English",
          totalQuestions: 120,
          correct: 90,
          incorrect: 10,
          unattempted: 20,
          marksObtained: 72.22,
          maxMarks: 100,
          timeMinutes: 120,
        },
        {
          subjectId: "subj_gk",
          subjectName: "General Knowledge",
          totalQuestions: 120,
          correct: 50,
          incorrect: 20,
          unattempted: 50,
          marksObtained: 36.11,
          maxMarks: 100,
          timeMinutes: 120,
        },
        {
          subjectId: "subj_math",
          subjectName: "Elementary Mathematics",
          totalQuestions: 100,
          correct: 60,
          incorrect: 10,
          unattempted: 30,
          marksObtained: 56.67,
          maxMarks: 100,
          timeMinutes: 120,
        },
      ],
      weakTopicIds: ["top_pol-parliament"],
      mistakesSummary: "Slow in GK Polity",
      createdAt: "2026-11-20T10:00:00Z",
    });

    const analytics = computeMockAnalytics(
      state.mockTests,
      state.mistakes,
      state.subjects,
      state.topics,
    );
    expect(analytics.strongestSubject).toBe("English");
    expect(analytics.weakestSubject).toBe("General Knowledge");
    expect(analytics.frequentlyIncorrectTopics[0]?.topicName).toBe("Parliament");
  });

  it("computes preparation timeline, weekly report, and calendar cells accurately", () => {
    const state = makeBaseState(true);
    const tl = getPrepTimeline(state.settings, "2026-11-15");
    expect(tl.dayNumber).toBe(15);
    expect(tl.currentWeek).toBe(3);
    expect(tl.currentPhase.phase).toBe(1);

    state.studySessions.push({
      id: "s1",
      date: "2026-11-15",
      weekNumber: 3,
      subjectId: "subj_english",
      durationMinutes: 120,
      questionsSolved: 40,
      notes: "",
      createdAt: "2026-11-15T12:00:00Z",
    });

    const report = generateWeeklyReport(state, 3);
    expect(report.totalStudyHours).toBe(2);
    expect(report.questionsPracticed).toBe(40);

    const calendar = buildPreparationCalendar(state, 2026, 10, "2026-11-20");
    const nov15 = calendar.find((c) => c.date === "2026-11-15");
    expect(nov15?.hasStudy).toBe(true);
    expect(nov15?.studyMinutes).toBe(120);
  });

  it("validates invalid payloads on CDS API endpoints", async () => {
    const badSettingsReq = new Request("http://localhost:8080/api/cds/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "u1", totalWeeks: 10 }), // out of 28..30 range
    });
    const res = await handleCdsApiRequest(badSettingsReq, new URL(badSettingsReq.url), {
      "Content-Type": "application/json",
    });
    expect(res?.status).toBe(400);

    const badMockReq = new Request("http://localhost:8080/api/cds/mocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "u1",
        mock: {
          id: "m1",
          name: "Invalid",
          date: "2026-12-01",
          testType: "full",
          totalQuestions: 100,
          correct: 80,
          incorrect: 30,
          unattempted: 0,
          marksObtained: 70,
          maxMarks: 100,
          timeTakenMinutes: 120,
        },
      }),
    });
    const mockRes = await handleCdsApiRequest(badMockReq, new URL(badMockReq.url), {
      "Content-Type": "application/json",
    });
    expect(mockRes?.status).toBe(400);
  });

  it("registers all CDS Preparation routes in TanStack Router", () => {
    const router = createRouter({
      routeTree,
      context: { queryClient: new QueryClient() },
    });

    const paths = [
      "/cds",
      "/cds/syllabus",
      "/cds/planner",
      "/cds/today",
      "/cds/revisions",
      "/cds/mocks",
      "/cds/current-affairs",
      "/cds/analytics",
    ];

    for (const p of paths) {
      const matches = router.matchRoutes(p);
      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    }
  });
});
