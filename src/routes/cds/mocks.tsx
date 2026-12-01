import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookMarked,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  EmptyState,
  PageHeader,
  Panel,
  Row,
  SectionHeader,
  StatCard,
  Tag,
} from "@/components/common/ui";
import { CdsSubNav } from "@/components/cds/CdsSubNav";
import { useCds } from "@/lib/cds/cds-context";
import {
  calculateMarksFromScheme,
  computeMockAnalytics,
  getMarkingRuleForSubjectSlug,
} from "@/lib/cds/engine";
import { getTodayIsoDate } from "@/lib/cds/syllabus-seed";
import type {
  CdsMistakeEntry,
  CdsMockSectionScore,
  CdsMockTest,
  MistakeReason,
} from "@/lib/cds/types";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/mocks")({
  head: pageHead(
    "Mock Tests & Mistakes",
    "CDS mock test tracker, configurable marking scheme and mistake notebook.",
  ),
  component: CdsMocksPage,
});

const field =
  "h-10 w-full rounded-[10px] border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const MISTAKE_REASONS: MistakeReason[] = [
  "Conceptual Gap",
  "Silly Mistake",
  "Time Pressure",
  "Guessing",
  "Formula Forgotten",
];

function CdsMocksPage() {
  const {
    state,
    metrics,
    updateSettings,
    saveMockTest,
    deleteMockTest,
    saveMistake,
    deleteMistake,
  } = useCds();

  const [tab, setTab] = useState<"tests" | "mistakes" | "scheme">("tests");
  const [showAddMock, setShowAddMock] = useState(false);

  const activeSubjects = useMemo(
    () => metrics.subjectStats.map((s) => s.subject),
    [metrics.subjectStats],
  );

  // Mock form state
  const [testName, setTestName] = useState("");
  const [testDate, setTestDate] = useState(getTodayIsoDate());
  const [testType, setTestType] = useState<"full" | "sectional">("full");
  const [sectSubjectId, setSectSubjectId] = useState<string>(
    activeSubjects[0]?.id ?? "subj_english",
  );
  const [source, setSource] = useState("UPSC PYQ / Coaching");
  const [timeTaken, setTimeTaken] = useState(120);
  const [observations, setObservations] = useState("");
  const [weakTopicId, setWeakTopicId] = useState("");
  const [weakTopicIds, setWeakTopicIds] = useState<string[]>([]);

  // Per-section scores for Full-Length or Sectional
  const [sectionInputs, setSectionInputs] = useState<
    Record<
      string,
      { total: number; correct: number; incorrect: number; time: number; manualMarks: string }
    >
  >({});

  // Mistake notebook form state
  const [mSubjectId, setMSubjectId] = useState<string>(activeSubjects[0]?.id ?? "subj_english");
  const [mTopicId, setMTopicId] = useState<string>("");
  const [mMockId, setMMockId] = useState<string>("");
  const [mQuestion, setMQuestion] = useState("");
  const [mYours, setMYours] = useState("");
  const [mCorrect, setMCorrect] = useState("");
  const [mReason, setMReason] = useState<MistakeReason>("Conceptual Gap");
  const [mNotes, setMNotes] = useState("");
  const [mistakeFilter, setMistakeFilter] = useState<"all" | "unresolved" | "resolved">("all");

  // Marking scheme form
  const [schemeDraft, setSchemeDraft] = useState(state.settings.markingScheme);

  const analytics = useMemo(
    () => computeMockAnalytics(state.mockTests, state.mistakes, state.subjects, state.topics),
    [state.mockTests, state.mistakes, state.subjects, state.topics],
  );

  const chartData = useMemo(() => {
    return [...state.mockTests]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => ({
        name: m.name.length > 14 ? `${m.name.slice(0, 14)}…` : m.name,
        date: m.date,
        ScorePct: m.maxMarks > 0 ? Math.round((m.marksObtained / m.maxMarks) * 100) : 0,
        Accuracy:
          m.correct + m.incorrect > 0
            ? Math.round((m.correct / (m.correct + m.incorrect)) * 100)
            : 0,
      }));
  }, [state.mockTests]);

  const getSectionDraft = (subjId: string, slug: string) => {
    const rule = getMarkingRuleForSubjectSlug(slug, state.settings.markingScheme);
    const cur = sectionInputs[subjId];
    return {
      total: cur?.total ?? rule.totalQuestions,
      correct: cur?.correct ?? 0,
      incorrect: cur?.incorrect ?? 0,
      time: cur?.time ?? 120,
      manualMarks: cur?.manualMarks ?? "",
    };
  };

  const handleSaveMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim()) {
      toast.error("Please enter a test name.");
      return;
    }

    const targetSubjects =
      testType === "full" ? activeSubjects : activeSubjects.filter((s) => s.id === sectSubjectId);

    const sections: CdsMockSectionScore[] = [];
    for (const subj of targetSubjects) {
      const rule = getMarkingRuleForSubjectSlug(subj.slug, state.settings.markingScheme);
      const d = getSectionDraft(subj.id, subj.slug);
      if (d.correct + d.incorrect > d.total) {
        toast.error(`${subj.name}: Correct + Incorrect exceeds Total Questions (${d.total}).`);
        return;
      }
      const unattempted = Math.max(0, d.total - d.correct - d.incorrect);
      const calcMarks = calculateMarksFromScheme(d.correct, d.incorrect, rule);
      const marks = d.manualMarks.trim() !== "" ? Number(d.manualMarks) : calcMarks;
      sections.push({
        subjectId: subj.id,
        subjectName: subj.name,
        totalQuestions: d.total,
        correct: d.correct,
        incorrect: d.incorrect,
        unattempted,
        marksObtained: Math.round(marks * 100) / 100,
        maxMarks: rule.maxMarks,
        timeMinutes: d.time,
      });
    }

    const totalQuestions = sections.reduce((a, s) => a + s.totalQuestions, 0);
    const correct = sections.reduce((a, s) => a + s.correct, 0);
    const incorrect = sections.reduce((a, s) => a + s.incorrect, 0);
    const unattempted = sections.reduce((a, s) => a + s.unattempted, 0);
    const marksObtained = Math.round(sections.reduce((a, s) => a + s.marksObtained, 0) * 100) / 100;
    const maxMarks = sections.reduce((a, s) => a + s.maxMarks, 0);

    const mock: CdsMockTest = {
      id: `mock_${Date.now()}`,
      name: testName.trim(),
      date: testDate,
      testType,
      ...(testType === "sectional" ? { subjectId: sectSubjectId } : {}),
      source: source.trim() || "Self",
      totalQuestions,
      correct,
      incorrect,
      unattempted,
      marksObtained,
      maxMarks,
      timeTakenMinutes: Number(timeTaken) || 120,
      sections,
      weakTopicIds,
      mistakesSummary: observations.trim(),
      createdAt: new Date().toISOString(),
    };

    await saveMockTest(mock);
    setTestName("");
    setObservations("");
    setWeakTopicIds([]);
    setSectionInputs({});
    setShowAddMock(false);
    toast.success(`Saved "${mock.name}" (${mock.marksObtained}/${mock.maxMarks})`);
  };

  const handleSaveMistake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mQuestion.trim()) {
      toast.error("Describe the question or mistake.");
      return;
    }
    const topicObj = state.topics.find((t) => t.id === mTopicId);
    const mockObj = state.mockTests.find((m) => m.id === mMockId);

    const entry: CdsMistakeEntry = {
      id: `mist_${Date.now()}`,
      ...(mockObj ? { mockTestId: mockObj.id, mockTestName: mockObj.name } : {}),
      subjectId: mSubjectId,
      ...(topicObj ? { topicId: topicObj.id } : {}),
      topicName: topicObj?.name ?? "General",
      questionSummary: mQuestion.trim(),
      yourAnswer: mYours.trim(),
      correctAnswer: mCorrect.trim(),
      reason: mReason,
      notes: mNotes.trim(),
      resolved: false,
      revisitCount: 0,
      createdAt: new Date().toISOString(),
    };

    await saveMistake(entry);
    setMQuestion("");
    setMYours("");
    setMCorrect("");
    setMNotes("");
    toast.success("Added entry to Mistake Notebook");
  };

  const filteredMistakes = useMemo(() => {
    if (mistakeFilter === "unresolved") return state.mistakes.filter((m) => !m.resolved);
    if (mistakeFilter === "resolved") return state.mistakes.filter((m) => m.resolved);
    return state.mistakes;
  }, [state.mistakes, mistakeFilter]);

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="Mock Tests & Mistake Notebook"
        description="Log full-length CDS or sectional mocks using your configurable marking scheme and eliminate recurring mistakes."
        actions={
          <button
            type="button"
            onClick={() => {
              setTab("tests");
              setShowAddMock((v) => !v);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
          >
            <Plus className="size-4" /> Log Mock Test
          </button>
        }
      />

      {/* Analytics KPI Cards */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={ClipboardCheck}
          label="Mock Tests Completed"
          value={analytics.totalTests}
          hint={`${state.mistakes.filter((m) => !m.resolved).length} open mistakes`}
          tone="primary"
        />
        <StatCard
          icon={TrendingUp}
          label="Overall Accuracy"
          value={`${analytics.averageAccuracy}%`}
          hint="Across attempted questions"
          tone="success"
        />
        <StatCard
          icon={Award}
          label="Strongest Subject"
          value={analytics.strongestSubject ?? "—"}
          hint="Highest average % score"
          tone="success"
        />
        <StatCard
          icon={AlertTriangle}
          label="Weakest Subject"
          value={analytics.weakestSubject ?? "—"}
          hint="Priority improvement area"
          tone="danger"
        />
      </div>

      {/* Tabs */}
      <div className="mb-5 inline-flex rounded-xl border bg-card p-1">
        <button
          type="button"
          onClick={() => setTab("tests")}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-xs font-medium",
            tab === "tests"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Mock History & Performance ({state.mockTests.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("mistakes")}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-xs font-medium",
            tab === "mistakes"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Mistake Notebook ({state.mistakes.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setSchemeDraft(state.settings.markingScheme);
            setTab("scheme");
          }}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-xs font-medium",
            tab === "scheme"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          CDS Marking Scheme
        </button>
      </div>

      {/* Add Mock Test Form */}
      {showAddMock && tab === "tests" && (
        <Panel className="mb-6">
          <SectionHeader title="Record Mock Test" icon={Plus} />
          <form onSubmit={(e) => void handleSaveMock(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs text-muted-foreground">Test Name</label>
                <input
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="e.g., CDS II 2025 Full Mock #3"
                  className={field}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Test Date</label>
                <input
                  type="date"
                  value={testDate}
                  onChange={(e) => setTestDate(e.target.value)}
                  className={field}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Test Type</label>
                <select
                  value={testType}
                  onChange={(e) => setTestType(e.target.value as "full" | "sectional")}
                  className={field}
                >
                  <option value="full">Full-Length CDS</option>
                  <option value="sectional">Sectional / Subject</option>
                </select>
              </div>
              {testType === "sectional" ? (
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Subject</label>
                  <select
                    value={sectSubjectId}
                    onChange={(e) => setSectSubjectId(e.target.value)}
                    className={field}
                  >
                    {activeSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Total Time (mins)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={timeTaken}
                    onChange={(e) => setTimeTaken(Number(e.target.value) || 120)}
                    className={field}
                  />
                </div>
              )}
            </div>

            {/* Subject Breakdown Inputs */}
            <div className="grid gap-3 md:grid-cols-3">
              {(testType === "full"
                ? activeSubjects
                : activeSubjects.filter((s) => s.id === sectSubjectId)
              ).map((subj) => {
                const rule = getMarkingRuleForSubjectSlug(subj.slug, state.settings.markingScheme);
                const d = getSectionDraft(subj.id, subj.slug);
                const unattempted = Math.max(0, d.total - d.correct - d.incorrect);
                const autoMarks = calculateMarksFromScheme(d.correct, d.incorrect, rule);

                return (
                  <div key={subj.id} className="rounded-xl border bg-elevated/35 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{subj.name}</span>
                      <Tag tone="primary">
                        +{rule.correctMarks} / -{rule.incorrectPenalty}
                      </Tag>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] text-muted-foreground">Total Qs</label>
                        <input
                          type="number"
                          min={1}
                          value={d.total}
                          onChange={(e) =>
                            setSectionInputs((p) => ({
                              ...p,
                              [subj.id]: { ...d, total: Number(e.target.value) || 1 },
                            }))
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-muted-foreground">Correct</label>
                        <input
                          type="number"
                          min={0}
                          value={d.correct}
                          onChange={(e) =>
                            setSectionInputs((p) => ({
                              ...p,
                              [subj.id]: { ...d, correct: Number(e.target.value) || 0 },
                            }))
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-muted-foreground">Incorrect</label>
                        <input
                          type="number"
                          min={0}
                          value={d.incorrect}
                          onChange={(e) =>
                            setSectionInputs((p) => ({
                              ...p,
                              [subj.id]: { ...d, incorrect: Number(e.target.value) || 0 },
                            }))
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-muted-foreground">
                          Marks (Auto: {autoMarks})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder={String(autoMarks)}
                          value={d.manualMarks}
                          onChange={(e) =>
                            setSectionInputs((p) => ({
                              ...p,
                              [subj.id]: { ...d, manualMarks: e.target.value },
                            }))
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                        />
                      </div>
                      <div className="flex items-end pb-1 text-[11px] text-muted-foreground">
                        Unattempted: {unattempted} · Max {rule.maxMarks}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Test Source</label>
                <input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="e.g., UPSC 2024 Paper I, Testbook..."
                  className={field}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Tag Weak Topics (auto-boosts revision priority)
                </label>
                <div className="flex gap-2">
                  <select
                    value={weakTopicId}
                    onChange={(e) => setWeakTopicId(e.target.value)}
                    className={field}
                  >
                    <option value="">Select weak topic to tag...</option>
                    {state.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (weakTopicId && !weakTopicIds.includes(weakTopicId)) {
                        setWeakTopicIds((p) => [...p, weakTopicId]);
                      }
                    }}
                    className="h-10 shrink-0 rounded-[10px] border px-3 text-xs font-medium hover:bg-elevated"
                  >
                    Tag
                  </button>
                </div>
                {weakTopicIds.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {weakTopicIds.map((tid) => {
                      const t = state.topics.find((item) => item.id === tid);
                      return (
                        <Tag key={tid} tone="danger">
                          {t?.name ?? tid}
                        </Tag>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Mistakes & Observations
              </label>
              <textarea
                rows={2}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Time management notes, silly mistakes, cutoff comparison..."
                className="w-full rounded-[10px] border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="h-10 rounded-[10px] bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
              >
                Save Mock Test
              </button>
              <button
                type="button"
                onClick={() => setShowAddMock(false)}
                className="h-10 rounded-[10px] border px-4 text-sm font-medium hover:bg-elevated"
              >
                Cancel
              </button>
            </div>
          </form>
        </Panel>
      )}

      {tab === "tests" && (
        <div className="grid gap-4 lg:grid-cols-12">
          <Panel className="lg:col-span-7">
            <SectionHeader title="Score Improvement & Accuracy Progression" icon={TrendingUp} />
            {chartData.length === 0 ? (
              <EmptyState text="Log at least 1 mock test to visualize your score and accuracy progression." />
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
                    <YAxis
                      domain={[0, 100]}
                      stroke="var(--muted-foreground)"
                      fontSize={12}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        borderRadius: "10px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="ScorePct"
                      name="Score %"
                      stroke="var(--primary)"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Accuracy"
                      name="Accuracy %"
                      stroke="var(--success)"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="mt-5">
              <h4 className="mb-2.5 text-sm font-semibold">Subject-wise Average Performance</h4>
              {analytics.subjectAverages.length === 0 ? (
                <p className="text-xs text-muted-foreground">No subject breakdown logged yet.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-3">
                  {analytics.subjectAverages.map((sa) => (
                    <div key={sa.subjectId} className="rounded-xl border bg-elevated/35 p-3">
                      <p className="text-xs text-muted-foreground">{sa.subjectName}</p>
                      <p className="font-display mt-1 text-xl font-semibold">{sa.avgScorePct}%</p>
                      <p className="text-[11px] text-muted-foreground">
                        {sa.avgAccuracyPct}% accuracy ({sa.testsCount} tests)
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>

          <Panel className="lg:col-span-5">
            <SectionHeader title="Last 5 Tests & Weak Topics" icon={Award} />
            {analytics.last5Tests.length === 0 ? (
              <EmptyState text="No recent mock tests recorded." />
            ) : (
              <div className="space-y-2">
                {[...analytics.last5Tests].reverse().map((t) => (
                  <Row key={t.id} className="border bg-elevated/30">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.name}</p>
                      <p className="text-[11px] text-muted-foreground">{t.date}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-xs font-semibold">
                        {t.marksObtained}/{t.maxMarks} ({t.scorePct}%)
                      </p>
                      <p className="text-[11px] text-success">{t.accuracyPct}% acc</p>
                    </div>
                  </Row>
                ))}
              </div>
            )}

            <div className="mt-5">
              <h4 className="mb-2 text-sm font-semibold">Frequently Incorrect Topics</h4>
              {analytics.frequentlyIncorrectTopics.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Tag weak topics in mocks or add entries in the Mistake Notebook to detect
                  recurring traps.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {analytics.frequentlyIncorrectTopics.map((ft) => (
                    <Row key={ft.topicName} className="border bg-elevated/25">
                      <span className="truncate text-xs font-medium">{ft.topicName}</span>
                      <Tag tone="danger">{ft.count} issues</Tag>
                    </Row>
                  ))}
                </div>
              )}
            </div>
          </Panel>

          {/* Complete Mock Test History Table */}
          <Panel className="lg:col-span-12">
            <SectionHeader title="Complete Mock Test History" icon={ClipboardCheck} />
            {state.mockTests.length === 0 ? (
              <EmptyState text="Click 'Log Mock Test' above to record your first CDS test." />
            ) : (
              <div className="space-y-3">
                {state.mockTests.map((m) => {
                  const attempted = m.correct + m.incorrect;
                  const acc = attempted > 0 ? Math.round((m.correct / attempted) * 100) : 0;
                  return (
                    <div key={m.id} className="rounded-2xl border bg-elevated/25 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{m.name}</span>
                            <Tag tone="primary">
                              {m.testType === "full" ? "Full-Length" : "Sectional"}
                            </Tag>
                            <Tag tone="muted">{m.date}</Tag>
                            <Tag tone="muted">{m.source}</Tag>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Correct: {m.correct} · Incorrect: {m.incorrect} · Unattempted:{" "}
                            {m.unattempted} · Time: {m.timeTakenMinutes}m · Accuracy: {acc}%
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <p className="font-display text-xl font-semibold text-primary">
                              {m.marksObtained}/{m.maxMarks}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteMockTest(m.id)}
                            aria-label={`Delete ${m.name}`}
                            className="grid size-8 place-items-center rounded-lg border text-muted-foreground hover:text-danger"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      {m.sections.length > 0 && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                          {m.sections.map((sec) => (
                            <div
                              key={sec.subjectId}
                              className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-xs"
                            >
                              <span className="font-medium">{sec.subjectName}</span>
                              <span className="font-mono">
                                {sec.marksObtained}/{sec.maxMarks} ({sec.correct}✓ {sec.incorrect}✗)
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {m.mistakesSummary && (
                        <p className="mt-2.5 text-xs text-muted-foreground">
                          <strong className="text-foreground">Observations:</strong>{" "}
                          {m.mistakesSummary}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "mistakes" && (
        <div className="grid gap-4 lg:grid-cols-12">
          <Panel className="lg:col-span-5">
            <SectionHeader title="Log Mistake to Notebook" icon={BookMarked} />
            <form onSubmit={(e) => void handleSaveMistake(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Subject</label>
                  <select
                    value={mSubjectId}
                    onChange={(e) => {
                      setMSubjectId(e.target.value);
                      setMTopicId("");
                    }}
                    className={field}
                  >
                    {activeSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Reason</label>
                  <select
                    value={mReason}
                    onChange={(e) => setMReason(e.target.value as MistakeReason)}
                    className={field}
                  >
                    {MISTAKE_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Topic</label>
                  <select
                    value={mTopicId}
                    onChange={(e) => setMTopicId(e.target.value)}
                    className={field}
                  >
                    <option value="">Select topic...</option>
                    {state.topics
                      .filter((t) => t.subjectId === mSubjectId)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Mock Test (Optional)
                  </label>
                  <select
                    value={mMockId}
                    onChange={(e) => setMMockId(e.target.value)}
                    className={field}
                  >
                    <option value="">Practice / PYQ</option>
                    {state.mockTests.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Question / Trap Summary
                </label>
                <textarea
                  rows={2}
                  value={mQuestion}
                  onChange={(e) => setMQuestion(e.target.value)}
                  placeholder="What was the question asking or what concept tripped you up?"
                  className="w-full rounded-[10px] border bg-background p-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Your Answer</label>
                  <input
                    value={mYours}
                    onChange={(e) => setMYours(e.target.value)}
                    placeholder="Option / Value"
                    className={field}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Correct Answer</label>
                  <input
                    value={mCorrect}
                    onChange={(e) => setMCorrect(e.target.value)}
                    placeholder="Correct Option / Rule"
                    className={field}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Takeaway / Fix</label>
                <input
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Rule or formula to remember..."
                  className={field}
                />
              </div>

              <button
                type="submit"
                className="h-10 w-full rounded-[10px] bg-primary text-sm font-medium text-primary-foreground hover:bg-primary-hover"
              >
                Add to Mistake Notebook
              </button>
            </form>
          </Panel>

          <Panel className="lg:col-span-7">
            <SectionHeader
              title={`Mistake Entries (${filteredMistakes.length})`}
              icon={AlertTriangle}
              action={
                <select
                  aria-label="Filter mistakes"
                  value={mistakeFilter}
                  onChange={(e) =>
                    setMistakeFilter(e.target.value as "all" | "unresolved" | "resolved")
                  }
                  className="h-8 rounded-lg border bg-background px-2 text-xs"
                >
                  <option value="all">All</option>
                  <option value="unresolved">Needs Revisit</option>
                  <option value="resolved">Resolved</option>
                </select>
              }
            />
            {filteredMistakes.length === 0 ? (
              <EmptyState text="No mistakes logged yet. Record incorrect questions to build a targeted revision bank." />
            ) : (
              <div className="space-y-3">
                {filteredMistakes.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "rounded-2xl border bg-elevated/25 p-3.5",
                      m.resolved && "opacity-75",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Tag tone="primary">{m.topicName}</Tag>
                        <Tag tone="danger">{m.reason}</Tag>
                        {m.mockTestName && <Tag tone="muted">{m.mockTestName}</Tag>}
                        {m.resolved && <Tag tone="success">Resolved</Tag>}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void saveMistake({
                              ...m,
                              revisitCount: m.revisitCount + 1,
                              lastRevisitedAt: getTodayIsoDate(),
                            })
                          }
                          className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-xs hover:bg-elevated"
                        >
                          <RotateCcw className="size-3" /> Revisit ({m.revisitCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveMistake({ ...m, resolved: !m.resolved })}
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium",
                            m.resolved
                              ? "border text-muted-foreground"
                              : "bg-success/15 text-success hover:bg-success/25",
                          )}
                        >
                          <CheckCircle2 className="size-3" /> {m.resolved ? "Reopen" : "Resolve"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteMistake(m.id)}
                          className="grid size-7 place-items-center rounded-lg border text-muted-foreground hover:text-danger"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 text-sm font-medium">{m.questionSummary}</p>
                    {(m.yourAnswer || m.correctAnswer) && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Yours: <span className="text-danger">{m.yourAnswer || "—"}</span> · Correct:{" "}
                        <span className="text-success">{m.correctAnswer || "—"}</span>
                      </p>
                    )}
                    {m.notes && (
                      <p className="mt-1 text-xs text-muted-foreground">Takeaway: {m.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "scheme" && (
        <Panel>
          <SectionHeader title="Configurable CDS Marking Scheme" icon={Settings2} />
          <p className="mb-4 text-xs text-muted-foreground">
            Customize total questions, maximum marks, marks per correct answer, and negative marking
            penalty per subject. Default UPSC CDS values are pre-configured (English/GK: 120 Qs /
            100 Marks; Mathematics: 100 Qs / 100 Marks; 1/3rd negative marking).
          </p>

          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                { key: "english", label: "English" },
                { key: "gk", label: "General Knowledge" },
                { key: "math", label: "Elementary Mathematics" },
              ] as const
            ).map(({ key, label }) => {
              const rule = schemeDraft[key];
              return (
                <div key={key} className="rounded-xl border bg-elevated/35 p-4 space-y-3">
                  <p className="font-semibold">{label}</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-muted-foreground">
                        Total Questions
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={rule.totalQuestions}
                        onChange={(e) =>
                          setSchemeDraft((p) => ({
                            ...p,
                            [key]: { ...p[key], totalQuestions: Number(e.target.value) || 100 },
                          }))
                        }
                        className={field}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-muted-foreground">Max Marks</label>
                      <input
                        type="number"
                        min={1}
                        value={rule.maxMarks}
                        onChange={(e) =>
                          setSchemeDraft((p) => ({
                            ...p,
                            [key]: { ...p[key], maxMarks: Number(e.target.value) || 100 },
                          }))
                        }
                        className={field}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-muted-foreground">
                        + Correct Marks
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min={0}
                        value={rule.correctMarks}
                        onChange={(e) =>
                          setSchemeDraft((p) => ({
                            ...p,
                            [key]: { ...p[key], correctMarks: Number(e.target.value) || 0 },
                          }))
                        }
                        className={field}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-muted-foreground">
                        - Negative Penalty
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min={0}
                        value={rule.incorrectPenalty}
                        onChange={(e) =>
                          setSchemeDraft((p) => ({
                            ...p,
                            [key]: { ...p[key], incorrectPenalty: Number(e.target.value) || 0 },
                          }))
                        }
                        className={field}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              void updateSettings({ markingScheme: schemeDraft });
              toast.success("Updated CDS marking scheme settings.");
            }}
            className="mt-4 h-10 rounded-[10px] bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
          >
            Save Marking Scheme
          </button>
        </Panel>
      )}
    </>
  );
}
