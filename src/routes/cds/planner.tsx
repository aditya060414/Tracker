import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Clock,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import {
  EmptyState,
  PageHeader,
  Panel,
  ProgressBar,
  Row,
  SectionHeader,
  Tag,
} from "@/components/common/ui";
import { CdsSubNav } from "@/components/cds/CdsSubNav";
import { QuickStatusSelect, StatusTag } from "@/components/cds/StatusBadge";
import { useCds } from "@/lib/cds/cds-context";
import {
  generateWeeklyReport,
  getCdsPhases,
  getEffectiveTopicStatus,
  isTopicCompleted,
} from "@/lib/cds/engine";
import { pageHead } from "@/lib/meta";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/cds/planner")({
  head: pageHead("7-Month Study Planner", "28-30 week phased UPSC CDS plan and weekly review."),
  component: CdsPlannerPage,
});

function CdsPlannerPage() {
  const {
    state,
    metrics,
    timeline,
    updateSettings,
    updateTopicOrSubtopic,
    updateWeeklyPlan,
    carryForwardWeekTopics,
    rebalanceRemainingPlan,
  } = useCds();

  const [selectedWeek, setSelectedWeek] = useState<number>(timeline.currentWeek);
  const [viewMode, setViewMode] = useState<"phases" | "review">("phases");
  const [notesDraft, setNotesDraft] = useState<string>("");

  const phases = useMemo(
    () => getCdsPhases(state.settings.totalWeeks),
    [state.settings.totalWeeks],
  );

  const report = useMemo(() => generateWeeklyReport(state, selectedWeek), [state, selectedWeek]);

  const activeSubjects = useMemo(
    () => metrics.subjectStats.map((s) => s.subject),
    [metrics.subjectStats],
  );
  const activeSubjectMap = useMemo(
    () => new Map(activeSubjects.map((s) => [s.id, s])),
    [activeSubjects],
  );

  const weeklyPlanRecord = useMemo(
    () => state.weeklyPlans.find((w) => w.weekNumber === selectedWeek),
    [state.weeklyPlans, selectedWeek],
  );

  const handleSelectWeek = (w: number) => {
    setSelectedWeek(w);
    const existing = state.weeklyPlans.find((p) => p.weekNumber === w);
    setNotesDraft(existing?.notes ?? "");
  };

  const handleMoveTopicWeek = async (topicId: string, nextWeek: number) => {
    const clamped = Math.max(1, Math.min(state.settings.totalWeeks, nextWeek));
    const phase: 1 | 2 | 3 | 4 | 5 =
      clamped <= 4 ? 1 : clamped <= 12 ? 2 : clamped <= 18 ? 3 : clamped <= 24 ? 4 : 5;
    await updateTopicOrSubtopic("topic", topicId, { targetWeek: clamped, phase });
    toast.success(`Moved topic to Week ${clamped}`);
  };

  const handleCarryForward = async () => {
    if (report.pendingTopics.length === 0) {
      toast.info("No pending topics to carry forward from this week.");
      return;
    }
    const nextWeek = Math.min(state.settings.totalWeeks, selectedWeek + 1);
    if (nextWeek === selectedWeek) {
      toast.info("Already on the final preparation week.");
      return;
    }
    await carryForwardWeekTopics(
      selectedWeek,
      nextWeek,
      report.pendingTopics.map((t) => t.id),
    );
    toast.success(
      `Carried forward ${report.pendingTopics.length} unfinished topics to Week ${nextWeek}.`,
    );
    handleSelectWeek(nextWeek);
  };

  const handleSaveReview = async () => {
    await updateWeeklyPlan({
      weekNumber: selectedWeek,
      notes: notesDraft || weeklyPlanRecord?.notes || "",
      reviewed: true,
    });
    toast.success(`Saved Week ${selectedWeek} review.`);
  };

  return (
    <>
      <CdsSubNav />
      <PageHeader
        title="7-Month Study Planner & Weekly Review"
        description={`${state.settings.totalWeeks}-week adaptive plan across 5 phases. Re-allocate topics anytime without losing completed progress.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Preparation duration weeks"
              value={state.settings.totalWeeks}
              onChange={(e) => void updateSettings({ totalWeeks: Number(e.target.value) })}
              className="h-9 rounded-xl border bg-card px-3 text-xs font-medium outline-none"
            >
              <option value={28}>28 Weeks (196 Days)</option>
              <option value={29}>29 Weeks (203 Days)</option>
              <option value={30}>30 Weeks (210 Days)</option>
            </select>
            <button
              type="button"
              onClick={() => void rebalanceRemainingPlan()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3 text-xs font-medium hover:bg-elevated"
            >
              <RefreshCw className="size-3.5" /> Rebalance Remaining Topics
            </button>
          </div>
        }
      />

      {/* Mode Switch */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border bg-card p-1">
          <button
            type="button"
            onClick={() => setViewMode("phases")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              viewMode === "phases"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            5-Phase Roadmap & Weekly Schedule
          </button>
          <button
            type="button"
            onClick={() => setViewMode("review")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              viewMode === "review"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Weekly Review Report
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Prep Start Date:</span>
          <input
            type="date"
            value={state.settings.prepStartDate}
            onChange={(e) => {
              if (e.target.value) void updateSettings({ prepStartDate: e.target.value });
            }}
            className="h-8 rounded-lg border bg-card px-2 text-xs text-foreground outline-none"
          />
        </div>
      </div>

      {/* 5 Phases Overview Cards */}
      <div className="mb-6 grid gap-3 md:grid-cols-5">
        {phases.map((p) => {
          const isCurrent = p.phase === timeline.currentPhase.phase;
          const phaseTopics = state.topics.filter(
            (t) =>
              activeSubjectMap.has(t.subjectId) &&
              t.targetWeek >= p.weekStart &&
              t.targetWeek <= p.weekEnd,
          );
          const doneCount = phaseTopics.filter((t) => isTopicCompleted(t, state.subtopics)).length;
          const pct =
            phaseTopics.length > 0 ? Math.round((doneCount / phaseTopics.length) * 100) : 0;

          return (
            <button
              key={p.phase}
              type="button"
              onClick={() => handleSelectWeek(p.weekStart)}
              className={cn(
                "flex flex-col justify-between rounded-2xl border bg-card p-3.5 text-left transition-all hover:border-primary/50",
                isCurrent && "border-primary ring-2 ring-primary/15",
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <Tag tone={isCurrent ? "primary" : "muted"}>
                    Wk {p.weekStart}–{p.weekEnd}
                  </Tag>
                  {isCurrent && <Tag tone="success">Current</Tag>}
                </div>
                <p className="mt-2 text-xs font-semibold">{p.title}</p>
                <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2">{p.summary}</p>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                  <span>{phaseTopics.length} topics</span>
                  <span>{pct}%</span>
                </div>
                <ProgressBar value={pct} tone={pct === 100 ? "success" : "primary"} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Week Selector Strip */}
      <Panel className="mb-5 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Select Week (1 – {state.settings.totalWeeks})
          </span>
          <span className="text-xs text-muted-foreground">
            Week {selectedWeek}: {report.dateStart} to {report.dateEnd} · {report.phase.title}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: state.settings.totalWeeks }, (_, i) => i + 1).map((w) => {
            const isActive = w === selectedWeek;
            const isNow = w === timeline.currentWeek;
            const wTopics = state.topics.filter(
              (t) => activeSubjectMap.has(t.subjectId) && t.targetWeek === w,
            );
            const allDone =
              wTopics.length > 0 && wTopics.every((t) => isTopicCompleted(t, state.subtopics));
            const hasPendingPast =
              w < timeline.currentWeek &&
              wTopics.some((t) => !isTopicCompleted(t, state.subtopics));

            return (
              <button
                key={w}
                type="button"
                onClick={() => handleSelectWeek(w)}
                className={cn(
                  "relative h-8 min-w-[38px] rounded-lg border px-2 text-xs font-medium transition-colors",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : allDone
                      ? "border-success/40 bg-success/10 text-success"
                      : hasPendingPast
                        ? "border-danger/40 bg-danger/10 text-danger"
                        : "bg-background hover:bg-elevated",
                )}
              >
                W{w}
                {isNow && (
                  <span
                    className="absolute -top-1 -right-1 size-2 rounded-full bg-warning"
                    title="Current week"
                  />
                )}
              </button>
            );
          })}
        </div>
      </Panel>

      {viewMode === "phases" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Panel className="lg:col-span-8">
            <SectionHeader
              title={`Week ${selectedWeek} Topic Allocation (${report.plannedTopics.length})`}
              icon={CalendarRange}
              action={
                report.pendingTopics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCarryForward()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-warning/15 px-3 text-xs font-medium text-warning hover:bg-warning/25"
                  >
                    <Send className="size-3.5" /> Carry Forward {report.pendingTopics.length}{" "}
                    Unfinished
                  </button>
                )
              }
            />

            {report.plannedTopics.length === 0 ? (
              <EmptyState
                text={
                  selectedWeek >= 19
                    ? "Revision & Mock Test Phase: Use this week for full-length mocks, PYQ practice, and spaced revisions."
                    : "No topics currently assigned to this week. Move topics here or click Rebalance."
                }
              />
            ) : (
              <div className="space-y-2">
                {report.plannedTopics.map((topic) => {
                  const subj = activeSubjectMap.get(topic.subjectId);
                  const effStatus = getEffectiveTopicStatus(topic, state.subtopics);
                  return (
                    <Row key={topic.id} className="flex-wrap border bg-elevated/30">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {subj && <Tag tone="primary">{subj.code}</Tag>}
                          <span className="font-medium">{topic.name}</span>
                          <StatusTag status={effStatus} />
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Priority: {topic.priority} · Difficulty: {topic.difficulty} · Est{" "}
                          {topic.estimatedMinutes}m
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <QuickStatusSelect
                          value={effStatus}
                          onChange={(next) =>
                            void updateTopicOrSubtopic("topic", topic.id, { status: next }, true)
                          }
                        />
                        <select
                          aria-label={`Target week for ${topic.name}`}
                          value={topic.targetWeek}
                          onChange={(e) =>
                            void handleMoveTopicWeek(topic.id, Number(e.target.value))
                          }
                          className="h-8 rounded-lg border bg-background px-2 text-xs outline-none"
                        >
                          {Array.from({ length: state.settings.totalWeeks }, (_, i) => i + 1).map(
                            (w) => (
                              <option key={w} value={w}>
                                Move → W{w}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </Row>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel className="lg:col-span-4">
            <SectionHeader title={`${report.phase.title} Objectives`} icon={Sparkles} />
            <ul className="space-y-2 text-sm">
              {report.phase.objectives.map((obj, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border bg-elevated/30 p-3"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>{obj}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 rounded-xl border bg-elevated/40 p-4">
              <p className="text-xs font-semibold">Quick Week Summary</p>
              <div className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Completion rate</span>
                  <span className="font-semibold text-foreground">{report.completionRatePct}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Study hours logged</span>
                  <span className="font-semibold text-foreground">{report.totalStudyHours}h</span>
                </div>
                <div className="flex justify-between">
                  <span>Revisions completed</span>
                  <span className="font-semibold text-foreground">
                    {report.revisionsCompleted}/{report.revisionsScheduled}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Questions practiced</span>
                  <span className="font-semibold text-foreground">{report.questionsPracticed}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewMode("review")}
                className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-primary/10 text-xs font-medium text-primary hover:bg-primary/20"
              >
                Open Full Weekly Review <ArrowRight className="size-3.5" />
              </button>
            </div>
          </Panel>
        </div>
      ) : (
        /* Weekly Review Report Mode */
        <div className="grid gap-4 lg:grid-cols-12">
          <Panel className="lg:col-span-7">
            <SectionHeader
              title={`Week ${selectedWeek} Review Report (${report.dateStart} – ${report.dateEnd})`}
              icon={ClipboardList}
              action={weeklyPlanRecord?.reviewed && <Tag tone="success">Reviewed</Tag>}
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border bg-elevated/40 p-3">
                <p className="text-xs text-muted-foreground">Planned vs Completed</p>
                <p className="font-display mt-1 text-2xl font-semibold">
                  {report.completedTopics.length}/{report.plannedTopics.length}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {report.completionRatePct}% completion
                </p>
              </div>
              <div className="rounded-xl border bg-elevated/40 p-3">
                <p className="text-xs text-muted-foreground">Study Hours & Practice</p>
                <p className="font-display mt-1 text-2xl font-semibold text-primary">
                  {report.totalStudyHours}h
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {report.questionsPracticed} questions practiced
                </p>
              </div>
              <div className="rounded-xl border bg-elevated/40 p-3">
                <p className="text-xs text-muted-foreground">Revisions & Mocks</p>
                <p className="font-display mt-1 text-2xl font-semibold text-success">
                  {report.revisionsCompleted}/{report.revisionsScheduled}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {report.mockTestsTaken.length} mock tests taken
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                <Clock className="size-4 text-muted-foreground" /> Subject-wise Study Hours
              </h4>
              <div className="grid gap-2 sm:grid-cols-3">
                {report.subjectHours.map((sh) => (
                  <div key={sh.subjectId} className="rounded-xl border bg-elevated/30 p-3">
                    <p className="text-xs text-muted-foreground">{sh.subjectName}</p>
                    <p className="font-display mt-1 text-xl font-semibold">{sh.hours}h</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <h4 className="mb-2 text-sm font-semibold">
                Pending / Unfinished Tasks ({report.pendingTopics.length})
              </h4>
              {report.pendingTopics.length === 0 ? (
                <EmptyState text="All planned topics for this week are completed!" />
              ) : (
                <div className="space-y-2">
                  {report.pendingTopics.map((t) => (
                    <Row key={t.id} className="border bg-elevated/30">
                      <span className="text-sm font-medium">{t.name}</span>
                      <StatusTag status={getEffectiveTopicStatus(t, state.subtopics)} />
                    </Row>
                  ))}
                  <button
                    type="button"
                    onClick={() => void handleCarryForward()}
                    className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
                  >
                    <Send className="size-3.5" /> Carry Forward Unfinished Topics to Week{" "}
                    {Math.min(state.settings.totalWeeks, selectedWeek + 1)}
                  </button>
                </div>
              )}
            </div>
          </Panel>

          <Panel className="lg:col-span-5">
            <SectionHeader title="Weak Areas & Reflection" icon={Sparkles} />
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                  Identified Weak Areas
                </p>
                {report.weakAreas.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No critical weak topics flagged this week.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {report.weakAreas.map((w) => (
                      <Tag key={w} tone="danger">
                        {w}
                      </Tag>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                  Overall Syllabus Snapshot
                </p>
                <div className="rounded-xl border bg-elevated/30 p-3">
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span>Syllabus Progress</span>
                    <span className="font-semibold">{metrics.completionPct}%</span>
                  </div>
                  <ProgressBar value={metrics.completionPct} tone="primary" />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground uppercase">
                  Weekly Review Notes
                </label>
                <textarea
                  rows={5}
                  value={notesDraft || weeklyPlanRecord?.notes || ""}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="What went well this week? Which concepts need extra drills next week?"
                  className="w-full rounded-xl border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveReview()}
                  className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground hover:bg-primary-hover"
                >
                  <CheckCircle2 className="size-4" /> Mark Week {selectedWeek} Reviewed & Save
                </button>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}
